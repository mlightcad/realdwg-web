import { AcGePoint3d } from '@mlightcad/geometry-engine'

import { AcDbCircle } from '../AcDbCircle.js'
import { AcDbEntity } from '../AcDbEntity.js'
import { AcDbEntityRuntimeProperty } from '../AcDbEntityProperties.js'
import { AcDbLine } from '../AcDbLine.js'
import { AcDbTextHorizontalMode, AcDbTextVerticalMode } from '../AcDbText.js'
import {
  acdbCreateTchBlockRefEntity,
  acdbCreateTchCircleOrArcEntity,
  acdbCreateTchPolylineEntity,
  acdbCreateTchSolidHatchEntity,
  acdbCreateTchTextEntity,
  AcDbTchBlockRefLike,
  AcDbTchCircleLike,
  AcDbTchEntity,
  AcDbTchLabelLike,
  AcDbTchPolylineLoopLike
} from './AcDbTchEntity.js'

/**
 * Semantic Tianzheng path / axis / symbol (`TCH_AXIS`, `TCH_AXIS_LABEL`,
 * `TCH_ARROW`, `TCH_CUT`, `TCH_RUPTURE`, `TCH_NORTHTHUMB`, `TCH_MULTILEADER`,
 * `TCH_COMPOSING`, `TCH_PATH_ARRAY`, `TCH_MODI`).
 */
export class AcDbTchPath extends AcDbTchEntity {
  static override typeName: string = 'TchPath'

  polylines: AcDbTchPolylineLoopLike[] = []
  circles: AcDbTchCircleLike[] = []
  labels: AcDbTchLabelLike[] = []
  blockRefs: AcDbTchBlockRefLike[] = []

  protected override getTianzhengProperties(): AcDbEntityRuntimeProperty[] {
    const props: AcDbEntityRuntimeProperty[] = [
      ...this.tchLoopProps(() => this.polylines)
    ]
    if (this.circles.length > 0) {
      props.push(this.tchProp('circleCount', 'int', () => this.circles.length))
    }
    if (this.labels.some(item => item.text)) {
      props.push(
        this.tchProp(
          'label',
          'string',
          () => this.labels.find(item => item.text)?.text ?? ''
        )
      )
    }
    if (this.blockRefs.some(item => item.blockName)) {
      props.push(
        this.tchProp(
          'blockName',
          'string',
          () => this.blockRefs.find(item => item.blockName)?.blockName ?? ''
        )
      )
    }
    return props
  }

  override buildPrimitives(): AcDbEntity[] {
    const out: AcDbEntity[] = []
    for (const loop of this.polylines) {
      if (loop.filled && loop.closed) {
        const hatch = acdbCreateTchSolidHatchEntity(loop)
        if (hatch) out.push(hatch)
      }
      const p = acdbCreateTchPolylineEntity(loop)
      if (p) out.push(p)
    }
    for (const c of this.circles) {
      const ent = acdbCreateTchCircleOrArcEntity(c)
      if (ent) out.push(ent)
    }
    for (const lbl of this.labels) {
      const txt = acdbCreateTchTextEntity(lbl)
      if (txt) out.push(txt)
    }
    for (const br of this.blockRefs) {
      const ref = acdbCreateTchBlockRefEntity(br)
      if (ref) out.push(ref)
    }
    return out
  }
}

/**
 * Semantic Tianzheng chain dimension (`TCH_DIMENSION`, `TCH_DIMENSION2`).
 */
export class AcDbTchDimension extends AcDbTchEntity {
  static override typeName: string = 'TchDimension'

  baseLineStart = new AcGePoint3d()
  baseLineEnd = new AcGePoint3d(1000, 0, 0)
  measurePoints: AcGePoint3d[] = []
  textHeight = 350
  tickSize = 200
  overrides: string[] = []
  styleName?: string

  override buildPrimitives(): AcDbEntity[] {
    if (this.measurePoints.length < 2 || !(this.textHeight > 0)) return []
    const out: AcDbEntity[] = []

    const dx = this.baseLineEnd.x - this.baseLineStart.x
    const dy = this.baseLineEnd.y - this.baseLineStart.y
    const baseLen = Math.hypot(dx, dy)
    if (baseLen <= 1e-4) return []

    const ux = dx / baseLen
    const uy = dy / baseLen
    const nx = -uy
    const ny = ux
    const z = this.baseLineStart.z
    const angle = Math.atan2(uy, ux)
    // Keep dimension text upright in [-pi/2, pi/2]
    const readableAngle =
      angle > Math.PI * 0.5
        ? angle - Math.PI
        : angle <= -Math.PI * 0.5
          ? angle + Math.PI
          : angle
    const rnX = -Math.sin(readableAngle)
    const rnY = Math.cos(readableAngle)

    // Project every measure point onto the dimension baseline
    const projected: Array<{ pt: AcGePoint3d; orig: AcGePoint3d; t: number }> =
      this.measurePoints.map(mp => {
        const t =
          (mp.x - this.baseLineStart.x) * ux +
          (mp.y - this.baseLineStart.y) * uy
        return {
          t,
          orig: mp,
          pt: new AcGePoint3d(
            this.baseLineStart.x + ux * t,
            this.baseLineStart.y + uy * t,
            z
          )
        }
      })
    projected.sort((a, b) => a.t - b.t)

    const firstProj = projected[0]!.pt
    const lastProj = projected[projected.length - 1]!.pt
    const extOver = this.tickSize * 0.8

    // Continuous dimension baseline (with small overhang at ends)
    out.push(
      new AcDbLine(
        new AcGePoint3d(
          firstProj.x - ux * extOver,
          firstProj.y - uy * extOver,
          z
        ),
        new AcGePoint3d(lastProj.x + ux * extOver, lastProj.y + uy * extOver, z)
      )
    )

    const tickHalf = Math.max(50, this.tickSize * 0.7)
    const tx = (ux + nx) * Math.SQRT1_2 * tickHalf
    const ty = (uy + ny) * Math.SQRT1_2 * tickHalf

    for (let i = 0; i < projected.length; i++) {
      const { pt: node, orig } = projected[i]!
      // Extension line from measured point to baseline (+ overshoot)
      const edx = node.x - orig.x
      const edy = node.y - orig.y
      const elen = Math.hypot(edx, edy)
      if (elen > 1e-2) {
        const enx = edx / elen
        const eny = edy / elen
        out.push(
          new AcDbLine(
            orig.clone(),
            new AcGePoint3d(node.x + enx * extOver, node.y + eny * extOver, z)
          )
        )
      } else {
        out.push(
          new AcDbLine(
            new AcGePoint3d(
              node.x - nx * extOver * 2,
              node.y - ny * extOver * 2,
              z
            ),
            new AcGePoint3d(node.x + nx * extOver, node.y + ny * extOver, z)
          )
        )
      }

      // 45° architectural tick slash
      out.push(
        new AcDbLine(
          new AcGePoint3d(node.x - tx, node.y - ty, z),
          new AcGePoint3d(node.x + tx, node.y + ty, z)
        )
      )

      // Span measurement label
      if (i + 1 < projected.length) {
        const nextNode = projected[i + 1]!.pt
        const span = Math.abs(projected[i + 1]!.t - projected[i]!.t)
        if (span > 1e-3) {
          const override = this.overrides[i]
          const labelStr =
            override && override.trim() !== '<>'
              ? override
              : String(Math.round(span))
          const midX =
            (node.x + nextNode.x) * 0.5 + rnX * this.textHeight * 0.55
          const midY =
            (node.y + nextNode.y) * 0.5 + rnY * this.textHeight * 0.55
          const txt = acdbCreateTchTextEntity({
            text: labelStr,
            position: { x: midX, y: midY, z },
            height: this.textHeight,
            rotation: readableAngle,
            horizontalMode: AcDbTextHorizontalMode.CENTER,
            verticalMode: AcDbTextVerticalMode.MIDDLE,
            styleName: this.styleName
          })
          if (txt) out.push(txt)
        }
      }
    }

    return out
  }

  protected override getTianzhengProperties(): AcDbEntityRuntimeProperty[] {
    const props: AcDbEntityRuntimeProperty[] = [
      ...this.tchPointProps(
        ['startX', 'startY', 'startZ'],
        () => this.baseLineStart
      ),
      ...this.tchPointProps(['endX', 'endY', 'endZ'], () => this.baseLineEnd),
      this.tchProp('spanCount', 'int', () =>
        Math.max(0, this.measurePoints.length - 1)
      ),
      this.tchProp('measurement', 'float', () => this.totalMeasurement()),
      this.tchProp('textHeight', 'float', () => this.textHeight),
      this.tchProp('tickSize', 'float', () => this.tickSize)
    ]
    if (this.overrides.some(item => item && item.trim() !== '<>')) {
      props.push(
        this.tchProp('dimensionText', 'string', () =>
          this.overrides.filter(item => item && item.trim() !== '<>').join(', ')
        )
      )
    }
    if (this.styleName) {
      props.push(
        this.tchProp('styleName', 'string', () => this.styleName ?? '')
      )
    }
    return props
  }

  /** Overall length of measure points projected onto the WCS baseline. */
  private totalMeasurement(): number {
    if (this.measurePoints.length < 2) return 0
    const start = this.tchToWcs(this.baseLineStart)
    const end = this.tchToWcs(this.baseLineEnd)
    const dx = end.x - start.x
    const dy = end.y - start.y
    const baseLen = Math.hypot(dx, dy)
    if (baseLen <= 1e-4) return 0
    const ux = dx / baseLen
    const uy = dy / baseLen
    const projected = this.measurePoints
      .map(mp => {
        const pt = this.tchToWcs(mp)
        return (pt.x - start.x) * ux + (pt.y - start.y) * uy
      })
      .sort((a, b) => a - b)
    return Math.abs(projected[projected.length - 1]! - projected[0]!)
  }
}

/**
 * Semantic Tianzheng radial / diametric dimension (`TCH_RADIUSDIM`).
 */
export class AcDbTchRadiusDim extends AcDbTchEntity {
  static override typeName: string = 'TchRadiusDim'

  center = new AcGePoint3d()
  chordPoint = new AcGePoint3d(500, 0, 0)
  leaderPoint?: AcGePoint3d
  isDiameter = false
  text = 'R500'
  textHeight = 350
  styleName?: string

  protected override getTianzhengProperties(): AcDbEntityRuntimeProperty[] {
    const measured = () => {
      const center = this.tchToWcs(this.center)
      const chord = this.tchToWcs(this.chordPoint)
      return Math.hypot(chord.x - center.x, chord.y - center.y)
    }
    const props: AcDbEntityRuntimeProperty[] = [
      ...this.tchPointProps(
        ['centerX', 'centerY', 'centerZ'],
        () => this.center
      ),
      this.tchProp('isDiameter', 'boolean', () => this.isDiameter),
      this.tchProp(this.isDiameter ? 'diameter' : 'radius', 'float', () =>
        this.isDiameter ? measured() * 2 : measured()
      ),
      this.tchProp('text', 'string', () => this.text),
      this.tchProp('textHeight', 'float', () => this.textHeight)
    ]
    if (this.styleName) {
      props.push(
        this.tchProp('styleName', 'string', () => this.styleName ?? '')
      )
    }
    return props
  }

  override buildPrimitives(): AcDbEntity[] {
    const out: AcDbEntity[] = []
    const endPt = this.leaderPoint ?? this.chordPoint
    out.push(new AcDbLine(this.center.clone(), endPt.clone()))

    const dx = this.chordPoint.x - this.center.x
    const dy = this.chordPoint.y - this.center.y
    const r = Math.hypot(dx, dy)
    if (r > 1e-3 && this.textHeight > 0) {
      const ang = Math.atan2(dy, dx)
      const txt = acdbCreateTchTextEntity({
        text: this.text || `${this.isDiameter ? 'Φ' : 'R'}${Math.round(r)}`,
        position: {
          x: (this.center.x + endPt.x) * 0.5,
          y: (this.center.y + endPt.y) * 0.5 + this.textHeight * 0.5,
          z: this.center.z
        },
        height: this.textHeight,
        rotation: Math.abs(ang) > Math.PI * 0.5 ? ang - Math.PI : ang,
        horizontalMode: AcDbTextHorizontalMode.CENTER,
        verticalMode: AcDbTextVerticalMode.MIDDLE,
        styleName: this.styleName
      })
      if (txt) out.push(txt)
    }

    return out
  }
}

/**
 * Semantic Tianzheng elevation mark (`TCH_ELEVATION`).
 */
export class AcDbTchElevation extends AcDbTchEntity {
  static override typeName: string = 'TchElevation'

  origin = new AcGePoint3d()
  rotation = 0
  triangleHeight = 300
  shelfLength = 1500
  flipX = false
  flipY = false
  text = '±0.000'
  textHeight = 350
  styleName?: string

  override buildPrimitives(): AcDbEntity[] {
    if (!(this.triangleHeight > 0) || !(this.textHeight > 0)) return []
    const out: AcDbEntity[] = []
    const z = this.origin.z
    const cos = Math.cos(this.rotation)
    const sin = Math.sin(this.rotation)
    const sx = this.flipX ? -1 : 1
    const sy = this.flipY ? -1 : 1
    const toWcs = (lx: number, ly: number) =>
      new AcGePoint3d(
        this.origin.x + lx * sx * cos - ly * sy * sin,
        this.origin.y + lx * sx * sin + ly * sy * cos,
        z
      )

    const h = this.triangleHeight
    const shelf = Math.max(h * 3, this.shelfLength)

    // Right-isosceles triangle pointer + horizontal shelf
    out.push(
      new AcDbLine(toWcs(0, 0), toWcs(-h, h)),
      new AcDbLine(toWcs(0, 0), toWcs(h, h)),
      new AcDbLine(toWcs(-h, h), toWcs(h + shelf, h))
    )

    const txt = acdbCreateTchTextEntity({
      text: this.text,
      position: toWcs(h + this.textHeight * 0.2, h + this.textHeight * 0.25),
      height: this.textHeight,
      rotation: this.rotation,
      styleName: this.styleName
    })
    if (txt) out.push(txt)

    return out
  }

  protected override getTianzhengProperties(): AcDbEntityRuntimeProperty[] {
    const props: AcDbEntityRuntimeProperty[] = [
      ...this.tchPointProps(
        ['originX', 'originY', 'originZ'],
        () => this.origin
      ),
      this.tchProp('elevationText', 'string', () => this.text),
      this.tchProp('textHeight', 'float', () => this.textHeight),
      this.tchProp('triangleHeight', 'float', () => this.triangleHeight),
      this.tchProp('shelfLength', 'float', () => this.shelfLength),
      this.tchProp('rotation', 'float', () => this.rotation),
      this.tchProp('flipX', 'boolean', () => this.flipX),
      this.tchProp('flipY', 'boolean', () => this.flipY)
    ]
    if (this.styleName) {
      props.push(
        this.tchProp('styleName', 'string', () => this.styleName ?? '')
      )
    }
    return props
  }
}

/**
 * Semantic Tianzheng drawing index / section bubble (`TCH_DRAWINGINDEX`,
 * `TCH_SYMB_SECTION`, `TCH_INDEXPOINTER`).
 */
export class AcDbTchDrawingIndex extends AcDbTchEntity {
  static override typeName: string = 'TchDrawingIndex'

  center = new AcGePoint3d()
  radius = 500
  rotation = 0
  upperText = '1'
  lowerText = '-'
  textHeight = 350
  pointerStart?: AcGePoint3d
  leaderPoints: AcGePoint3d[] = []
  styleName?: string

  protected override getTianzhengProperties(): AcDbEntityRuntimeProperty[] {
    const props: AcDbEntityRuntimeProperty[] = [
      ...this.tchPointProps(
        ['centerX', 'centerY', 'centerZ'],
        () => this.center
      ),
      this.tchProp('radius', 'float', () => this.radius),
      this.tchProp('rotation', 'float', () => this.rotation),
      this.tchProp('upperText', 'string', () => this.upperText),
      this.tchProp('lowerText', 'string', () => this.lowerText),
      this.tchProp('textHeight', 'float', () => this.textHeight)
    ]
    if (this.styleName) {
      props.push(
        this.tchProp('styleName', 'string', () => this.styleName ?? '')
      )
    }
    return props
  }

  override buildPrimitives(): AcDbEntity[] {
    if (!(this.radius > 0)) return []
    const out: AcDbEntity[] = []
    const z = this.center.z
    const r = this.radius
    const cos = Math.cos(this.rotation)
    const sin = Math.sin(this.rotation)

    out.push(
      new AcDbCircle(this.center.clone(), r),
      new AcDbLine(
        new AcGePoint3d(this.center.x - cos * r, this.center.y - sin * r, z),
        new AcGePoint3d(this.center.x + cos * r, this.center.y + sin * r, z)
      )
    )

    if (this.leaderPoints.length >= 2) {
      const poly = acdbCreateTchPolylineEntity(
        {
          vertices: this.leaderPoints.map(p => ({ x: p.x, y: p.y })),
          closed: false
        },
        z
      )
      if (poly) out.push(poly)
    } else if (this.pointerStart) {
      out.push(new AcDbLine(this.pointerStart.clone(), this.center.clone()))
    }

    const h = Math.max(80, this.textHeight)
    const nx = -sin
    const ny = cos
    if (this.upperText) {
      const up = acdbCreateTchTextEntity({
        text: this.upperText,
        position: {
          x: this.center.x + nx * r * 0.45,
          y: this.center.y + ny * r * 0.45,
          z
        },
        height: h,
        rotation: this.rotation,
        horizontalMode: AcDbTextHorizontalMode.CENTER,
        verticalMode: AcDbTextVerticalMode.MIDDLE,
        styleName: this.styleName
      })
      if (up) out.push(up)
    }
    if (this.lowerText) {
      const lo = acdbCreateTchTextEntity({
        text: this.lowerText,
        position: {
          x: this.center.x - nx * r * 0.45,
          y: this.center.y - ny * r * 0.45,
          z
        },
        height: h,
        rotation: this.rotation,
        horizontalMode: AcDbTextHorizontalMode.CENTER,
        verticalMode: AcDbTextVerticalMode.MIDDLE,
        styleName: this.styleName
      })
      if (lo) out.push(lo)
    }

    return out
  }
}

/**
 * Semantic Tianzheng coordinate callout (`TCH_COORD`).
 */
export class AcDbTchCoord extends AcDbTchEntity {
  static override typeName: string = 'TchCoord'

  measuredPoint = new AcGePoint3d()
  leaderPoints: AcGePoint3d[] = []
  xLabel = ''
  yLabel = ''
  zLabel?: string
  textHeight = 300
  rotation = 0
  styleName?: string

  protected override getTianzhengProperties(): AcDbEntityRuntimeProperty[] {
    const props: AcDbEntityRuntimeProperty[] = [
      ...this.tchPointProps(
        ['positionX', 'positionY', 'positionZ'],
        () => this.measuredPoint
      ),
      this.tchProp('xLabel', 'string', () => this.xLabel),
      this.tchProp('yLabel', 'string', () => this.yLabel),
      this.tchProp('textHeight', 'float', () => this.textHeight),
      this.tchProp('rotation', 'float', () => this.rotation)
    ]
    if (this.zLabel) {
      props.push(this.tchProp('zLabel', 'string', () => this.zLabel ?? ''))
    }
    if (this.styleName) {
      props.push(
        this.tchProp('styleName', 'string', () => this.styleName ?? '')
      )
    }
    return props
  }

  override buildPrimitives(): AcDbEntity[] {
    if (!(this.textHeight > 0)) return []
    const out: AcDbEntity[] = []
    const z = this.measuredPoint.z
    const landing =
      this.leaderPoints.length >= 2
        ? this.leaderPoints[this.leaderPoints.length - 1]!
        : new AcGePoint3d(
            this.measuredPoint.x + this.textHeight * 2,
            this.measuredPoint.y + this.textHeight * 2,
            z
          )

    const cos = Math.cos(this.rotation)
    const sin = Math.sin(this.rotation)
    const nx = -sin
    const ny = cos
    const charCount = Math.max(this.xLabel.length, this.yLabel.length, 10)
    const shelfLen = charCount * this.textHeight * 0.65

    const shelfEnd = new AcGePoint3d(
      landing.x + cos * shelfLen,
      landing.y + sin * shelfLen,
      z
    )
    out.push(
      new AcDbLine(this.measuredPoint.clone(), landing.clone()),
      new AcDbLine(landing.clone(), shelfEnd)
    )

    if (this.xLabel) {
      const tx = acdbCreateTchTextEntity({
        text: this.xLabel,
        position: {
          x: landing.x + nx * this.textHeight * 0.25,
          y: landing.y + ny * this.textHeight * 0.25,
          z
        },
        height: this.textHeight,
        rotation: this.rotation,
        styleName: this.styleName
      })
      if (tx) out.push(tx)
    }
    if (this.yLabel) {
      const ty = acdbCreateTchTextEntity({
        text: this.yLabel,
        position: {
          x: landing.x - nx * this.textHeight * 1.15,
          y: landing.y - ny * this.textHeight * 1.15,
          z
        },
        height: this.textHeight,
        rotation: this.rotation,
        styleName: this.styleName
      })
      if (ty) out.push(ty)
    }

    return out
  }
}
