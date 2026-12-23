import { AcCmColor, AcCmTransparency } from '@mlightcad/common'
import {
  AcGeLine2d,
  AcGeLoop2d,
  AcGePoint2d,
  AcGePoint2dLike
} from '@mlightcad/geometry-engine'
import { AcGiLineWeight } from '@mlightcad/graphic-interface'

import { AcDbBlockTableRecord } from '../database/AcDbBlockTableRecord.js'
import { AcDbDatabase } from '../database/AcDbDatabase.js'
import { AcDbDimStyleTableRecord } from '../database/AcDbDimStyleTableRecord.js'
import { AcDbLayerTableRecord } from '../database/AcDbLayerTableRecord.js'
import { AcDbLinetypeTableRecord } from '../database/AcDbLinetypeTableRecord.js'
import { AcDbTextStyleTableRecord } from '../database/AcDbTextStyleTableRecord.js'
import { AcDbArc } from '../entity/AcDbArc.js'
import { AcDbCircle } from '../entity/AcDbCircle.js'
import type { AcDbEntity } from '../entity/AcDbEntity.js'
import { AcDbHatch } from '../entity/AcDbHatch.js'
import { AcDbLine } from '../entity/AcDbLine.js'
import { AcDbPolyline } from '../entity/AcDbPolyline.js'
import { AcDbLayout } from '../object/layout/AcDbLayout.js'
import {
  ByBlock,
  DEFAULT_TEXT_STYLE,
  HATCH_PATTERN_SOLID
} from './AcDbConstants.js'

/** Half width of the closed and open arrowheads at unit length. */
const ARROW_HALF_WIDTH = 1 / 6
/** Half width of the 30 degree open arrowhead at unit length: tan(15). */
const OPEN30_HALF_WIDTH = 0.26794919
/** Half width of the datum triangle at unit length: tan(30). */
const DATUM_HALF_WIDTH = 0.57735027
/** Radius of the two arcs of the integral arrowhead. */
const INTEGRAL_RADIUS = 0.35355339
/** Stroke width of the architectural tick. */
const ARCH_TICK_WIDTH = 0.15

export class AcDbDataGenerator {
  readonly db: AcDbDatabase
  constructor(db: AcDbDatabase) {
    this.db = db
  }
  createDefaultLayer() {
    const defaultColor = new AcCmColor()
    defaultColor.colorIndex = 7 // white
    return this.db.tables.layerTable.add(
      new AcDbLayerTableRecord({
        name: '0',
        standardFlags: 0,
        linetype: 'Continuous',
        lineWeight: 0,
        isOff: false,
        color: defaultColor,
        isPlottable: true
      })
    )
  }

  createDefaultLineType() {
    this.db.tables.linetypeTable.add(
      new AcDbLinetypeTableRecord({
        name: 'ByBlock',
        standardFlag: 0,
        description: '',
        totalPatternLength: 0
      })
    )
    this.db.tables.linetypeTable.add(
      new AcDbLinetypeTableRecord({
        name: 'ByLayer',
        standardFlag: 0,
        description: '',
        totalPatternLength: 0
      })
    )
    this.db.tables.linetypeTable.add(
      new AcDbLinetypeTableRecord({
        name: 'Continuous',
        standardFlag: 0,
        description: 'Solid line',
        totalPatternLength: 0
      })
    )
  }

  createDefaultTextStyle() {
    this.db.tables.textStyleTable.add(
      new AcDbTextStyleTableRecord({
        name: DEFAULT_TEXT_STYLE,
        standardFlag: 0,
        fixedTextHeight: 0,
        widthFactor: 1,
        obliqueAngle: 0,
        textGenerationFlag: 0,
        lastHeight: 0.2,
        font: 'SimKai',
        bigFont: '',
        extendedFont: 'SimKai'
      })
    )
  }

  createDefaultDimStyle() {
    this.db.tables.dimStyleTable.add(
      new AcDbDimStyleTableRecord({
        name: DEFAULT_TEXT_STYLE,
        dimtxsty: DEFAULT_TEXT_STYLE
      })
    )
  }

  createDefaultLayout() {
    const modelSpace = this.db.tables.blockTable.modelSpace
    const layout = new AcDbLayout()
    layout.layoutName = 'Model'
    layout.tabOrder = 0
    layout.blockTableRecordId = modelSpace.objectId
    layout.limits.min.copy({ x: 0, y: 0 })
    layout.limits.max.copy({ x: 1000000, y: 1000000 })
    layout.extents.min.copy({ x: 0, y: 0, z: 0 })
    layout.extents.max.copy({ x: 1000000, y: 1000000, z: 0 })
    this.db.objects.layout.setAt(layout.layoutName, layout)
    modelSpace.layoutId = layout.objectId

    // AutoCAD expects at least one paper-space block/layout pair.
    if (
      !this.db.tables.blockTable.getAt(
        AcDbBlockTableRecord.PAPER_SPACE_NAME_PREFIX
      )
    ) {
      const paperSpace = new AcDbBlockTableRecord()
      paperSpace.name = AcDbBlockTableRecord.PAPER_SPACE_NAME_PREFIX
      this.db.tables.blockTable.add(paperSpace)

      const paperLayout = new AcDbLayout()
      paperLayout.layoutName = 'Layout1'
      paperLayout.tabOrder = 1
      paperLayout.blockTableRecordId = paperSpace.objectId
      // Use non-420 extents so DXF dumps do not false-positive on true-color
      // group code 420 in version-dialect tests.
      paperLayout.limits.min.copy({ x: 0, y: 0 })
      paperLayout.limits.max.copy({ x: 12, y: 9 })
      paperLayout.extents.min.copy({ x: 0, y: 0, z: 0 })
      paperLayout.extents.max.copy({ x: 12, y: 9, z: 0 })
      this.db.objects.layout.setAt(paperLayout.layoutName, paperLayout)
      paperSpace.layoutId = paperLayout.objectId
    }
  }

  createArrowBlock() {
    // Legacy alias kept for drawings that already reference _CAXARROW
    this.ensureArrowBlock('_CAXARROW')
    this.ensureArrowBlock('_CLOSEDFILLED')
  }

  /**
   * Ensure a standard AutoCAD-style arrowhead block exists in the block table.
   * Arrow geometry is authored in unit size with the insertion point at the
   * origin and the body along -X; inserts rotate it so +X points along the
   * dimension line toward the outside.
   */
  ensureArrowBlock(blockName: string) {
    if (!blockName) return
    if (this.db.tables.blockTable.getAt(blockName)) return

    const name = blockName.toUpperCase()
    const block = new AcDbBlockTableRecord()
    block.name = blockName
    // The entities must not end up in the working database when another
    // database is being exported.
    block.database = this.db

    const add = (entity: AcDbEntity) => this.appendArrowEntity(block, entity)
    const addLine = (x1: number, y1: number, x2: number, y2: number) =>
      add(new AcDbLine({ x: x1, y: y1, z: 0 }, { x: x2, y: y2, z: 0 }))
    const addCircle = (radius: number) =>
      add(new AcDbCircle({ x: 0, y: 0, z: 0 }, radius))
    const addOutline = (points: AcGePoint2dLike[]) => {
      const outline = new AcDbPolyline()
      points.forEach((point, index) =>
        outline.addVertexAt(index, new AcGePoint2d(point.x, point.y))
      )
      outline.closed = true
      add(outline)
    }
    const addFilled = (points: AcGePoint2dLike[]) => {
      const hatch = new AcDbHatch()
      hatch.patternName = HATCH_PATTERN_SOLID
      const loop = new AcGeLoop2d()
      points.forEach((point, index) =>
        loop.add(new AcGeLine2d(point, points[(index + 1) % points.length]))
      )
      hatch.add(loop)
      add(hatch)
    }
    // AutoCAD stores filled dots as a donut: two half circles whose width
    // equals their diameter, which leaves no hole.
    const addFilledDot = (radius: number) => {
      const dot = new AcDbPolyline()
      const half = radius / 2
      dot.addVertexAt(0, new AcGePoint2d(-half, 0), 1, radius, radius)
      dot.addVertexAt(1, new AcGePoint2d(half, 0), 1, radius, radius)
      dot.closed = true
      add(dot)
    }

    const triangle = [
      { x: 0, y: 0 },
      { x: -1, y: ARROW_HALF_WIDTH },
      { x: -1, y: -ARROW_HALF_WIDTH }
    ]
    const box = [
      { x: -0.5, y: -0.5 },
      { x: 0.5, y: -0.5 },
      { x: 0.5, y: 0.5 },
      { x: -0.5, y: 0.5 }
    ]
    // The datum triangle sits with its base on the insertion point.
    const datum = [
      { x: 0, y: DATUM_HALF_WIDTH },
      { x: 0, y: -DATUM_HALF_WIDTH },
      { x: -1, y: 0 }
    ]
    const addOpenArrow = (x: number, halfWidth: number) => {
      addLine(x, halfWidth, 0, 0)
      addLine(0, 0, x, -halfWidth)
      addLine(0, 0, -1, 0)
    }
    // Connects shapes centered on the insertion point to the dimension line.
    const addTail = () => addLine(-0.5, 0, -1, 0)

    switch (name) {
      case '_CLOSED':
        addOutline(triangle)
        addLine(0, 0, -1, 0)
        break
      case '_CLOSEDBLANK':
        addOutline(triangle)
        break
      case '_OPEN':
        addOpenArrow(-1, ARROW_HALF_WIDTH)
        break
      case '_OPEN30':
        addOpenArrow(-1, OPEN30_HALF_WIDTH)
        break
      case '_OPEN90':
        addOpenArrow(-0.5, 0.5)
        break
      case '_OBLIQUE':
        addLine(-0.5, -0.5, 0.5, 0.5)
        break
      case '_ARCHTICK': {
        const tick = new AcDbPolyline()
        const width = ARCH_TICK_WIDTH
        tick.addVertexAt(0, new AcGePoint2d(-0.5, -0.5), 0, width, width)
        tick.addVertexAt(1, new AcGePoint2d(0.5, 0.5), 0, width, width)
        add(tick)
        break
      }
      case '_DOT':
        addFilledDot(0.5)
        addTail()
        break
      case '_DOTSMALL':
        addFilledDot(0.125)
        break
      case '_DOTBLANK':
        addCircle(0.5)
        addTail()
        break
      case '_SMALL':
        addCircle(0.25)
        break
      case '_ORIGIN':
        addCircle(0.5)
        addLine(0, 0, -1, 0)
        break
      case '_ORIGIN2':
        addCircle(0.5)
        addCircle(0.25)
        addTail()
        break
      case '_BOXFILLED':
        addFilled(box)
        addTail()
        break
      case '_BOXBLANK':
        addOutline(box)
        addTail()
        break
      case '_DATUMFILLED':
        addFilled(datum)
        break
      case '_DATUMBLANK':
        addOutline(datum)
        break
      case '_INTEGRAL': {
        const r = INTEGRAL_RADIUS
        add(new AcDbArc({ x: -r, y: 0, z: 0 }, r, -Math.PI / 2, 0))
        add(new AcDbArc({ x: r, y: 0, z: 0 }, r, Math.PI / 2, Math.PI))
        break
      }
      case '_NONE':
        // empty block
        break
      default:
        // _CLOSEDFILLED, the legacy _CAXARROW and unknown names
        addFilled(triangle)
        break
    }

    this.db.tables.blockTable.add(block)
  }

  /**
   * Arrowheads are authored ByBlock. An INSERT or leader then paints them
   * with the dimension line color (DIMCLRD). Leaving the default ByLayer
   * color makes the arrow follow layer 0 / CECOLOR, which is black when the
   * leader line itself is a style color.
   *
   * They are also authored on layer 0, like the entities of generated
   * dimension blocks, so they follow the layer of the entity that references
   * the block. An entity without a layer takes the current layer (CLAYER, or
   * HPLAYER for hatches), which would tie every generated arrowhead to that
   * layer's state.
   *
   * The remaining common properties are assigned for the same reason: left
   * unset they are seeded from CELTYPE, CELWEIGHT, CELTSCALE and
   * HPTRANSPARENCY. Linetype and lineweight are ByBlock, linetype scale is 1
   * and transparency is ByLayer, as in arrow blocks stored by AutoCAD.
   */
  private appendArrowEntity(block: AcDbBlockTableRecord, entity: AcDbEntity) {
    entity.color = new AcCmColor().setByBlock()
    entity.layer = '0'
    entity.lineType = ByBlock
    entity.lineWeight = AcGiLineWeight.ByBlock
    entity.linetypeScale = 1
    entity.transparency = new AcCmTransparency()
    block.appendEntity(entity)
  }
}
