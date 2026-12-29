import { AcGePoint3d, AcGePoint3dLike } from '@mlightcad/geometry-engine'
import { AcGiMTextAttachmentPoint } from '@mlightcad/graphic-interface'

import { AcDbEntity } from '../AcDbEntity.js'
import { AcDbEntityRuntimeProperty } from '../AcDbEntityProperties.js'
import { AcDbLine } from '../AcDbLine.js'
import { AcDbTextHorizontalMode, AcDbTextVerticalMode } from '../AcDbText.js'
import {
  acdbCreateTchMTextEntity,
  acdbCreateTchTextEntity,
  AcDbTchEntity
} from './AcDbTchEntity.js'

/**
 * Semantic Tianzheng single-line text / drawing title (`TCH_TEXT`, `TCH_DRAWINGNAME`, `TCH_PIPETEXT`).
 */
export class AcDbTchText extends AcDbTchEntity {
  static override typeName: string = 'TchText'

  text = ''
  position = new AcGePoint3d()
  alignmentPoint?: AcGePoint3d
  height = 350
  paperHeight?: number
  widthFactor = 0.7
  obliqueAngle = 0
  rotation = 0
  horizontalMode: AcDbTextHorizontalMode = AcDbTextHorizontalMode.LEFT
  verticalMode: AcDbTextVerticalMode = AcDbTextVerticalMode.BASELINE
  styleName?: string
  subText?: string
  subTextHeight?: number
  showDoubleRule = false

  setPosition(pt: AcGePoint3dLike): void {
    this.position.set(pt.x, pt.y, pt.z ?? 0)
    this.invalidatePrimitives()
  }

  override buildPrimitives(): AcDbEntity[] {
    if (!this.text || !(this.height > 0)) return []
    const out: AcDbEntity[] = []

    const mainText = acdbCreateTchTextEntity({
      text: this.text,
      position: this.alignmentPoint ?? this.position,
      height: this.height,
      widthFactor: this.widthFactor,
      rotation: this.rotation,
      horizontalMode: this.horizontalMode,
      verticalMode: this.verticalMode,
      styleName: this.styleName
    })
    if (mainText) {
      mainText.oblique = this.obliqueAngle
      out.push(mainText)
    }

    if (this.showDoubleRule) {
      const cos = Math.cos(this.rotation)
      const sin = Math.sin(this.rotation)
      const nx = -sin
      const ny = cos
      // Estimate character span (CJK chars count as ~1.0 em, ASCII as ~0.6 em)
      let emCount = 0
      for (const ch of this.text) {
        emCount += ch.charCodeAt(0) > 0x7f ? 1.0 : 0.6
      }
      const mainWidth = Math.max(
        this.height * 2,
        emCount * this.height * this.widthFactor
      )
      const subH = this.subTextHeight ?? this.height * 0.65
      const subWidth = this.subText
        ? Math.max(subH * 2, this.subText.length * subH * 0.65)
        : 0
      const ruleLen =
        mainWidth + (subWidth > 0 ? subWidth + this.height * 0.6 : 0)

      const gap1 = -this.height * 0.22
      const gap2 = -this.height * 0.38
      const p0 = this.position

      out.push(
        new AcDbLine(
          new AcGePoint3d(p0.x + nx * gap1, p0.y + ny * gap1, p0.z),
          new AcGePoint3d(
            p0.x + cos * ruleLen + nx * gap1,
            p0.y + sin * ruleLen + ny * gap1,
            p0.z
          )
        ),
        new AcDbLine(
          new AcGePoint3d(p0.x + nx * gap2, p0.y + ny * gap2, p0.z),
          new AcGePoint3d(
            p0.x + cos * ruleLen + nx * gap2,
            p0.y + sin * ruleLen + ny * gap2,
            p0.z
          )
        )
      )

      if (this.subText) {
        const subOffset = mainWidth + this.height * 0.5
        const subEnt = acdbCreateTchTextEntity({
          text: this.subText,
          position: {
            x: p0.x + cos * subOffset,
            y: p0.y + sin * subOffset,
            z: p0.z
          },
          height: subH,
          widthFactor: this.widthFactor,
          rotation: this.rotation,
          styleName: this.styleName
        })
        if (subEnt) out.push(subEnt)
      }
    }

    return out
  }

  protected override getTianzhengProperties(): AcDbEntityRuntimeProperty[] {
    const props: AcDbEntityRuntimeProperty[] = [
      this.tchProp('text', 'string', () => this.text),
      ...this.tchPointProps(
        ['positionX', 'positionY', 'positionZ'],
        () => this.position
      ),
      this.tchProp('height', 'float', () => this.height),
      this.tchProp('widthFactor', 'float', () => this.widthFactor),
      this.tchProp('oblique', 'float', () => this.obliqueAngle),
      this.tchProp('rotation', 'float', () => this.rotation),
      this.tchEnumProp('horizontalMode', () => this.horizontalMode, [
        { label: 'Left', value: AcDbTextHorizontalMode.LEFT },
        { label: 'Center', value: AcDbTextHorizontalMode.CENTER },
        { label: 'Right', value: AcDbTextHorizontalMode.RIGHT },
        { label: 'Aligned', value: AcDbTextHorizontalMode.ALIGNED },
        { label: 'Middle', value: AcDbTextHorizontalMode.MIDDLE },
        { label: 'Fit', value: AcDbTextHorizontalMode.FIT }
      ]),
      this.tchEnumProp('verticalMode', () => this.verticalMode, [
        { label: 'Baseline', value: AcDbTextVerticalMode.BASELINE },
        { label: 'Bottom', value: AcDbTextVerticalMode.BOTTOM },
        { label: 'Middle', value: AcDbTextVerticalMode.MIDDLE },
        { label: 'Top', value: AcDbTextVerticalMode.TOP }
      ]),
      this.tchProp('showDoubleRule', 'boolean', () => this.showDoubleRule)
    ]
    if (this.alignmentPoint) {
      props.push(
        ...this.tchPointProps(
          ['alignmentPointX', 'alignmentPointY', 'alignmentPointZ'],
          () => this.alignmentPoint!
        )
      )
    }
    if (this.paperHeight !== undefined) {
      props.push(
        this.tchProp('paperHeight', 'float', () => this.paperHeight ?? 0)
      )
    }
    if (this.styleName) {
      props.push(
        this.tchProp('styleName', 'string', () => this.styleName ?? '')
      )
    }
    if (this.subText) {
      props.push(this.tchProp('subText', 'string', () => this.subText ?? ''))
      if (this.subTextHeight !== undefined) {
        props.push(
          this.tchProp('subTextHeight', 'float', () => this.subTextHeight ?? 0)
        )
      }
    }
    return props
  }
}

/**
 * Semantic Tianzheng multiline text (`TCH_MTEXT`, `TCH_MTEXTNEW`).
 */
export class AcDbTchMText extends AcDbTchEntity {
  static override typeName: string = 'TchMText'

  contents = ''
  position = new AcGePoint3d()
  height = 350
  paperHeight?: number
  width = 3500
  widthFactor = 0.7
  rotation = 0
  attachmentPoint: AcGiMTextAttachmentPoint = AcGiMTextAttachmentPoint.TopLeft
  lineSpacingFactor = 1
  styleName?: string
  borderType = 0

  override buildPrimitives(): AcDbEntity[] {
    const mt = acdbCreateTchMTextEntity({
      contents: this.contents,
      position: this.position,
      height: this.height,
      width: this.width,
      rotation: this.rotation,
      attachmentPoint: this.attachmentPoint,
      lineSpacingFactor: this.lineSpacingFactor,
      styleName: this.styleName
    })
    return mt ? [mt] : []
  }

  protected override getTianzhengProperties(): AcDbEntityRuntimeProperty[] {
    const props: AcDbEntityRuntimeProperty[] = [
      this.tchProp('contents', 'string', () => this.contents),
      ...this.tchPointProps(
        ['positionX', 'positionY', 'positionZ'],
        () => this.position
      ),
      this.tchProp('height', 'float', () => this.height),
      this.tchProp('width', 'float', () => this.width),
      this.tchProp('widthFactor', 'float', () => this.widthFactor),
      this.tchProp('rotation', 'float', () => this.rotation),
      this.tchProp('lineSpacingFactor', 'float', () => this.lineSpacingFactor),
      this.tchEnumProp(
        'attachmentPoint',
        () => this.attachmentPoint,
        [1, 2, 3, 4, 5, 6, 7, 8, 9].map(value => ({
          label: AcGiMTextAttachmentPoint[value]!,
          value
        }))
      ),
      this.tchProp('borderType', 'int', () => this.borderType)
    ]
    if (this.paperHeight !== undefined) {
      props.push(
        this.tchProp('paperHeight', 'float', () => this.paperHeight ?? 0)
      )
    }
    if (this.styleName) {
      props.push(
        this.tchProp('styleName', 'string', () => this.styleName ?? '')
      )
    }
    return props
  }
}
