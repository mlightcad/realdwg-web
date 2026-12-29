import { AcGePoint3d } from '@mlightcad/geometry-engine'

import { AcDbEntity } from '../AcDbEntity.js'
import { AcDbEntityRuntimeProperty } from '../AcDbEntityProperties.js'
import { AcDbTextHorizontalMode, AcDbTextVerticalMode } from '../AcDbText.js'
import {
  acdbCreateTchBlockRefEntity,
  acdbCreateTchCircleOrArcEntity,
  acdbCreateTchPolylineEntity,
  acdbCreateTchTextEntity,
  acdbOffsetTchPath,
  AcDbTchBulgeVertexLike,
  AcDbTchCircleLike,
  AcDbTchEntity,
  AcDbTchPolylineLoopLike
} from './AcDbTchEntity.js'

/**
 * Semantic Tianzheng MEP conduit / pipe / duct / cable tray / trench
 * (`TCH_PIPE`, `TCH_FLOORPIPE`, `TCH_DOUBLELINEPIPE`, `TCH_DBHVACDUCT`,
 * `TCH_CABLETRY`, `TCH_TRENCH`).
 */
export class AcDbTchMepSegment extends AcDbTchEntity {
  static override typeName: string = 'TchMepSegment'

  segmentKind:
    | 'pipe'
    | 'floorPipe'
    | 'doubleLinePipe'
    | 'hvacDuct'
    | 'cableTray'
    | 'trench' = 'pipe'
  vertices: AcDbTchBulgeVertexLike[] = []
  width = 100
  height?: number
  diameter?: number
  doubleLine = false
  centerLine = true
  label?: string
  labelPosition?: AcGePoint3d
  labelHeight = 300

  override buildPrimitives(): AcDbEntity[] {
    if (this.vertices.length < 2) return []
    const out: AcDbEntity[] = []
    const z = this.vertices[0]?.z ?? 0

    if (!this.doubleLine || this.centerLine) {
      const centerPoly = acdbCreateTchPolylineEntity(
        { vertices: this.vertices, closed: false },
        z
      )
      if (centerPoly) out.push(centerPoly)
    }

    if (this.doubleLine && this.width > 0) {
      const half = this.width * 0.5
      const left = acdbOffsetTchPath(this.vertices, false, half, z)
      const right = acdbOffsetTchPath(this.vertices, false, -half, z)
      if (left) out.push(left)
      if (right) out.push(right)
    }

    if (this.label && this.labelPosition && this.labelHeight > 0) {
      const txt = acdbCreateTchTextEntity({
        text: this.label,
        position: this.labelPosition,
        height: this.labelHeight,
        horizontalMode: AcDbTextHorizontalMode.CENTER,
        verticalMode: AcDbTextVerticalMode.MIDDLE
      })
      if (txt) out.push(txt)
    }

    return out
  }

  protected override getTianzhengProperties(): AcDbEntityRuntimeProperty[] {
    const props: AcDbEntityRuntimeProperty[] = [
      this.tchEnumProp('segmentKind', () => this.segmentKind, [
        { label: 'TchSegPipe', value: 'pipe' },
        { label: 'TchSegFloorPipe', value: 'floorPipe' },
        { label: 'TchSegDoubleLinePipe', value: 'doubleLinePipe' },
        { label: 'TchSegHvacDuct', value: 'hvacDuct' },
        { label: 'TchSegCableTray', value: 'cableTray' },
        { label: 'TchSegTrench', value: 'trench' }
      ]),
      this.tchProp('width', 'float', () => this.width),
      this.tchProp('doubleLine', 'boolean', () => this.doubleLine),
      this.tchProp('centerLine', 'boolean', () => this.centerLine),
      this.tchProp('vertexCount', 'int', () => this.vertices.length)
    ]
    if (this.vertices.length > 0) {
      props.push(
        ...this.tchPointProps(['startX', 'startY', 'startZ'], () => {
          const vertex = this.vertices[0]!
          return { x: vertex.x, y: vertex.y, z: vertex.z ?? 0 }
        }),
        ...this.tchPointProps(['endX', 'endY', 'endZ'], () => {
          const vertex = this.vertices[this.vertices.length - 1]!
          return { x: vertex.x, y: vertex.y, z: vertex.z ?? 0 }
        })
      )
    }
    if (this.height !== undefined) {
      props.push(this.tchProp('height', 'float', () => this.height ?? 0))
    }
    if (this.diameter !== undefined) {
      props.push(this.tchProp('diameter', 'float', () => this.diameter ?? 0))
    }
    if (this.label) {
      props.push(this.tchProp('label', 'string', () => this.label ?? ''))
      props.push(this.tchProp('labelHeight', 'float', () => this.labelHeight))
    }
    return props
  }
}

/**
 * Semantic Tianzheng MEP fitting / valve / equipment / terminal symbol
 * (`TCH_EQUIPMENT`, `TCH_PIPEFITTING`, `TCH_PIPEVALVE`, `TCH_DBHFITTING`,
 * `TCH_DBHEQUIPMENT`, `TCH_EFITTING`, `TCH_TRENCHFITTING`, `TCH_RADIATOR`,
 * `TCH_PUMP`, `TCH_WATERTANK`, `TCH_FIRE_EXTINGUISHER`, `TCH_WELL`).
 */
export class AcDbTchEquipment extends AcDbTchEntity {
  static override typeName: string = 'TchEquipment'

  equipmentKind = 'TCH_EQUIPMENT'
  center = new AcGePoint3d()
  rotation = 0
  width = 400
  depth = 400
  polylines: AcDbTchPolylineLoopLike[] = []
  circles: AcDbTchCircleLike[] = []
  label?: string
  labelHeight = 280
  blockName?: string

  override buildPrimitives(): AcDbEntity[] {
    const out: AcDbEntity[] = []

    if (this.blockName) {
      const br = acdbCreateTchBlockRefEntity({
        blockName: this.blockName,
        position: this.center,
        scaleX: 1,
        scaleY: 1,
        scaleZ: 1,
        rotation: this.rotation
      })
      if (br) out.push(br)
    }

    for (const loop of this.polylines) {
      const p = acdbCreateTchPolylineEntity(loop, this.center.z)
      if (p) out.push(p)
    }
    for (const c of this.circles) {
      const ent = acdbCreateTchCircleOrArcEntity(c)
      if (ent) out.push(ent)
    }

    if (this.label && this.labelHeight > 0) {
      const txt = acdbCreateTchTextEntity({
        text: this.label,
        position: this.center,
        height: this.labelHeight,
        rotation: this.rotation,
        horizontalMode: AcDbTextHorizontalMode.CENTER,
        verticalMode: AcDbTextVerticalMode.MIDDLE
      })
      if (txt) out.push(txt)
    }

    return out
  }

  protected override getTianzhengProperties(): AcDbEntityRuntimeProperty[] {
    const props: AcDbEntityRuntimeProperty[] = [
      this.tchEnumProp(
        'equipmentKind',
        () => this.equipmentKind,
        this.tchKindOptions(this.equipmentKind)
      ),
      ...this.tchPointProps(
        ['centerX', 'centerY', 'centerZ'],
        () => this.center
      ),
      this.tchProp('width', 'float', () => this.width),
      this.tchProp('depth', 'float', () => this.depth),
      this.tchProp('rotation', 'float', () => this.rotation)
    ]
    if (this.label) {
      props.push(this.tchProp('label', 'string', () => this.label ?? ''))
    }
    if (this.blockName) {
      props.push(
        this.tchProp('blockName', 'string', () => this.blockName ?? '')
      )
    }
    return props
  }
}
