import {
  AcGeBox3d,
  AcGeMatrix3d,
  AcGePoint3d,
  AcGeVector3d
} from '@mlightcad/geometry-engine'
import { AcGiMTextAttachmentPoint } from '@mlightcad/graphic-interface'

import { AcDbDxfFiler, acdbHostApplicationServices } from '../src/base'
import { AcDbDatabase } from '../src/database'
import {
  AcDbAttribute,
  AcDbAttributeDefinition,
  AcDbText,
  AcDbTextHorizontalMode,
  AcDbTextVerticalMode
} from '../src/entity'
import { AcDbOsnapMode } from '../src/misc'
import {
  acdbAddAnnotationScaleToObject,
  acdbGetAnnotationScaleContexts
} from '../src/misc/AcDbAnnotationScale'
import { AcDbDictionary } from '../src/object'
import { AcDbTextObjectContextData } from '../src/object/AcDbTextObjectContextData'
import { expectDetachedClone } from '../test-utils/cloneTestUtils'

describe('AcDbText', () => {
  it('creates a detached clone with a new objectId', () => {
    expectDetachedClone(() => new AcDbText())
  })
  it('provides default values and dxf type', () => {
    const text = new AcDbText()

    expect(AcDbText.typeName).toBe('Text')
    expect(text.dxfTypeName).toBe('TEXT')
    expect(text.textString).toBe('')
    expect(text.thickness).toBe(0)
    expect(text.height).toBe(0)
    expect(text.position).toMatchObject({ x: 0, y: 0, z: 0 })
    expect(text.rotation).toBe(0)
    expect(text.oblique).toBe(0)
    expect(text.horizontalMode).toBe(AcDbTextHorizontalMode.LEFT)
    expect(text.verticalMode).toBe(AcDbTextVerticalMode.BASELINE)
    expect(text.styleName).toBe('')
    expect(text.widthFactor).toBe(1)
  })

  it('supports all property getters and setters', () => {
    const text = new AcDbText()
    const sourcePos = new AcGePoint3d(1, 2, 3)
    text.textString = 'Hello'
    text.thickness = 2
    text.height = 3.5
    text.position = sourcePos
    text.rotation = Math.PI / 6
    text.oblique = Math.PI / 12
    text.horizontalMode = AcDbTextHorizontalMode.CENTER
    text.verticalMode = AcDbTextVerticalMode.TOP
    text.styleName = 'Standard'
    text.widthFactor = 0.8

    sourcePos.x = 99

    expect(text.textString).toBe('Hello')
    expect(text.thickness).toBe(2)
    expect(text.height).toBe(3.5)
    expect(text.position).toMatchObject({ x: 1, y: 2, z: 3 })
    expect(text.rotation).toBeCloseTo(Math.PI / 6, 8)
    expect(text.oblique).toBeCloseTo(Math.PI / 12, 8)
    expect(text.horizontalMode).toBe(AcDbTextHorizontalMode.CENTER)
    expect(text.verticalMode).toBe(AcDbTextVerticalMode.TOP)
    expect(text.styleName).toBe('Standard')
    expect(text.widthFactor).toBe(0.8)
  })

  it('returns an AcGeBox3d from geometricExtents', () => {
    const text = new AcDbText()

    expect(text.geometricExtents).toBeInstanceOf(AcGeBox3d)
  })

  it('returns geometricExtents and recomputes when position changes', () => {
    const text = new AcDbText()
    text.textString = 'AB'
    text.height = 2
    text.verticalMode = AcDbTextVerticalMode.BASELINE
    text.position = new AcGePoint3d(10, 20, 0)

    expect(text.geometricExtents.min).toMatchObject({ x: 10, y: 20, z: 0 })
    expect(text.geometricExtents.max.x).toBeCloseTo(14)
    expect(text.geometricExtents.max.y).toBeCloseTo(22)

    text.position = new AcGePoint3d(0, 0, 0)

    expect(text.geometricExtents.min).toMatchObject({ x: 0, y: 0, z: 0 })
    expect(text.geometricExtents.max.x).toBeCloseTo(4)
    expect(text.geometricExtents.max.y).toBeCloseTo(2)
  })

  it('uses baseline-left extents when center alignment lacks alignment point', () => {
    const text = new AcDbText()
    text.textString = 'AB'
    text.height = 2
    text.horizontalMode = AcDbTextHorizontalMode.CENTER
    text.verticalMode = AcDbTextVerticalMode.BASELINE
    text.position = new AcGePoint3d(10, 20, 0)

    expect(text.geometricExtents.min).toMatchObject({ x: 10, y: 20, z: 0 })
    expect(text.geometricExtents.max.x).toBeCloseTo(14)
    expect(text.geometricExtents.max.y).toBeCloseTo(22)
  })

  it('anchors centered text at group 11 even when it equals the insertion point', () => {
    // Spec-compliant writers (ezdxf `Text.set_placement`, AutoCAD) emit
    // group 11 equal to group 10 when the insertion point coincides with
    // the alignment point. Equality must not be read as "group 11 unset":
    // the rendered attachment has to stay MiddleCenter, not degrade to
    // BaselineLeft.
    const text = new AcDbText()
    text.dxfInFields(
      AcDbDxfFiler.fromString(
        '100\nAcDbEntity\n100\nAcDbText\n10\n20\n20\n80\n30\n0\n40\n10\n1\nA1\n' +
          '72\n1\n11\n20\n21\n80\n31\n0\n100\nAcDbText\n73\n2\n'
      )
    )
    expect(text.hasAlignmentPoint).toBe(true)

    const db = new AcDbDatabase()
    db.createDefaultData()
    acdbHostApplicationServices().workingDatabase = db
    text.database = db
    const renderer = { mtext: jest.fn(() => ({})) } as unknown as {
      mtext: jest.Mock
    }
    text.subWorldDraw(renderer as never, true)

    const [mtextData] = renderer.mtext.mock.calls[0]
    expect(mtextData.position).toMatchObject({ x: 20, y: 80, z: 0 })
    expect(mtextData.attachmentPoint).toBe(
      AcGiMTextAttachmentPoint.MiddleCenter
    )
  })

  it.each([0, 7])(
    'anchors justified text at an explicitly stored origin (z=%s)',
    z => {
      const text = new AcDbText()
      text.dxfInFields(
        AcDbDxfFiler.fromString(
          [
            '100',
            'AcDbEntity',
            '100',
            'AcDbText',
            '10',
            '-2',
            '20',
            '-1',
            '30',
            String(z),
            '40',
            '2',
            '1',
            'WM',
            '72',
            '1',
            '11',
            '0',
            '21',
            '0',
            '31',
            String(z),
            '100',
            'AcDbText',
            '73',
            '2',
            ''
          ].join('\n')
        )
      )
      expect(text.hasAlignmentPoint).toBe(true)
      expect(text.alignmentPoint).toMatchObject({ x: 0, y: 0, z })

      const db = new AcDbDatabase()
      db.createDefaultData()
      acdbHostApplicationServices().workingDatabase = db
      text.database = db
      const renderer = { mtext: jest.fn(() => ({})) } as unknown as {
        mtext: jest.Mock
      }
      text.subWorldDraw(renderer as never, true)

      const [mtextData] = renderer.mtext.mock.calls[0]
      expect(mtextData.position).toMatchObject({ x: 0, y: 0, z })
      expect(mtextData.attachmentPoint).toBe(
        AcGiMTextAttachmentPoint.MiddleCenter
      )
      expect(text.subGetGripPoints()[0]).toMatchObject({ x: 0, y: 0, z })
    }
  )

  describe.each([
    ['TEXT', AcDbText, ''],
    ['ATTRIB', AcDbAttribute, 'AcDbAttribute'],
    ['ATTDEF', AcDbAttributeDefinition, 'AcDbAttributeDefinition']
  ] as const)('%s DXF alignment', (type, Entity, subclass) => {
    const read = (vertical: number, z: number) => {
      const entity = new Entity()
      const fields: (string | number)[] = [
        100,
        'AcDbEntity',
        100,
        'AcDbText',
        10,
        20,
        20,
        30,
        30,
        z,
        40,
        2,
        1,
        'WM',
        72,
        0,
        11,
        0,
        21,
        0,
        31,
        z,
        100,
        type === 'TEXT' ? 'AcDbText' : subclass,
        type === 'TEXT' ? 73 : 74,
        vertical
      ]
      entity.dxfInFields(AcDbDxfFiler.fromString(fields.join('\n') + '\n'))
      return entity
    }

    it.each([0, 7])(
      'keeps vertical-only justification at the origin (z=%s)',
      z => {
        const entity = read(3, z)
        expect(entity.hasAlignmentPoint).toBe(true)
        expect(entity.subGetGripPoints()[0]).toMatchObject({ x: 0, y: 0, z })
      }
    )

    it.each([0, 7])(
      'starts from the insertion point when changing default justification (z=%s)',
      z => {
        const entity = read(0, z)
        expect(entity.hasAlignmentPoint).toBe(false)
        expect(entity.subGetGripPoints()[0]).toMatchObject({ x: 20, y: 30, z })
        const prop = entity.properties.groups
          .flatMap(group => group.properties)
          .find(p => p.name === 'horizontalMode')!
        prop.accessor.set?.(AcDbTextHorizontalMode.CENTER)
        expect(entity.subGetGripPoints()[0]).toMatchObject({
          x: 20,
          y: 30,
          z
        })
      }
    )
  })

  describe('annotative text alignment', () => {
    const contextDxf = (horizontal: number, alignment: [number, number]) =>
      [
        100,
        'AcDbObjectContextData',
        70,
        4,
        290,
        1,
        100,
        'AcDbAnnotScaleObjectContextData',
        340,
        '138',
        70,
        horizontal,
        50,
        90,
        10,
        30,
        20,
        40,
        11,
        alignment[0],
        21,
        alignment[1],
        ''
      ].join('\n')

    it('reads and writes annotation contexts in the AutoCAD DXF format', () => {
      const ctx = new AcDbTextObjectContextData()
      ctx.dxfInFields(AcDbDxfFiler.fromString(contextDxf(1, [0, 0])))
      expect(ctx.horizontalMode).toBe(AcDbTextHorizontalMode.CENTER)
      expect(ctx.rotation).toBeCloseTo(Math.PI / 2)
      expect(ctx.position).toMatchObject({ x: 30, y: 40, z: 0 })
      expect(ctx.alignmentPoint).toMatchObject({ x: 0, y: 0, z: 0 })

      const filer = new AcDbDxfFiler()
      ctx.dxfOutFields(filer)
      const output = filer.toString()
      expect(output).not.toContain('100\nAcDbTextObjectContextData\n')
      expect(output).toContain('50\n90\n10\n30\n20\n40\n11\n0\n21\n0\n')
    })

    it.each([
      [0, 0, [50, 60], [30, 40]],
      [0, 3, [0, 0], [0, 0]],
      [1, 0, [0, 0], [0, 0]],
      [2, 2, [50, 60], [50, 60]],
      [4, 0, [0, 0], [0, 0]],
      [3, 0, [50, 60], [30, 40]],
      [5, 0, [50, 60], [30, 40]]
    ] as const)(
      'places annotative text by justification (h=%s, v=%s)',
      (horizontal, vertical, alignment, expected) => {
        const db = new AcDbDatabase()
        db.createDefaultData()
        acdbHostApplicationServices().workingDatabase = db
        const text = new AcDbText()
        text.height = 2
        text.position = new AcGePoint3d(20, 25, 7)
        text.alignmentPoint = new AcGePoint3d(alignment[0], alignment[1], 7)
        text.horizontalMode = horizontal
        text.verticalMode = vertical
        db.tables.blockTable.modelSpace.appendEntity(text)
        expect(acdbAddAnnotationScaleToObject(text, '1:50')).toBe(true)

        const ctx = acdbGetAnnotationScaleContexts(text)[0]
          .contextData as AcDbTextObjectContextData
        const scaleId = ctx.scaleId
        ctx.dxfInFields(
          AcDbDxfFiler.fromString(
            contextDxf(horizontal, [alignment[0], alignment[1]])
          )
        )
        ctx.scaleId = scaleId

        const presentation = text.resolveAnnotativePresentation()
        expect(presentation.position).toMatchObject({
          x: expected[0],
          y: expected[1],
          z: 7
        })
        expect(presentation.rotation).toBeCloseTo(Math.PI / 2)
      }
    )
  })

  it('falls back to baseline-left anchor when group 11 is absent', () => {
    const text = new AcDbText()
    text.dxfInFields(
      AcDbDxfFiler.fromString(
        '100\nAcDbEntity\n100\nAcDbText\n10\n20\n20\n80\n30\n0\n40\n10\n1\nA1\n' +
          '72\n1\n100\nAcDbText\n73\n2\n'
      )
    )
    expect(text.hasAlignmentPoint).toBe(false)
    // alignmentPoint mirrors position so transformBy moves them together
    expect(text.alignmentPoint).toMatchObject({ x: 20, y: 80, z: 0 })

    const db = new AcDbDatabase()
    db.createDefaultData()
    acdbHostApplicationServices().workingDatabase = db
    text.database = db
    const renderer = { mtext: jest.fn(() => ({})) } as unknown as {
      mtext: jest.Mock
    }
    text.subWorldDraw(renderer as never, true)

    const [mtextData] = renderer.mtext.mock.calls[0]
    expect(mtextData.position).toMatchObject({ x: 20, y: 80, z: 0 })
    expect(mtextData.attachmentPoint).toBe(
      AcGiMTextAttachmentPoint.BaselineLeft
    )
  })

  it('treats an API-set alignment point as provided even when equal to position', () => {
    const text = new AcDbText()
    text.position = new AcGePoint3d(10, 20, 0)
    expect(text.hasAlignmentPoint).toBe(false)

    text.alignmentPoint = new AcGePoint3d(10, 20, 0)
    expect(text.hasAlignmentPoint).toBe(true)
  })

  it('returns insertion osnap point only for insertion mode', () => {
    const text = new AcDbText()
    text.position = new AcGePoint3d(3, 4, 5)
    const snapPoints: AcGePoint3d[] = []

    text.subGetOsnapPoints(
      AcDbOsnapMode.EndPoint,
      new AcGePoint3d(),
      new AcGePoint3d(),
      snapPoints
    )
    expect(snapPoints).toHaveLength(0)

    text.subGetOsnapPoints(
      AcDbOsnapMode.Insertion,
      new AcGePoint3d(),
      new AcGePoint3d(),
      snapPoints
    )
    expect(snapPoints).toHaveLength(1)
    expect(snapPoints[0]).toMatchObject({ x: 3, y: 4, z: 5 })
  })

  it('returns insertion point as grip point for default LEFT+BASELINE', () => {
    const text = new AcDbText()
    text.position = new AcGePoint3d(3, 4, 5)
    const grips = text.subGetGripPoints()
    expect(grips).toHaveLength(1)
    expect(grips[0]).toMatchObject({
      x: text.position.x,
      y: text.position.y,
      z: text.position.z
    })
  })

  it('returns alignment point as grip/osnap for MiddleCenter TEXT', () => {
    const text = new AcDbText()
    text.horizontalMode = AcDbTextHorizontalMode.MIDDLE
    text.verticalMode = AcDbTextVerticalMode.BASELINE
    text.position = new AcGePoint3d(100, 200, 0)
    text.alignmentPoint = new AcGePoint3d(150, 220, 0)

    const grips = text.subGetGripPoints()
    expect(grips).toHaveLength(1)
    expect(grips[0]).toMatchObject({ x: 150, y: 220, z: 0 })

    const snapPoints: AcGePoint3d[] = []
    text.subGetOsnapPoints(
      AcDbOsnapMode.Insertion,
      new AcGePoint3d(),
      new AcGePoint3d(),
      snapPoints
    )
    expect(snapPoints[0]).toMatchObject({ x: 150, y: 220, z: 0 })
  })

  it('applies isBackward as a negative widthFactor for drawing', () => {
    const text = new AcDbText()
    text.position = new AcGePoint3d(10, 20, 0)
    text.height = 2.5
    text.widthFactor = 0.8
    text.rotation = Math.PI
    text.textString = 'Mirror'
    text.isBackward = true

    const db = new AcDbDatabase()
    db.createDefaultData()
    acdbHostApplicationServices().workingDatabase = db
    text.database = db
    const renderer = { mtext: jest.fn(() => ({})) } as unknown as {
      mtext: jest.Mock
    }
    text.subWorldDraw(renderer as never, true)
    const [mtextData] = renderer.mtext.mock.calls[0]
    expect(mtextData.rotation).toBeCloseTo(Math.PI, 8)
    expect(mtextData.widthFactor).toBeCloseTo(-0.8, 8)
  })

  describe('hasFields', () => {
    function textInDatabase() {
      const db = new AcDbDatabase()
      db.createDefaultData()
      acdbHostApplicationServices().workingDatabase = db
      const text = new AcDbText()
      text.textString = 'makeall.dwg'
      text.height = 2
      db.tables.blockTable.modelSpace.appendEntity(text)
      return { db, text }
    }

    function drawnData(text: AcDbText) {
      const renderer = { mtext: jest.fn(() => ({})) }
      text.subWorldDraw(renderer as never, true)
      return (renderer.mtext.mock.calls[0] as unknown[])[0] as {
        hasFields?: boolean
      }
    }

    it('is false without an extension dictionary', () => {
      const { text } = textInDatabase()
      expect(text.hasFields).toBe(false)
      expect(drawnData(text)).not.toHaveProperty('hasFields')
    })

    it('detects an ACAD_FIELD entry in a loaded extension dictionary', () => {
      const { db, text } = textInDatabase()
      const dictId = text.createExtensionDictionary()!
      const extDict = db.getObjectById(dictId) as AcDbDictionary
      expect(text.hasFields).toBe(false)
      extDict.setAt('ACAD_FIELD', new AcDbDictionary(db))
      expect(text.hasFields).toBe(true)
      expect(drawnData(text).hasFields).toBe(true)
    })
  })

  describe('BaselineMid attachment (DXF group 72 = 4)', () => {
    function drawnData(text: AcDbText) {
      const db = new AcDbDatabase()
      db.createDefaultData()
      acdbHostApplicationServices().workingDatabase = db
      text.database = db
      const renderer = { mtext: jest.fn(() => ({})) }
      text.subWorldDraw(renderer as never, true)
      return (renderer.mtext.mock.calls[0] as unknown[])[0] as {
        attachmentPoint?: AcGiMTextAttachmentPoint
        textJustification?: boolean
        position?: { x: number; y: number; z: number }
      }
    }

    it('maps explicit Middle mode with a valid second alignment point to kBaseMid', () => {
      const text = new AcDbText()
      text.textString = 'A'
      text.height = 2
      text.horizontalMode = AcDbTextHorizontalMode.MIDDLE
      text.alignmentPoint = new AcGePoint3d(0, 0, 0)

      expect(drawnData(text).attachmentPoint).toBe(
        AcGiMTextAttachmentPoint.BaselineMid
      )
      expect(drawnData(text).textJustification).toBe(true)
    })

    it('maps single-line ATTRIB with Middle mode too', () => {
      const attrib = new AcDbAttribute()
      attrib.textString = 'A'
      attrib.height = 2
      attrib.horizontalMode = AcDbTextHorizontalMode.MIDDLE
      attrib.alignmentPoint = new AcGePoint3d(0, 0, 0)

      expect(drawnData(attrib).attachmentPoint).toBe(
        AcGiMTextAttachmentPoint.BaselineMid
      )
      expect(drawnData(attrib).textJustification).toBe(true)
    })

    it('maps single-line ATTDEF with Middle mode too', () => {
      const db = new AcDbDatabase()
      db.createDefaultData()
      acdbHostApplicationServices().workingDatabase = db
      const attdef = new AcDbAttributeDefinition()
      attdef.tag = 'TAG'
      attdef.textString = 'A'
      attdef.height = 2
      attdef.horizontalMode = AcDbTextHorizontalMode.MIDDLE
      attdef.alignmentPoint = new AcGePoint3d(0, 0, 0)
      db.tables.blockTable.modelSpace.appendEntity(attdef)

      const renderer = { mtext: jest.fn(() => ({})) }
      attdef.subWorldDraw(renderer as never, true)
      const data = (renderer.mtext.mock.calls[0] as unknown[])[0] as {
        attachmentPoint?: AcGiMTextAttachmentPoint
        textJustification?: boolean
      }

      expect(data.attachmentPoint).toBe(AcGiMTextAttachmentPoint.BaselineMid)
      expect(data.textJustification).toBe(true)
    })

    it('maps DXF group 72 = 4 to BaselineMid', () => {
      const text = new AcDbText()
      text.dxfInFields(
        AcDbDxfFiler.fromString(
          '100\nAcDbEntity\n100\nAcDbText\n10\n5\n20\n6\n30\n0\n40\n2\n1\nA\n' +
            '72\n4\n11\n0\n21\n0\n31\n0\n100\nAcDbText\n73\n0\n'
        )
      )

      expect(text.horizontalMode).toBe(AcDbTextHorizontalMode.MIDDLE)
      expect(text.hasAlignmentPoint).toBe(true)
      expect(drawnData(text).attachmentPoint).toBe(
        AcGiMTextAttachmentPoint.BaselineMid
      )
      expect(drawnData(text).position).toMatchObject({ x: 0, y: 0, z: 0 })
    })

    it('centres Middle TEXT extents on the alignment point', () => {
      const text = new AcDbText()
      text.textString = 'AB'
      text.height = 2
      text.horizontalMode = AcDbTextHorizontalMode.MIDDLE
      text.alignmentPoint = new AcGePoint3d(10, 20, 0)

      expect(text.geometricExtents.min.x).toBeCloseTo(8)
      expect(text.geometricExtents.max.x).toBeCloseTo(12)
      expect(text.geometricExtents.min.y).toBeCloseTo(19)
      expect(text.geometricExtents.max.y).toBeCloseTo(21)
    })

    it.each([
      [AcDbTextHorizontalMode.CENTER, AcDbTextVerticalMode.MIDDLE],
      [AcDbTextHorizontalMode.ALIGNED, AcDbTextVerticalMode.BASELINE],
      [AcDbTextHorizontalMode.FIT, AcDbTextVerticalMode.BASELINE]
    ])(
      'leaves normal Center/Aligned/Fit unchanged (%i)',
      (horizontal, vertical) => {
        const text = new AcDbText()
        text.textString = 'A'
        text.height = 2
        text.horizontalMode = horizontal
        text.verticalMode = vertical
        text.alignmentPoint = new AcGePoint3d(0, 0, 0)

        expect(drawnData(text).attachmentPoint).not.toBe(
          AcGiMTextAttachmentPoint.BaselineMid
        )
      }
    )

    it('keeps Center + Middle on the Ordinary MiddleCenter attachment', () => {
      const text = new AcDbText()
      text.textString = 'A'
      text.height = 2
      text.horizontalMode = AcDbTextHorizontalMode.CENTER
      text.verticalMode = AcDbTextVerticalMode.MIDDLE
      text.alignmentPoint = new AcGePoint3d(0, 0, 0)

      expect(drawnData(text).attachmentPoint).toBe(
        AcGiMTextAttachmentPoint.MiddleCenter
      )
      expect(drawnData(text).textJustification).toBe(true)
    })

    it('leaves the missing-alignment-point fallback unchanged', () => {
      const text = new AcDbText()
      text.textString = 'A'
      text.height = 2
      text.horizontalMode = AcDbTextHorizontalMode.MIDDLE

      expect(drawnData(text).attachmentPoint).toBe(
        AcGiMTextAttachmentPoint.BaselineLeft
      )
    })
  })

  it('applies isUpsideDown as π rotation plus widthFactor flip', () => {
    const text = new AcDbText()
    text.position = new AcGePoint3d(0, 0, 0)
    text.height = 2
    text.widthFactor = 1
    text.rotation = 0
    text.textString = 'Up'
    text.isUpsideDown = true

    const db = new AcDbDatabase()
    db.createDefaultData()
    acdbHostApplicationServices().workingDatabase = db
    text.database = db
    const renderer = { mtext: jest.fn(() => ({})) } as unknown as {
      mtext: jest.Mock
    }
    text.subWorldDraw(renderer as never, true)
    const [mtextData] = renderer.mtext.mock.calls[0]
    expect(mtextData.rotation).toBeCloseTo(Math.PI, 8)
    expect(mtextData.widthFactor).toBeCloseTo(-1, 8)
  })

  it('places TEXT with extrusion (0,0,-1) at mirrored WCS X', () => {
    const text = new AcDbText()
    text.dxfInFields(
      AcDbDxfFiler.fromString(
        '100\nAcDbEntity\n100\nAcDbText\n10\n1000\n20\n500\n30\n0\n40\n2.5\n1\nHi\n' +
          '50\n0\n41\n1\n210\n0\n220\n0\n230\n-1\n100\nAcDbText\n73\n0\n'
      )
    )
    expect(text.normal.z).toBeCloseTo(-1, 8)
    expect(text.position).toMatchObject({ x: 1000, y: 500, z: 0 })

    const extents = text.geometricExtents
    expect(extents.min.x).toBeCloseTo(-1000, 5)

    const db = new AcDbDatabase()
    db.createDefaultData()
    acdbHostApplicationServices().workingDatabase = db
    text.database = db
    const renderer = { mtext: jest.fn(() => ({})) } as unknown as {
      mtext: jest.Mock
    }
    text.subWorldDraw(renderer as never, true)
    const [mtextData] = renderer.mtext.mock.calls[0]
    expect(mtextData.position).toMatchObject({ x: -1000, y: 500, z: 0 })
    expect(mtextData.rotation).toBeCloseTo(0, 8)
    expect(mtextData.widthFactor).toBeCloseTo(-1, 8)
  })

  it('transforms text with normal scale and rotation updates', () => {
    const text = new AcDbText()
    text.position = new AcGePoint3d(1, 0, 0)
    text.rotation = 0
    text.height = 2
    text.widthFactor = 1
    text.thickness = 4

    const result = text.transformBy(
      new AcGeMatrix3d()
        .makeRotationZ(Math.PI / 2)
        .multiply(new AcGeMatrix3d().makeScale(2, 3, 5))
    )

    expect(result).toBe(text)
    expect(text.position.x).toBeCloseTo(0, 8)
    expect(text.position.y).toBeCloseTo(2, 8)
    expect(text.position.z).toBeCloseTo(0, 8)
    expect(text.rotation).toBeCloseTo(Math.PI / 2, 8)
    expect(text.height).toBeCloseTo(6, 8)
    expect(text.widthFactor).toBeCloseTo(2 / 3, 8)
    expect(text.thickness).toBeCloseTo(20, 8)
  })

  it('moves alignment point together with position via transformBy', () => {
    const text = new AcDbText()
    text.horizontalMode = AcDbTextHorizontalMode.CENTER
    text.verticalMode = AcDbTextVerticalMode.TOP
    text.position = new AcGePoint3d(417.4074308462113, 141.1597540414588, 0)
    text.alignmentPoint = new AcGePoint3d(
      437.6794664300651,
      156.1597540414587,
      0
    )
    const alignmentBefore = text.alignmentPoint.clone()

    text.transformBy(new AcGeMatrix3d().makeTranslation(10, 20, 0))

    expect(text.position.x).toBeCloseTo(427.4074308462113, 6)
    expect(text.position.y).toBeCloseTo(161.1597540414588, 6)
    expect(text.alignmentPoint.x).toBeCloseTo(alignmentBefore.x + 10, 6)
    expect(text.alignmentPoint.y).toBeCloseTo(alignmentBefore.y + 20, 6)
  })

  it('moves alignment point together with position via subMoveGripPointsAt', () => {
    const text = new AcDbText()
    text.horizontalMode = AcDbTextHorizontalMode.CENTER
    text.verticalMode = AcDbTextVerticalMode.TOP
    text.position = new AcGePoint3d(417.4074308462113, 141.1597540414588, 0)
    text.alignmentPoint = new AcGePoint3d(
      437.6794664300651,
      156.1597540414587,
      0
    )
    const alignmentBefore = text.alignmentPoint.clone()

    text.subMoveGripPointsAt([0], new AcGeVector3d(5, -3, 0))

    expect(text.position.x).toBeCloseTo(422.4074308462113, 6)
    expect(text.position.y).toBeCloseTo(138.1597540414588, 6)
    expect(text.alignmentPoint.x).toBeCloseTo(alignmentBefore.x + 5, 6)
    expect(text.alignmentPoint.y).toBeCloseTo(alignmentBefore.y - 3, 6)
  })

  it('keeps rotation and thickness when corresponding transformed axes collapse', () => {
    const text = new AcDbText()
    text.position = new AcGePoint3d(1, 2, 3)
    text.rotation = 0
    text.height = 5
    text.widthFactor = 0.5
    text.thickness = 7

    text.transformBy(new AcGeMatrix3d().makeScale(0, 2, 0))

    expect(text.rotation).toBeCloseTo(0, 8)
    expect(text.height).toBeCloseTo(10, 8)
    expect(text.widthFactor).toBeCloseTo(0.5, 8)
    expect(text.thickness).toBeCloseTo(7, 8)
  })

  it('exposes mutable runtime properties', () => {
    const text = new AcDbText()
    const props = text.properties

    expect(props.type).toBe(text.type)
    const textGroup = props.groups.find(group => group.groupName === 'text')
    const geometryGroup = props.groups.find(
      group => group.groupName === 'geometry'
    )
    expect(textGroup).toBeDefined()
    expect(geometryGroup).toBeDefined()

    const byName = Object.fromEntries(
      [
        ...(textGroup?.properties ?? []),
        ...(geometryGroup?.properties ?? [])
      ].map(p => [p.name, p])
    )

    byName.contents.accessor.set?.('A')
    byName.styleName.accessor.set?.('Standard')
    byName.textHeight.accessor.set?.(9)
    byName.rotation.accessor.set?.(1.25)
    byName.widthFactor.accessor.set?.(0.7)
    byName.oblique.accessor.set?.(0.2)
    byName.positionX.accessor.set?.(10)
    byName.positionY.accessor.set?.(20)
    byName.positionZ.accessor.set?.(30)

    expect(byName.contents.accessor.get()).toBe('A')
    expect(byName.styleName.accessor.get()).toBe('Standard')
    expect(byName.textHeight.accessor.get()).toBe(9)
    expect(byName.rotation.accessor.get()).toBe(1.25)
    expect(byName.widthFactor.accessor.get()).toBe(0.7)
    expect(byName.oblique.accessor.get()).toBe(0.2)
    expect(byName.positionX.accessor.get()).toBe(10)
    expect(byName.positionY.accessor.get()).toBe(20)
    expect(byName.positionZ.accessor.get()).toBe(30)
    expect(text.position).toMatchObject({ x: 10, y: 20, z: 30 })
  })

  it('renders by forwarding MText data and resolved text style', () => {
    const db = new AcDbDatabase()
    db.createDefaultData()
    acdbHostApplicationServices().workingDatabase = db
    const text = new AcDbText()
    text.database = db
    text.textString = 'render'
    text.height = 2.2
    text.widthFactor = 0.6
    text.position = new AcGePoint3d(7, 8, 9)
    text.rotation = 1.2
    text.styleName = 'NotExists'

    const giEntity = { objectId: 'R' }
    const renderer = {
      mtext: jest.fn(() => giEntity)
    } as unknown as {
      mtext: jest.Mock
    }

    const result = text.subWorldDraw(renderer as never, true)

    expect(result).toBe(giEntity)
    expect(renderer.mtext).toHaveBeenCalledTimes(1)
    const [mtextData, textStyle, delay] = renderer.mtext.mock.calls[0]
    expect(mtextData).toMatchObject({
      text: 'render',
      height: 2.2,
      width: Infinity,
      widthFactor: 0.6,
      position: text.position,
      rotation: 1.2,
      textJustification: true
    })
    expect(textStyle).toBeDefined()
    expect(delay).toBe(true)
  })

  it('draws TEXT with the entity oblique angle in degrees', () => {
    const db = new AcDbDatabase()
    db.createDefaultData()
    acdbHostApplicationServices().workingDatabase = db
    const text = new AcDbText()
    text.database = db
    text.textString = 'slant'
    text.height = 2
    text.oblique = Math.PI / 6

    const renderer = {
      mtext: jest.fn(() => ({}))
    } as unknown as {
      mtext: jest.Mock
    }
    text.subWorldDraw(renderer as never, true)

    const [, textStyle] = renderer.mtext.mock.calls[0]
    expect(textStyle.obliqueAngle).toBeCloseTo(30)
  })

  it('creates a default text style when subWorldDraw runs against an empty table', () => {
    const text = new AcDbText()
    text.database = new AcDbDatabase()
    text.textString = 'fallback'
    const renderer = {
      mtext: jest.fn(() => ({}))
    } as unknown as {
      mtext: jest.Mock
    }

    expect(() => text.subWorldDraw(renderer as never)).not.toThrow()
    expect(renderer.mtext).toHaveBeenCalled()
    expect(text.database.tables.textStyleTable.getAt('Standard')).toBeDefined()
  })

  it('writes expected DXF fields for text entity', () => {
    const db = new AcDbDatabase()
    db.createDefaultData()
    acdbHostApplicationServices().workingDatabase = db

    const text = new AcDbText()
    text.database = db
    text.position = new AcGePoint3d(1, 2, 3)
    // Group 11 (alignmentPoint) is now an independent property — set it to
    // a distinct point so the assertion below proves group 11 is sourced
    // from `alignmentPoint`, not echoed from `position`.
    text.alignmentPoint = new AcGePoint3d(7, 8, 9)
    text.thickness = 4
    text.height = 5
    text.textString = 'DXF_TEXT'
    text.rotation = Math.PI / 2
    text.widthFactor = 0.75
    text.oblique = Math.PI / 6
    text.styleName = 'Standard'
    text.horizontalMode = AcDbTextHorizontalMode.RIGHT
    text.verticalMode = AcDbTextVerticalMode.TOP
    db.tables.blockTable.modelSpace.appendEntity(text)

    const filer = new AcDbDxfFiler({ precision: 6 })
    const result = text.dxfOutFields(filer)
    const dxf = filer.toString()

    expect(result).toBe(text)
    expect(dxf).toContain('100\nAcDbText\n')
    expect(dxf).toContain('10\n1\n20\n2\n30\n3\n')
    expect(dxf).toContain('39\n4\n')
    expect(dxf).toContain('40\n5\n')
    expect(dxf).toContain('1\nDXF_TEXT\n')
    expect(dxf).toContain('50\n90\n')
    expect(dxf).toContain('41\n0.75\n')
    expect(dxf).toContain('51\n30\n')
    expect(dxf).toContain('7\nStandard\n')
    expect(dxf).toContain('72\n2\n')
    expect(dxf).toContain('11\n7\n21\n8\n31\n9\n')
    // Second AcDbText subclass marker precedes vertical justification (73).
    expect(dxf).toMatch(
      /100\nAcDbText\n39\n4[\s\S]*11\n7\n21\n8\n31\n9[\s\S]*100\nAcDbText\n73\n3\n/
    )
  })
})
