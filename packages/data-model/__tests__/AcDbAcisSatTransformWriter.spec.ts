import { AcGeMatrix3d, AcGePoint3d } from '@mlightcad/geometry-engine'

import {
  acdbAcisApplyRigidTransformToSat,
  acdbAcisSatModelSpaceTransform,
  acdbAcisWireframeSegmentsFromSatText,
  acdbDecryptAcisData
} from '../src/acis'
import { AcDbDxfFiler } from '../src/base/AcDbDxfFiler.js'
import { acdbHostApplicationServices } from '../src/base/AcDbHostApplicationServices.js'
import { AcDbDatabase } from '../src/database/AcDbDatabase.js'
import { AcDbNativeDxfConverter } from '../src/dxf/AcDbNativeDxfConverter.js'
import { AcDb3dSolid } from '../src/entity/AcDb3dSolid.js'
import { AcDbRegion } from '../src/entity/AcDbRegion.js'

/**
 * Reduced SAT in the layout AutoCAD writes (`400 N 1 0` header, unnumbered
 * records, ASM generator line; compare the `Cone.dwg` and `example_2000.dwg`
 * solids in libredwg-web's test data). The body has no `transform`; only the
 * records the wireframe reader looks at are kept.
 */
const SAT_AUTOCAD = [
  '400 27 1 0',
  '16 Autodesk AutoCAD 20 ASM 223.0.1.1930 OSX 24 Mon Dec  7 20:14:21 2020',
  '25.39999999999999858 9.999999999999999547e-07 1.000000000000000036e-10',
  'body $-1 $1 $-1 $-1 #',
  'lump $-1 $-1 $-1 $0 #',
  'straight-curve $-1 -0.5 -0.5 -0.5 0 1 0 I I #',
  'straight-curve $-1 0.5 -0.5 -0.5 0 0 1 I I #',
  'straight-curve $-1 -0.5 0.5 0.5 1 0 0 I I #',
  'ellipse-curve $-1 0 0 -2 0 0 -1 3 0 0 1 I I #',
  'point $-1 -0.5 -0.5 -0.5 #',
  'point $-1 0.5 0.5 0.5 #',
  'End-of-ACIS-data'
].join('\n')

/** {@link SAT_AUTOCAD} with a transform that only translates by (10, 10, 7.5). */
const SAT_AUTOCAD_MOVED = SAT_AUTOCAD.replace(
  'body $-1 $1 $-1 $-1 #',
  'body $-1 $1 $-1 $2 #'
).replace(
  'lump $-1 $-1 $-1 $0 #',
  'lump $-1 $-1 $-1 $0 #\ntransform $-1 1 0 0 0 1 0 0 0 1 10 10 7.5 1 no_rotate no_reflect no_shear #'
)

/**
 * Version 400 SAT with explicit record numbers, in the layout of the ACIS SAT
 * save-file spec cylinder: a body with a rotating, translating `transform`.
 */
const SAT_NUMBERED = [
  '400 0 1 0',
  '11 Scheme AIDE 11 ACIS 4.0 NT 24 Mon Apr 12 13:59:03 1998',
  '25.4 1e-06 1e-10',
  '-0 body $1 $2 $-1 $3 #',
  '-1 display_attribute-st-attrib $-1 $4 $-1 $0 1 #',
  '-2 lump $-1 $-1 $-1 $0 #',
  '-3 transform $-1 1 0 0 0 0 -1 0 1 0 0 10 0 1 rotate no_reflect no_shear #',
  '-4 ellipse-curve $-1 0 0 -10 0 0 -1 10 0 0 1 I I #',
  '-5 ellipse-curve $-1 0 0 10 0 0 1 10 0 0 1 I I #',
  '-6 straight-curve $-1 10 0 -10 0 0 20 I I #',
  'End-of-ACIS-data'
].join('\n')

/** {@link SAT_NUMBERED} without the transform, for the insertion path. */
const SAT_NUMBERED_BARE = SAT_NUMBERED.replace('$-1 $3 #', '$-1 $-1 #').replace(
  /-3 transform [^#]*#/,
  '-3 point $-1 0 0 0 #'
)

const rotatedAndMoved = () =>
  new AcGeMatrix3d()
    .makeTranslation(1, 2, 3)
    .multiply(new AcGeMatrix3d().makeRotationZ(Math.PI / 2))

const expectClose = (
  actual: ArrayLike<number>,
  expected: ArrayLike<number>,
  digits = 5
) => {
  expect(actual.length).toBe(expected.length)
  for (let i = 0; i < expected.length; i++) {
    expect(actual[i]).toBeCloseTo(expected[i]!, digits)
  }
}

/** Maps flat XYZ triples through `matrix`, independently of the writer. */
const mapPoints = (flat: Float32Array, matrix: AcGeMatrix3d): number[] => {
  const out: number[] = []
  for (let i = 0; i + 2 < flat.length; i += 3) {
    const p = new AcGePoint3d(flat[i]!, flat[i + 1]!, flat[i + 2]!)
    p.applyMatrix4(matrix)
    out.push(p.x, p.y, p.z)
  }
  return out
}

describe('acdbAcisApplyRigidTransformToSat', () => {
  it('adds a transform to an unnumbered body that has none', () => {
    const out = acdbAcisApplyRigidTransformToSat(SAT_AUTOCAD, rotatedAndMoved())

    // Appended before the end marker, so every existing pointer is unchanged.
    expect(out).toContain('body $-1 $1 $-1 $8 #')
    expect(out).toMatch(/^400 28 1 0\n/)
    expect(out).toMatch(
      /point \$-1 0\.5 0\.5 0\.5 #\s*transform \$-1 0 1 0 -1 0 0 0 0 1 1 2 3 1 rotate no_reflect no_shear #\s*End-of-ACIS-data$/
    )
    expect(out.replace(/\ntransform [^#]*#/, '')).toBe(
      SAT_AUTOCAD.replace('400 27 1 0', '400 28 1 0').replace(
        'body $-1 $1 $-1 $-1 #',
        'body $-1 $1 $-1 $8 #'
      )
    )
    // Rotation about Z by 90 degrees: X -> Y, Y -> -X, Z -> Z.
    expect(acdbAcisSatModelSpaceTransform(out)).toEqual({
      xAxis: [0, 1, 0],
      yAxis: [-1, 0, 0],
      zAxis: [0, 0, 1],
      translation: [1, 2, 3],
      scale: 1
    })
  })

  it('adds a numbered record to a numbered body that has none', () => {
    const out = acdbAcisApplyRigidTransformToSat(
      SAT_NUMBERED_BARE,
      new AcGeMatrix3d().makeTranslation(1, 2, 3)
    )

    // Spec samples use a zero record count ("use the end marker"); leave it.
    expect(out).toMatch(/^400 0 1 0\n/)
    expect(out).toContain('-0 body $1 $2 $-1 $7 #')
    expect(out).toMatch(
      /-6 straight-curve [^#]*#\s*-7 transform \$-1 1 0 0 0 1 0 0 0 1 1 2 3 1 no_rotate no_reflect no_shear #\s*End-of-ACIS-data$/
    )
  })

  it('composes into an existing transform of a numbered body', () => {
    const out = acdbAcisApplyRigidTransformToSat(
      SAT_NUMBERED,
      rotatedAndMoved()
    )
    const transform = out
      .split('\n')
      .find(line => line.startsWith('-3 transform'))!
      .split(' ')

    expect(out.split('\n')).toHaveLength(SAT_NUMBERED.split('\n').length)
    expect(out).toContain('-0 body $1 $2 $-1 $3 #')
    // R_z(90) maps the axes (1 0 0)(0 0 -1)(0 1 0) to (0 1 0)(0 0 -1)(-1 0 0)
    // and the origin (0 10 0) to (-10 0 0), then the move adds (1 2 3).
    expectClose(
      transform.slice(3, 16).map(Number),
      [0, 1, 0, 0, 0, -1, -1, 0, 0, -9, 2, 3, 1],
      9
    )
    expect(transform.slice(16, 19)).toEqual([
      'rotate',
      'no_reflect',
      'no_shear'
    ])
  })

  it('composes into the transform AutoCAD wrote for a moved cone', () => {
    const out = acdbAcisApplyRigidTransformToSat(
      SAT_AUTOCAD_MOVED,
      new AcGeMatrix3d().makeTranslation(1, 2, 3)
    )

    expect(out).toContain(
      'transform $-1 1 0 0 0 1 0 0 0 1 11 12 10.5 1 no_rotate no_reflect no_shear #'
    )
    expect(out.match(/transform/g)).toHaveLength(1)
  })

  it.each([
    ['an unnumbered body without a transform', SAT_AUTOCAD],
    ['an unnumbered body with a transform', SAT_AUTOCAD_MOVED],
    ['a numbered body with a transform', SAT_NUMBERED],
    ['a numbered body without a transform', SAT_NUMBERED_BARE]
  ])('moves the wireframe exactly like transformBy for %s', (_name, source) => {
    const matrix = rotatedAndMoved()
    const before = acdbAcisWireframeSegmentsFromSatText(source)
    expect(before.length).toBeGreaterThan(0)

    const after = acdbAcisWireframeSegmentsFromSatText(
      acdbAcisApplyRigidTransformToSat(source, matrix)
    )

    expectClose(after, mapPoints(before, matrix), 4)
  })

  it('appends the transform to DWG-sourced text that has no end marker', () => {
    // AutoCAD DWG SAT often omits End-of-ACIS-data and relies on a non-zero
    // saved-record count; the new transform must be covered by that count.
    const dwgText = SAT_AUTOCAD.replace('400 27 1 0', '400 8 1 0').replace(
      'End-of-ACIS-data',
      ''
    )
    const out = acdbAcisApplyRigidTransformToSat(
      dwgText,
      new AcGeMatrix3d().makeTranslation(1, 2, 3)
    )

    expect(out).toMatch(/^400 9 1 0\n/)
    expect(out).toContain('body $-1 $1 $-1 $8 #')
    expect(out).toMatch(
      /point \$-1 0\.5 0\.5 0\.5 #\s*transform \$-1 1 0 0 0 1 0 0 0 1 1 2 3 1 no_rotate no_reflect no_shear #\s*$/
    )
    expectClose(
      acdbAcisWireframeSegmentsFromSatText(out),
      mapPoints(
        acdbAcisWireframeSegmentsFromSatText(dwgText),
        new AcGeMatrix3d().makeTranslation(1, 2, 3)
      ),
      4
    )
  })

  it('keeps composing when the transform is applied in several steps', () => {
    const step1 = new AcGeMatrix3d().makeRotationX(0.4)
    const step2 = new AcGeMatrix3d().makeTranslation(-3, 0.5, 8)
    const step3 = new AcGeMatrix3d().makeRotationY(-1.1)
    const once = step3.clone().multiply(step2).multiply(step1)

    let chained = SAT_AUTOCAD
    for (const step of [step1, step2, step3]) {
      chained = acdbAcisApplyRigidTransformToSat(chained, step)
    }

    expectClose(
      acdbAcisWireframeSegmentsFromSatText(chained),
      acdbAcisWireframeSegmentsFromSatText(
        acdbAcisApplyRigidTransformToSat(SAT_AUTOCAD, once)
      ),
      4
    )
  })

  it('gives each body without a transform its own transform record', () => {
    const twoBodies = [
      '400 2 1 0',
      '16 Autodesk AutoCAD 17 ASM 12.0.1.820 NT 24 Mon Nov 07 00:07:59 2011',
      '25.4 9.9999999999999995e-007 1e-010',
      'body $-1 $-1 $-1 $-1 #',
      'body $-1 $-1 $-1 $-1 #',
      'End-of-ACIS-data'
    ].join('\r\n')

    const out = acdbAcisApplyRigidTransformToSat(
      twoBodies,
      new AcGeMatrix3d().makeTranslation(1, 0, 0)
    )

    expect(out).toMatch(/^400 4 1 0\r\n/)
    expect(out).toContain('body $-1 $-1 $-1 $2 #')
    expect(out).toContain('body $-1 $-1 $-1 $3 #')
    expect(
      out.match(/transform \$-1 1 0 0 0 1 0 0 0 1 1 0 0 1 /g)
    ).toHaveLength(2)
    expect(out).not.toMatch(/[^\r]\n/)
  })

  it('returns the text unchanged for an identity motion', () => {
    const there = new AcGeMatrix3d().makeTranslation(1, 2, 3)
    const back = new AcGeMatrix3d().makeTranslation(-1, -2, -3)
    expect(
      acdbAcisApplyRigidTransformToSat(
        SAT_AUTOCAD,
        there.clone().multiply(back)
      )
    ).toBe(SAT_AUTOCAD)
  })

  it.each([
    ['uniform scale', new AcGeMatrix3d().makeScale(2, 2, 2)],
    ['non-uniform scale', new AcGeMatrix3d().makeScale(1, 2, 1)],
    ['reflection', new AcGeMatrix3d().makeScale(-1, 1, 1)],
    [
      'shear',
      new AcGeMatrix3d().set(1, 0.5, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1)
    ],
    [
      'perspective',
      new AcGeMatrix3d().set(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0.1, 1)
    ]
  ])('rejects %s', (_name, matrix) => {
    expect(() => acdbAcisApplyRigidTransformToSat(SAT_AUTOCAD, matrix)).toThrow(
      'only rotation and translation can be written'
    )
  })

  it('rejects unsupported versions and malformed payloads', () => {
    const move = new AcGeMatrix3d().makeTranslation(1, 2, 3)
    expect(() =>
      acdbAcisApplyRigidTransformToSat(
        SAT_AUTOCAD.replace('400 27 1 0', '700 0 1 0'),
        move
      )
    ).toThrow('SAT version 700 is not supported')
    expect(() =>
      acdbAcisApplyRigidTransformToSat('body $1 $-1 #\nEnd-of-ACIS-data', move)
    ).toThrow('SAT version unknown is not supported')
    expect(() =>
      acdbAcisApplyRigidTransformToSat(
        SAT_AUTOCAD.replace('body $-1 $1 $-1 $-1', 'body $-1 $1 $-1 $-1 $-1'),
        move
      )
    ).toThrow('unexpected layout')
    expect(() =>
      acdbAcisApplyRigidTransformToSat(
        SAT_AUTOCAD.replace('body', 'shell'),
        move
      )
    ).toThrow('no body')
    expect(() =>
      acdbAcisApplyRigidTransformToSat(
        SAT_AUTOCAD.replace('#\nEnd-of-ACIS-data', ''),
        move
      )
    ).toThrow('does not end with a record')
  })
})

describe('DXF export of transformed SAT solids', () => {
  const read = async (dxf: string | Uint8Array) => {
    const db = new AcDbDatabase()
    acdbHostApplicationServices().workingDatabase = db
    const bytes = typeof dxf === 'string' ? new TextEncoder().encode(dxf) : dxf
    await new AcDbNativeDxfConverter().read(Uint8Array.from(bytes).buffer, db)
    return db
  }

  const makeDatabase = (entity: AcDb3dSolid | AcDbRegion) => {
    const db = new AcDbDatabase()
    db.createDefaultData()
    acdbHostApplicationServices().workingDatabase = db
    db.tables.blockTable.modelSpace.appendEntity(entity)
    return db
  }

  const firstModeler = (db: AcDbDatabase) => {
    const found = [...db.tables.blockTable.modelSpace.newIterator()].find(
      entity => entity instanceof AcDb3dSolid || entity instanceof AcDbRegion
    )
    if (!found) throw new Error('Expected a modeler entity')
    return found as AcDb3dSolid | AcDbRegion
  }

  it.each([
    ['3DSOLID without a body transform', () => new AcDb3dSolid(SAT_AUTOCAD, 400)],
    [
      '3DSOLID with an existing body transform',
      () => new AcDb3dSolid(SAT_AUTOCAD_MOVED, 400)
    ],
    [
      'REGION without a body transform',
      () => new AcDbRegion(SAT_NUMBERED_BARE, 400)
    ],
    [
      'REGION with an existing body transform',
      () => new AcDbRegion(SAT_NUMBERED, 400)
    ]
  ])(
    're-imports a moved and rotated %s at the same place',
    async (_type, create) => {
      const entity = create()
      const source = entity.acisData
      const db = makeDatabase(entity)
      const matrix = rotatedAndMoved()
      const extra = new AcGeMatrix3d().makeTranslation(0.25, -7, 2)
      entity.transformBy(matrix)
      entity.transformBy(extra)
      const expected = entity.geometricExtents

      const exported = db.dxfOut(undefined, 16, 'AC1015')
      const restored = firstModeler(await read(exported as string))

      expect(restored.geometricExtents.min.x).toBeCloseTo(expected.min.x, 4)
      expect(restored.geometricExtents.min.y).toBeCloseTo(expected.min.y, 4)
      expect(restored.geometricExtents.min.z).toBeCloseTo(expected.min.z, 4)
      expect(restored.geometricExtents.max.x).toBeCloseTo(expected.max.x, 4)
      expect(restored.geometricExtents.max.y).toBeCloseTo(expected.max.y, 4)
      expect(restored.geometricExtents.max.z).toBeCloseTo(expected.max.z, 4)
      expectClose(
        acdbAcisWireframeSegmentsFromSatText(restored.acisData),
        mapPoints(
          acdbAcisWireframeSegmentsFromSatText(source),
          extra.clone().multiply(matrix)
        ),
        4
      )
    }
  )

  it('does not change the entity or its payload by writing', () => {
    const entity = new AcDb3dSolid(SAT_AUTOCAD, 400)
    const db = makeDatabase(entity)
    entity.transformBy(rotatedAndMoved())
    const extents = entity.geometricExtents.clone()

    const transformLine = acdbDecryptAcisData(
      'transform $-1 0 1 0 -1 0 0 0 0 1 1 2 3 1 rotate no_reflect no_shear #'
    )
    // Writing twice must keep producing the transformed payload.
    expect(db.dxfOut(undefined, 16, 'AC1015')).toContain(transformLine)
    expect(db.dxfOut(undefined, 16, 'AC1015')).toContain(transformLine)
    expect(entity.acisData).toBe(SAT_AUTOCAD)
    expect(entity.geometricExtents.min).toMatchObject(extents.min)
    expect(entity.geometricExtents.max).toMatchObject(extents.max)
  })

  it('still rejects scaling, mirroring and binary-only payloads', () => {
    const scaled = new AcDb3dSolid(SAT_AUTOCAD, 400)
    makeDatabase(scaled)
    scaled.transformBy(new AcGeMatrix3d().makeScale(2, 2, 2))
    expect(() => scaled.dxfOutFields(new AcDbDxfFiler())).toThrow(
      'Cannot write transformed 3DSOLID to DXF; only rotation and translation can be written'
    )

    const binary = new AcDb3dSolid({ sabBytes: new Uint8Array([1, 2, 3]) })
    makeDatabase(binary)
    binary.transformBy(new AcGeMatrix3d().makeTranslation(1, 0, 0))
    expect(() => binary.dxfOutFields(new AcDbDxfFiler())).toThrow(
      'Cannot write transformed 3DSOLID to DXF; the binary ACIS payload has not been transformed'
    )
  })

  it('writes the original payload again after the SAT data is replaced', () => {
    const entity = new AcDb3dSolid(SAT_AUTOCAD, 400)
    const db = makeDatabase(entity)
    entity.transformBy(rotatedAndMoved())
    entity.setAcisData(SAT_AUTOCAD)

    const exported = db.dxfOut(undefined, 16, 'AC1015') as string
    expect(exported).toContain(acdbDecryptAcisData('body $-1 $1 $-1 $-1 #'))
    expect(exported).not.toContain(acdbDecryptAcisData('transform $-1'))
  })

  it('bakes a rigid pending motion into acisData when cloning', () => {
    const solid = new AcDb3dSolid(SAT_AUTOCAD, 400)
    solid.transformBy(new AcGeMatrix3d().makeTranslation(1, 2, 3))

    const cloned = solid.clone() as AcDb3dSolid
    expect(cloned.acisData).toContain(
      'transform $-1 1 0 0 0 1 0 0 0 1 1 2 3 1 no_rotate no_reflect no_shear #'
    )
    expect(cloned.acisData).not.toBe(SAT_AUTOCAD)
    // Source keeps its original payload + pending matrix.
    expect(solid.acisData).toBe(SAT_AUTOCAD)
  })

  it('exports getTransformedCopy with the combined motion', () => {
    const solid = new AcDb3dSolid(SAT_AUTOCAD, 400)
    solid.transformBy(new AcGeMatrix3d().makeTranslation(1, 2, 3))
    const copy = solid.getTransformedCopy(
      new AcGeMatrix3d().makeTranslation(0, 0, 4)
    ) as AcDb3dSolid
    const db = makeDatabase(copy)
    const transformLine = acdbDecryptAcisData(
      'transform $-1 1 0 0 0 1 0 0 0 1 1 2 7 1 no_rotate no_reflect no_shear #'
    )
    expect(db.dxfOut(undefined, 16, 'AC1015') as string).toContain(transformLine)
  })

  it('keeps a non-rigid pending transform on the clone so DXF still rejects it', () => {
    const solid = new AcDb3dSolid(SAT_AUTOCAD, 400)
    solid.transformBy(new AcGeMatrix3d().makeScale(2, 2, 2))
    const cloned = solid.clone() as AcDb3dSolid
    makeDatabase(cloned)
    expect(() => cloned.dxfOutFields(new AcDbDxfFiler())).toThrow(
      'Cannot write transformed 3DSOLID to DXF; only rotation and translation can be written'
    )
  })
})
