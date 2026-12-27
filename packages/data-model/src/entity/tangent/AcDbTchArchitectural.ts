import { AcGePoint2d, AcGePoint3d } from '@mlightcad/geometry-engine'

import {
  acdbMeasuredBlocks,
  acdbVisitBlock
} from '../../misc/AcDbVisitedBlocks.js'
import { AcDbArc } from '../AcDbArc.js'
import { AcDbEntity } from '../AcDbEntity.js'
import { AcDbEntityRuntimeProperty } from '../AcDbEntityProperties.js'
import { AcDbLine } from '../AcDbLine.js'
import { AcDbPolyline } from '../AcDbPolyline.js'
import { AcDbTextHorizontalMode, AcDbTextVerticalMode } from '../AcDbText.js'
import {
  acdbCreateTchBlockRefEntity,
  acdbCreateTchPolylineEntity,
  acdbCreateTchSolidHatchEntity,
  acdbCreateTchTextEntity,
  acdbOffsetTchPath,
  AcDbTchBulgeVertexLike,
  AcDbTchEntity,
  AcDbTchLabelLike,
  AcDbTchPolylineLoopLike
} from './AcDbTchEntity.js'

/**
 * Semantic Tianzheng wall / curtain wall (`TCH_WALL`, `TCH_CURTAIN_WALL`, `TCH_WALL_PATCH`).
 */
export class AcDbTchWall extends AcDbTchEntity {
  static override typeName: string = 'TchWall'

  start = new AcGePoint3d()
  end = new AcGePoint3d(1000, 0, 0)
  leftOffset = 100
  rightOffset = 100
  height = 3000
  bulge = 0
  drawStartCap = true
  drawEndCap = true
  isCurtainWall = false
  mullionSpacing = 1200

  get totalThickness(): number {
    return this.leftOffset + this.rightOffset
  }

  override buildPrimitives(): AcDbEntity[] {
    const dx = this.end.x - this.start.x
    const dy = this.end.y - this.start.y
    const dz = this.end.z - this.start.z
    const xyLen = Math.hypot(dx, dy)
    if (xyLen <= 1e-4) {
      if (Math.abs(dz) > 1e-4) {
        return [new AcDbLine(this.start.clone(), this.end.clone())]
      }
      return []
    }

    const out: AcDbEntity[] = []
    const z = this.start.z

    if (Math.abs(this.bulge) > 1e-6) {
      // Curved wall: offset the 2-vertex bulged baseline to left and right
      const basePath = [
        { x: this.start.x, y: this.start.y, bulge: this.bulge },
        { x: this.end.x, y: this.end.y, bulge: 0 }
      ]
      const leftPoly =
        this.leftOffset > 0
          ? acdbOffsetTchPath(basePath, false, this.leftOffset, z)
          : (acdbCreateTchPolylineEntity({ vertices: basePath }, z) ?? null)
      const rightPoly =
        this.rightOffset > 0
          ? acdbOffsetTchPath(basePath, false, -this.rightOffset, z)
          : (acdbCreateTchPolylineEntity({ vertices: basePath }, z) ?? null)

      if (leftPoly) out.push(leftPoly)
      if (rightPoly) out.push(rightPoly)
      if (
        leftPoly &&
        rightPoly &&
        leftPoly.numberOfVertices >= 2 &&
        rightPoly.numberOfVertices >= 2
      ) {
        if (this.drawStartCap) {
          out.push(
            new AcDbLine(leftPoly.getPoint3dAt(0), rightPoly.getPoint3dAt(0))
          )
        }
        if (this.drawEndCap) {
          const li = leftPoly.numberOfVertices - 1
          const ri = rightPoly.numberOfVertices - 1
          out.push(
            new AcDbLine(leftPoly.getPoint3dAt(li), rightPoly.getPoint3dAt(ri))
          )
        }
      }
      return out
    }

    const ux = dx / xyLen
    const uy = dy / xyLen
    const nx = -uy
    const ny = ux

    const sLeft = new AcGePoint3d(
      this.start.x + nx * this.leftOffset,
      this.start.y + ny * this.leftOffset,
      z
    )
    const eLeft = new AcGePoint3d(
      this.end.x + nx * this.leftOffset,
      this.end.y + ny * this.leftOffset,
      this.end.z
    )
    const sRight = new AcGePoint3d(
      this.start.x - nx * this.rightOffset,
      this.start.y - ny * this.rightOffset,
      z
    )
    const eRight = new AcGePoint3d(
      this.end.x - nx * this.rightOffset,
      this.end.y - ny * this.rightOffset,
      this.end.z
    )

    out.push(new AcDbLine(sLeft, eLeft), new AcDbLine(sRight, eRight))
    if (this.drawStartCap) out.push(new AcDbLine(sLeft.clone(), sRight.clone()))
    if (this.drawEndCap) out.push(new AcDbLine(eLeft.clone(), eRight.clone()))

    if (this.isCurtainWall) {
      // Glazing centerline + mullion ticks
      out.push(new AcDbLine(this.start.clone(), this.end.clone()))
      const spacing = Math.max(300, this.mullionSpacing || 1200)
      for (let d = spacing; d < xyLen - 50; d += spacing) {
        const cx = this.start.x + ux * d
        const cy = this.start.y + uy * d
        out.push(
          new AcDbLine(
            new AcGePoint3d(
              cx + nx * this.leftOffset,
              cy + ny * this.leftOffset,
              z
            ),
            new AcGePoint3d(
              cx - nx * this.rightOffset,
              cy - ny * this.rightOffset,
              z
            )
          )
        )
      }
    }

    return out
  }

  protected override getTianzhengProperties(): AcDbEntityRuntimeProperty[] {
    const props: AcDbEntityRuntimeProperty[] = [
      ...this.tchPointProps(['startX', 'startY', 'startZ'], () => this.start),
      ...this.tchPointProps(['endX', 'endY', 'endZ'], () => this.end),
      this.tchProp('thickness', 'float', () => this.totalThickness),
      this.tchProp('leftOffset', 'float', () => this.leftOffset),
      this.tchProp('rightOffset', 'float', () => this.rightOffset),
      this.tchProp('height', 'float', () => this.height),
      this.tchProp('bulge', 'float', () => this.bulge),
      this.tchProp('isCurtainWall', 'boolean', () => this.isCurtainWall),
      this.tchProp('drawStartCap', 'boolean', () => this.drawStartCap),
      this.tchProp('drawEndCap', 'boolean', () => this.drawEndCap)
    ]
    if (this.isCurtainWall) {
      props.push(
        this.tchProp('mullionSpacing', 'float', () => this.mullionSpacing)
      )
    }
    return props
  }
}

/**
 * Semantic Tianzheng door / window / corner window (`TCH_OPENING`, `TCH_CORNER_WINDOW`).
 */
export class AcDbTchOpening extends AcDbTchEntity {
  static override typeName: string = 'TchOpening'

  center = new AcGePoint3d()
  width = 900
  secondWidth?: number
  cornerAngle = Math.PI * 0.5
  halfThickness = 100
  height = 2100
  sillHeight = 0
  rotation = 0
  swingType: 0 | 1 | 2 | 3 | 4 = 1
  flipX = false
  flipY = false
  label?: string
  labelHeight = 300
  blockName?: string

  override buildPrimitives(): AcDbEntity[] {
    if (!(this.width > 0)) return []
    const out: AcDbEntity[] = []
    let drawnByBlock = false

    if (this.blockName && this.isUnitPlanBlock(this.blockName)) {
      // Library plan blocks are unit-sized: windows span [-0.5, 0.5] across the
      // wall, door leaves start at y = 0 and are as long as the opening is wide.
      const sx = this.flipX ? -1 : 1
      const sy = this.flipY ? -1 : 1
      const isWindow = this.swingType === 0 || this.swingType === 3
      const ht = Math.max(30, this.halfThickness)
      const shift = isWindow ? 0 : ht * sy
      const br = acdbCreateTchBlockRefEntity({
        blockName: this.blockName,
        position: {
          x: this.center.x - Math.sin(this.rotation) * shift,
          y: this.center.y + Math.cos(this.rotation) * shift,
          z: this.center.z
        },
        scaleX: this.width * sx,
        scaleY: (isWindow ? ht * 2 : this.width) * sy,
        scaleZ: 1,
        rotation: this.rotation
      })
      if (br) {
        out.push(br)
        drawnByBlock = true
      }
    }

    const z = this.center.z
    const cos = Math.cos(this.rotation)
    const sin = Math.sin(this.rotation)
    const sx = this.flipX ? -1 : 1
    const sy = this.flipY ? -1 : 1
    const toWcs = (lx: number, ly: number): AcGePoint3d => {
      const x = lx * sx
      const y = ly * sy
      return new AcGePoint3d(
        this.center.x + x * cos - y * sin,
        this.center.y + x * sin + y * cos,
        z
      )
    }

    const hw = this.width * 0.5
    const ht = Math.max(30, this.halfThickness)

    if (!drawnByBlock) {
      this.buildSymbol(out, toWcs, hw, ht)
    }

    if (this.label && this.labelHeight > 0) {
      const upsideDown = cos < -1e-9 || (Math.abs(cos) <= 1e-9 && sin < 0)
      const lbl = acdbCreateTchTextEntity({
        text: this.label,
        position: toWcs(0, -ht - this.labelHeight * 0.8),
        height: this.labelHeight,
        rotation: upsideDown ? this.rotation + Math.PI : this.rotation,
        horizontalMode: AcDbTextHorizontalMode.CENTER,
        verticalMode: AcDbTextVerticalMode.MIDDLE
      })
      if (lbl) out.push(lbl)
    }

    return out
  }

  /**
   * Checks whether `blockName` is a unit-sized (`~1 x 1`) 2D plan symbol block.
   * Full-size 3D blocks (e.g. `$TCHSYS$TWODOOR`, `$TCHSYS$DOOR3D`) must not be
   * scaled by `this.width`, which would blow a 900 mm door up to 1,080,000 mm.
   */
  private isUnitPlanBlock(blockName: string): boolean {
    if (/\$TCHSYS\$(?:.*3D|TWODOOR)$/i.test(blockName)) return false
    const btr = this.tryGetDatabase()?.tables.blockTable.getAt(blockName)
    if (!btr) return true
    let minX = Infinity
    let maxX = -Infinity
    let minZ = Infinity
    let maxZ = -Infinity
    acdbVisitBlock(acdbMeasuredBlocks, btr, ent => {
      const ext = ent.geometricExtents
      if (ext.isEmpty()) return
      if (ext.min.x < minX) minX = ext.min.x
      if (ext.max.x > maxX) maxX = ext.max.x
      if (ext.min.z < minZ) minZ = ext.min.z
      if (ext.max.z > maxZ) maxZ = ext.max.z
    })
    if (minZ <= maxZ && maxZ - minZ > 10) return false
    if (minX <= maxX && maxX - minX > 4) return false
    return true
  }

  private buildSymbol(
    out: AcDbEntity[],
    toWcs: (lx: number, ly: number) => AcGePoint3d,
    hw: number,
    ht: number
  ): void {
    // Jamb end lines
    out.push(
      new AcDbLine(toWcs(-hw, -ht), toWcs(-hw, ht)),
      new AcDbLine(toWcs(hw, -ht), toWcs(hw, ht))
    )

    const addSwingLeaf = (hingeX: number, closeDirX: number, leaf: number) => {
      if (!(leaf > 0)) return
      const hinge = toWcs(hingeX, ht)
      const tip = toWcs(hingeX, ht + leaf)
      const closed = toWcs(hingeX + closeDirX * leaf, ht)
      out.push(new AcDbLine(hinge, tip))
      const angTip = Math.atan2(tip.y - hinge.y, tip.x - hinge.x)
      const angClosed = Math.atan2(closed.y - hinge.y, closed.x - hinge.x)
      const twoPi = Math.PI * 2
      const delta = (((angClosed - angTip) % twoPi) + twoPi) % twoPi
      const [a0, a1] =
        delta <= Math.PI ? [angTip, angClosed] : [angClosed, angTip]
      out.push(new AcDbArc(hinge.clone(), leaf, a0, a1))
    }

    if (this.swingType === 0 || this.swingType === 3) {
      // Window / sliding symbol: outer sill lines + glazing centerline(s)
      out.push(
        new AcDbLine(toWcs(-hw, -ht), toWcs(hw, -ht)),
        new AcDbLine(toWcs(-hw, ht), toWcs(hw, ht)),
        new AcDbLine(toWcs(-hw, -ht * 0.2), toWcs(hw, -ht * 0.2)),
        new AcDbLine(toWcs(-hw, ht * 0.2), toWcs(hw, ht * 0.2))
      )
    } else if (this.swingType === 2) {
      // Double-leaf swing door (supports unequal 子母门 via secondWidth)
      const leafL =
        this.secondWidth &&
        this.secondWidth > 0 &&
        this.secondWidth < this.width
          ? this.secondWidth
          : hw
      const leafR = this.width - leafL
      addSwingLeaf(-hw, 1, leafL)
      addSwingLeaf(hw, -1, leafR)
    } else if (
      this.swingType === 4 &&
      this.secondWidth &&
      this.secondWidth > 0
    ) {
      // Corner / bay window: primary leg + perpendicular second leg
      const w2 = this.secondWidth
      out.push(
        new AcDbLine(toWcs(-hw, -ht), toWcs(hw, -ht)),
        new AcDbLine(toWcs(-hw, ht), toWcs(hw, ht)),
        new AcDbLine(toWcs(-hw, 0), toWcs(hw, 0)),
        new AcDbLine(toWcs(hw, 0), toWcs(hw, w2)),
        new AcDbLine(toWcs(hw - ht, 0), toWcs(hw - ht, w2)),
        new AcDbLine(toWcs(hw + ht, 0), toWcs(hw + ht, w2))
      )
    } else {
      // Single-leaf swing door: leaf + 90° swing arc
      addSwingLeaf(-hw, 1, this.width)
    }
  }

  protected override getTianzhengProperties(): AcDbEntityRuntimeProperty[] {
    const props: AcDbEntityRuntimeProperty[] = [
      ...this.tchPointProps(
        ['centerX', 'centerY', 'centerZ'],
        () => this.center
      ),
      this.tchProp('width', 'float', () => this.width),
      this.tchProp('height', 'float', () => this.height),
      this.tchProp('halfThickness', 'float', () => this.halfThickness),
      this.tchProp('sillHeight', 'float', () => this.sillHeight),
      this.tchProp('rotation', 'float', () => this.rotation),
      this.tchEnumProp('swingType', () => this.swingType, [
        { label: 'TchSwingWindow', value: 0 },
        { label: 'TchSwingSingleDoor', value: 1 },
        { label: 'TchSwingDoubleDoor', value: 2 },
        { label: 'TchSwingSliding', value: 3 },
        { label: 'TchSwingCorner', value: 4 }
      ]),
      this.tchProp('flipX', 'boolean', () => this.flipX),
      this.tchProp('flipY', 'boolean', () => this.flipY)
    ]
    if (this.swingType === 4) {
      props.push(this.tchProp('cornerAngle', 'float', () => this.cornerAngle))
    }
    if (this.secondWidth !== undefined) {
      props.push(
        this.tchProp('secondWidth', 'float', () => this.secondWidth ?? 0)
      )
    }
    if (this.label) {
      props.push(this.tchProp('label', 'string', () => this.label ?? ''))
      props.push(this.tchProp('labelHeight', 'float', () => this.labelHeight))
    }
    if (this.blockName) {
      props.push(
        this.tchProp('blockName', 'string', () => this.blockName ?? '')
      )
    }
    return props
  }
}

/**
 * Semantic Tianzheng room / space (`TCH_SPACE`).
 */
export class AcDbTchSpace extends AcDbTchEntity {
  static override typeName: string = 'TchSpace'

  vertices: AcDbTchBulgeVertexLike[] = []
  closed = true
  areaM2?: number
  perimeterMm?: number
  name?: string
  number?: string
  labelPosition?: AcGePoint3d
  labelHeight = 350

  override buildPrimitives(): AcDbEntity[] {
    const out: AcDbEntity[] = []
    const boundary = acdbCreateTchPolylineEntity({
      vertices: this.vertices,
      closed: this.closed
    })
    if (boundary) out.push(boundary)

    if (this.labelPosition && (this.name || this.areaM2 !== undefined)) {
      const h = Math.max(100, this.labelHeight)
      if (this.name) {
        const nameTxt = acdbCreateTchTextEntity({
          text: this.name,
          position: {
            x: this.labelPosition.x,
            y: this.labelPosition.y + (this.areaM2 !== undefined ? h * 0.6 : 0),
            z: this.labelPosition.z
          },
          height: h,
          horizontalMode: AcDbTextHorizontalMode.CENTER,
          verticalMode: AcDbTextVerticalMode.MIDDLE
        })
        if (nameTxt) out.push(nameTxt)
      }
      if (this.areaM2 !== undefined) {
        const areaTxt = acdbCreateTchTextEntity({
          text: `${this.areaM2.toFixed(2)}m²`,
          position: {
            x: this.labelPosition.x,
            y: this.labelPosition.y - (this.name ? h * 0.7 : 0),
            z: this.labelPosition.z
          },
          height: h * 0.85,
          horizontalMode: AcDbTextHorizontalMode.CENTER,
          verticalMode: AcDbTextVerticalMode.MIDDLE
        })
        if (areaTxt) out.push(areaTxt)
      }
    }

    return out
  }

  protected override getTianzhengProperties(): AcDbEntityRuntimeProperty[] {
    const props: AcDbEntityRuntimeProperty[] = [
      this.tchProp('closed', 'boolean', () => this.closed),
      this.tchProp('labelHeight', 'float', () => this.labelHeight)
    ]
    if (this.name !== undefined) {
      props.push(this.tchProp('roomName', 'string', () => this.name ?? ''))
    }
    if (this.number !== undefined) {
      props.push(this.tchProp('number', 'string', () => this.number ?? ''))
    }
    if (this.areaM2 !== undefined) {
      props.push(this.tchProp('areaM2', 'float', () => this.areaM2 ?? 0))
    }
    if (this.perimeterMm !== undefined) {
      props.push(
        this.tchProp('perimeterMm', 'float', () => this.perimeterMm ?? 0)
      )
    }
    if (this.labelPosition) {
      props.push(
        ...this.tchPointProps(
          ['positionX', 'positionY', 'positionZ'],
          () => this.labelPosition!
        )
      )
    }
    return props
  }
}

export interface AcDbTchSheetCellSpec {
  readonly row: number
  readonly col: number
  readonly rowSpan?: number
  readonly colSpan?: number
  readonly text: string
  readonly height: number
}

/**
 * Semantic Tianzheng schedule / sheet table (`TCH_SHEET`).
 */
export class AcDbTchSheet extends AcDbTchEntity {
  static override typeName: string = 'TchSheet'

  origin = new AcGePoint3d()
  rotation = 0
  rowHeights: number[] = []
  colWidths: number[] = []
  title?: string
  titleHeight = 450
  cells: AcDbTchSheetCellSpec[] = []

  protected override getTianzhengProperties(): AcDbEntityRuntimeProperty[] {
    const props: AcDbEntityRuntimeProperty[] = [
      ...this.tchPointProps(
        ['originX', 'originY', 'originZ'],
        () => this.origin
      ),
      this.tchProp('rotation', 'float', () => this.rotation),
      this.tchProp('rowCount', 'int', () => this.rowHeights.length),
      this.tchProp('columnCount', 'int', () => this.colWidths.length),
      this.tchProp('titleHeight', 'float', () => this.titleHeight)
    ]
    if (this.title) {
      props.push(this.tchProp('title', 'string', () => this.title ?? ''))
    }
    return props
  }

  override buildPrimitives(): AcDbEntity[] {
    if (this.rowHeights.length === 0 || this.colWidths.length === 0) return []
    const out: AcDbEntity[] = []
    const z = this.origin.z
    const cos = Math.cos(this.rotation)
    const sin = Math.sin(this.rotation)
    const toWcs = (lx: number, ly: number) =>
      new AcGePoint3d(
        this.origin.x + lx * cos - ly * sin,
        this.origin.y + lx * sin + ly * cos,
        z
      )

    const colOffsets: number[] = [0]
    for (const w of this.colWidths) {
      colOffsets.push(colOffsets[colOffsets.length - 1]! + w)
    }
    const rowOffsets: number[] = [0]
    for (const h of this.rowHeights) {
      rowOffsets.push(rowOffsets[rowOffsets.length - 1]! - h)
    }

    const totalW = colOffsets[colOffsets.length - 1]!
    const totalY = rowOffsets[rowOffsets.length - 1]!

    for (const y of rowOffsets) {
      out.push(new AcDbLine(toWcs(0, y), toWcs(totalW, y)))
    }
    for (const x of colOffsets) {
      out.push(new AcDbLine(toWcs(x, 0), toWcs(x, totalY)))
    }

    if (this.title) {
      const titleEnt = acdbCreateTchTextEntity({
        text: this.title,
        position: toWcs(totalW * 0.5, this.titleHeight * 0.9),
        height: this.titleHeight,
        rotation: this.rotation,
        horizontalMode: AcDbTextHorizontalMode.CENTER,
        verticalMode: AcDbTextVerticalMode.MIDDLE
      })
      if (titleEnt) out.push(titleEnt)
    }

    for (const cell of this.cells) {
      if (!cell.text) continue
      const x0 = colOffsets[cell.col] ?? 0
      const x1 =
        colOffsets[
          Math.min(colOffsets.length - 1, cell.col + (cell.colSpan ?? 1))
        ] ?? x0
      const y0 = rowOffsets[cell.row] ?? 0
      const y1 =
        rowOffsets[
          Math.min(rowOffsets.length - 1, cell.row + (cell.rowSpan ?? 1))
        ] ?? y0
      const txt = acdbCreateTchTextEntity({
        text: cell.text,
        position: toWcs((x0 + x1) * 0.5, (y0 + y1) * 0.5),
        height: cell.height,
        rotation: this.rotation,
        horizontalMode: AcDbTextHorizontalMode.CENTER,
        verticalMode: AcDbTextVerticalMode.MIDDLE
      })
      if (txt) out.push(txt)
    }

    return out
  }
}

/**
 * Semantic Tianzheng closed/open outline entity (`TCH_COLUMN`, `TCH_RECT`).
 */
export class AcDbTchOutline extends AcDbTchEntity {
  static override typeName: string = 'TchOutline'

  loops: AcDbTchPolylineLoopLike[] = []
  extraLines: Array<{ start: AcGePoint3d; end: AcGePoint3d }> = []
  labels: AcDbTchLabelLike[] = []

  protected override getTianzhengProperties(): AcDbEntityRuntimeProperty[] {
    const props: AcDbEntityRuntimeProperty[] = [
      ...this.tchLoopProps(() => this.loops)
    ]
    if (this.labels.some(item => item.text)) {
      props.push(
        this.tchProp(
          'label',
          'string',
          () => this.labels.find(item => item.text)?.text ?? ''
        )
      )
    }
    return props
  }

  override buildPrimitives(): AcDbEntity[] {
    const out: AcDbEntity[] = []
    for (const loop of this.loops) {
      if (loop.filled && loop.closed) {
        const hatch = acdbCreateTchSolidHatchEntity(loop)
        if (hatch) out.push(hatch)
      }
      const poly = acdbCreateTchPolylineEntity(loop)
      if (poly) out.push(poly)
    }
    for (const seg of this.extraLines) {
      out.push(new AcDbLine(seg.start.clone(), seg.end.clone()))
    }
    for (const lbl of this.labels) {
      const txt = acdbCreateTchTextEntity(lbl)
      if (txt) out.push(txt)
    }
    return out
  }
}

/**
 * Semantic Tianzheng stair (`TCH_RECTSTAIR`, `TCH_PARALLELSTAIR`, `TCH_MULTISTAIR`,
 * `TCH_CROSSSTAIR`, `TCH_LINESTAIR`, `TCH_ARCSTAIR`).
 */
export class AcDbTchStair extends AcDbTchEntity {
  static override typeName: string = 'TchStair'

  stairType: 'rect' | 'parallel' | 'multi' | 'cross' | 'line' | 'arc' = 'rect'
  origin = new AcGePoint3d()
  rotation = 0
  width = 2600
  length = 5000
  flightWidth = 1200
  wellWidth = 200
  landingStart = 1200
  landingEnd = 1200
  stepCount = 9
  stepTread = 260
  innerRadius = 1200
  outerRadius = 2400
  sweepAngle = Math.PI
  showHandrail = true
  showArrow = true
  polylines: AcDbTchPolylineLoopLike[] = []

  override buildPrimitives(): AcDbEntity[] {
    const out: AcDbEntity[] = []
    for (const loop of this.polylines) {
      const p = acdbCreateTchPolylineEntity(loop)
      if (p) out.push(p)
    }

    const z = this.origin.z
    const cos = Math.cos(this.rotation)
    const sin = Math.sin(this.rotation)
    const toWcs = (lx: number, ly: number) =>
      new AcGePoint3d(
        this.origin.x + lx * cos - ly * sin,
        this.origin.y + lx * sin + ly * cos,
        z
      )

    if (
      this.stairType === 'arc' &&
      this.outerRadius > this.innerRadius &&
      this.innerRadius > 0
    ) {
      const a0 = this.rotation
      const a1 = this.rotation + (this.sweepAngle || Math.PI)
      out.push(
        new AcDbArc(this.origin.clone(), this.innerRadius, a0, a1),
        new AcDbArc(this.origin.clone(), this.outerRadius, a0, a1)
      )
      const n = Math.max(2, Math.min(64, this.stepCount))
      for (let i = 0; i <= n; i++) {
        const a = a0 + ((a1 - a0) * i) / n
        const ca = Math.cos(a)
        const sa = Math.sin(a)
        out.push(
          new AcDbLine(
            new AcGePoint3d(
              this.origin.x + ca * this.innerRadius,
              this.origin.y + sa * this.innerRadius,
              z
            ),
            new AcGePoint3d(
              this.origin.x + ca * this.outerRadius,
              this.origin.y + sa * this.outerRadius,
              z
            )
          )
        )
      }
      return out
    }

    // Outer rectangle boundary when no explicit loop was provided
    if (out.length === 0) {
      const box = new AcDbPolyline()
      const corners = [
        toWcs(0, 0),
        toWcs(this.width, 0),
        toWcs(this.width, this.length),
        toWcs(0, this.length)
      ]
      corners.forEach((pt, idx) =>
        box.addVertexAt(idx, new AcGePoint2d(pt.x, pt.y))
      )
      box.closed = true
      if (z !== 0) box.elevation = z
      out.push(box)
    }

    const nSteps = Math.max(2, Math.min(48, this.stepCount))
    const yStart = this.stairType === 'line' ? 0 : this.landingStart
    const tread =
      this.stepTread > 0 ? this.stepTread : (this.length - yStart * 2) / nSteps
    const f1 = Math.min(
      this.width,
      this.flightWidth > 0 ? this.flightWidth : this.width * 0.45
    )

    for (let i = 0; i <= nSteps; i++) {
      const y = yStart + i * tread
      if (y > this.length) break
      out.push(new AcDbLine(toWcs(0, y), toWcs(f1, y)))
      if (this.stairType !== 'line' && f1 + this.wellWidth < this.width) {
        out.push(
          new AcDbLine(toWcs(f1 + this.wellWidth, y), toWcs(this.width, y))
        )
      }
    }

    // Well rectangle
    if (this.stairType !== 'line' && f1 + this.wellWidth < this.width) {
      const yEnd = yStart + nSteps * tread
      out.push(
        new AcDbLine(toWcs(f1, yStart), toWcs(f1, yEnd)),
        new AcDbLine(
          toWcs(f1 + this.wellWidth, yStart),
          toWcs(f1 + this.wellWidth, yEnd)
        )
      )
    }

    // Direction arrow on first flight
    if (this.showArrow) {
      const yEnd = Math.min(this.length, yStart + nSteps * tread)
      const cx = f1 * 0.5
      out.push(
        new AcDbLine(toWcs(cx, yStart), toWcs(cx, yEnd)),
        new AcDbLine(
          toWcs(cx - tread * 0.4, yEnd - tread * 0.6),
          toWcs(cx, yEnd)
        ),
        new AcDbLine(
          toWcs(cx + tread * 0.4, yEnd - tread * 0.6),
          toWcs(cx, yEnd)
        )
      )
    }

    return out
  }

  protected override getTianzhengProperties(): AcDbEntityRuntimeProperty[] {
    const props: AcDbEntityRuntimeProperty[] = [
      this.tchEnumProp('stairType', () => this.stairType, [
        { label: 'TchStairRect', value: 'rect' },
        { label: 'TchStairParallel', value: 'parallel' },
        { label: 'TchStairMulti', value: 'multi' },
        { label: 'TchStairCross', value: 'cross' },
        { label: 'TchStairLine', value: 'line' },
        { label: 'TchStairArc', value: 'arc' }
      ]),
      ...this.tchPointProps(
        ['originX', 'originY', 'originZ'],
        () => this.origin
      ),
      this.tchProp('rotation', 'float', () => this.rotation),
      this.tchProp('width', 'float', () => this.width),
      this.tchProp('length', 'float', () => this.length),
      this.tchProp('flightWidth', 'float', () => this.flightWidth),
      this.tchProp('wellWidth', 'float', () => this.wellWidth),
      this.tchProp('landingStart', 'float', () => this.landingStart),
      this.tchProp('landingEnd', 'float', () => this.landingEnd),
      this.tchProp('stepCount', 'int', () => this.stepCount),
      this.tchProp('stepTread', 'float', () => this.stepTread),
      this.tchProp('showHandrail', 'boolean', () => this.showHandrail),
      this.tchProp('showArrow', 'boolean', () => this.showArrow)
    ]
    if (this.stairType === 'arc') {
      props.push(
        this.tchProp('innerRadius', 'float', () => this.innerRadius),
        this.tchProp('outerRadius', 'float', () => this.outerRadius),
        this.tchProp('sweepAngle', 'float', () => this.sweepAngle)
      )
    }
    return props
  }
}

/**
 * Semantic Tianzheng pitched / sloped roof (`TCH_MOUNTROOF`, `TCH_SLOPEROOF`).
 */
export class AcDbTchMountRoof extends AcDbTchEntity {
  static override typeName: string = 'TchMountRoof'

  loops: AcDbTchPolylineLoopLike[] = []
  ridgeSegments: Array<{ start: AcGePoint3d; end: AcGePoint3d }> = []

  protected override getTianzhengProperties(): AcDbEntityRuntimeProperty[] {
    return [
      ...this.tchLoopProps(() => this.loops),
      this.tchProp('ridgeCount', 'int', () => this.ridgeSegments.length)
    ]
  }

  override buildPrimitives(): AcDbEntity[] {
    const out: AcDbEntity[] = []
    for (const loop of this.loops) {
      const p = acdbCreateTchPolylineEntity(loop)
      if (p) out.push(p)
    }
    for (const seg of this.ridgeSegments) {
      out.push(new AcDbLine(seg.start.clone(), seg.end.clone()))
    }
    return out
  }
}

/**
 * Semantic Tianzheng slab / balcony / handrail / apron / step (`TCH_SLAB`,
 * `TCH_BALCONY`, `TCH_HANDRAIL`, `TCH_APRON`, `TCH_STEP`).
 */
export class AcDbTchSlab extends AcDbTchEntity {
  static override typeName: string = 'TchSlab'

  slabKind: 'slab' | 'balcony' | 'handrail' | 'apron' | 'step' = 'slab'
  loops: AcDbTchPolylineLoopLike[] = []
  stepCount?: number
  offsetWidth?: number

  protected override getTianzhengProperties(): AcDbEntityRuntimeProperty[] {
    const props: AcDbEntityRuntimeProperty[] = [
      this.tchEnumProp('slabKind', () => this.slabKind, [
        { label: 'TchSlabSlab', value: 'slab' },
        { label: 'TchSlabBalcony', value: 'balcony' },
        { label: 'TchSlabHandrail', value: 'handrail' },
        { label: 'TchSlabApron', value: 'apron' },
        { label: 'TchSlabStep', value: 'step' }
      ])
    ]
    if (this.stepCount !== undefined) {
      props.push(this.tchProp('stepCount', 'int', () => this.stepCount ?? 0))
    }
    if (this.offsetWidth !== undefined) {
      props.push(
        this.tchProp('offsetWidth', 'float', () => this.offsetWidth ?? 0)
      )
    }
    props.push(...this.tchLoopProps(() => this.loops))
    return props
  }

  override buildPrimitives(): AcDbEntity[] {
    const out: AcDbEntity[] = []
    for (const loop of this.loops) {
      const p = acdbCreateTchPolylineEntity(loop)
      if (p) out.push(p)

      if (this.slabKind === 'step' && loop.vertices.length >= 2) {
        const steps = Math.max(1, Math.min(16, this.stepCount ?? 3))
        const tread = this.offsetWidth ?? 300
        for (let i = 1; i <= steps; i++) {
          const offsetPoly = acdbOffsetTchPath(
            loop.vertices,
            loop.closed === true,
            i * tread
          )
          if (offsetPoly) out.push(offsetPoly)
        }
      } else if (
        (this.slabKind === 'handrail' || this.slabKind === 'balcony') &&
        loop.vertices.length >= 2
      ) {
        const innerOffset = this.offsetWidth ?? 100
        const offsetPoly = acdbOffsetTchPath(
          loop.vertices,
          loop.closed === true,
          innerOffset
        )
        if (offsetPoly) out.push(offsetPoly)
      }
    }
    return out
  }
}
