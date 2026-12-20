import { AcGePoint3d, AcGeVector3d } from '@mlightcad/geometry-engine'

import { AcDbDxfFiler, acdbHostApplicationServices } from '../src/base'
import { AcDbDatabase } from '../src/database'
import { AcDbPointCloud } from '../src/entity/AcDbPointCloud'

function parsePairs(dxf: string): Array<{ code: string; value: string }> {
  const lines = dxf.split(/\r?\n/)
  const pairs: Array<{ code: string; value: string }> = []
  for (let i = 0; i + 1 < lines.length; i += 2) {
    pairs.push({ code: lines[i].trim(), value: lines[i + 1] })
  }
  return pairs
}

function valuesByCode(
  pairs: Array<{ code: string; value: string }>,
  code: string
) {
  return pairs.filter(p => p.code === code).map(p => p.value)
}

describe('AcDbPointCloud', () => {
  it('returns no boundary when Z extents are non-finite', () => {
    const cloud = new AcDbPointCloud()
    cloud.extentsMin = new AcGePoint3d(0, 0, 0)
    cloud.extentsMax = new AcGePoint3d(10, 10, 5)
    // Mutate z directly: AcGePoint3d.copy uses `z || 0`, which drops NaN.
    cloud.extentsMin.z = Number.NaN
    expect(cloud.boundaryPath()).toEqual([])

    cloud.extentsMin.z = 0
    cloud.extentsMax.z = Number.POSITIVE_INFINITY
    expect(cloud.boundaryPath()).toEqual([])
  })

  it('builds a UCS-aligned frame from extents', () => {
    const cloud = new AcDbPointCloud()
    cloud.ucsOrigin = new AcGePoint3d(34.937, 25.331, -1)
    cloud.ucsXDirection = new AcGeVector3d(
      0.8625443522287308,
      0.5059814625441524,
      0
    )
    cloud.ucsYDirection = new AcGeVector3d(
      -0.5059814625441524,
      0.8625443522287308,
      0
    )
    cloud.ucsZDirection = new AcGeVector3d(0, 0, 1)
    cloud.extentsMin = new AcGePoint3d(4.6609, 4.3305, -1.6763)
    cloud.extentsMax = new AcGePoint3d(10.4765, 9.4695, 0.5038)
    cloud.savedFilename = '.\\mustang.pcg'

    const path = cloud.boundaryPath()
    expect(path.length).toBe(5)
    expect(path[0].x).toBeCloseTo(path[4].x, 6)
    expect(path[0].y).toBeCloseTo(path[4].y, 6)

    const box = cloud.geometricExtents
    expect(box.min.x).toBeLessThan(box.max.x)
    expect(box.min.y).toBeLessThan(box.max.y)
    expect(box.min.x).toBeGreaterThan(30)
    expect(box.max.x).toBeLessThan(50)
    expect(box.min.y).toBeGreaterThan(25)
    expect(box.max.y).toBeLessThan(40)
  })

  it('draws frame outline and path label when point data is unavailable', () => {
    const db = new AcDbDatabase()
    db.createDefaultData()
    acdbHostApplicationServices().workingDatabase = db
    const cloud = new AcDbPointCloud()
    db.tables.blockTable.modelSpace.appendEntity(cloud)
    cloud.ucsOrigin = new AcGePoint3d(34.937, 25.331, -1)
    cloud.ucsXDirection = new AcGeVector3d(
      0.8625443522287308,
      0.5059814625441524,
      0
    )
    cloud.ucsYDirection = new AcGeVector3d(
      -0.5059814625441524,
      0.8625443522287308,
      0
    )
    cloud.ucsZDirection = new AcGeVector3d(0, 0, 1)
    cloud.extentsMin = new AcGePoint3d(4.6609, 4.3305, -1.6763)
    cloud.extentsMax = new AcGePoint3d(10.4765, 9.4695, 0.5038)
    cloud.savedFilename = '.\\mustang.pcg'

    const renderer = {
      lines: jest.fn(() => ({ kind: 'lines' })),
      area: jest.fn(() => ({ kind: 'area' })),
      mtext: jest.fn(() => ({ kind: 'mtext' })),
      group: jest.fn(entities => ({ kind: 'group', entities })),
      subEntityTraits: {
        fillType: undefined,
        transparency: undefined
      }
    }
    cloud.subWorldDraw(renderer as never)
    expect(renderer.lines).toHaveBeenCalled()
    expect(renderer.mtext).toHaveBeenCalled()
    const mtextArg = (
      renderer.mtext.mock.calls as unknown as Array<[{ text: string }]>
    )[0][0]
    expect(mtextArg.text).toContain('mustang.pcg')
  })

  it('writes dxf subclass fields including saved filename', () => {
    const db = new AcDbDatabase()
    db.createDefaultData()
    acdbHostApplicationServices().workingDatabase = db
    const cloud = new AcDbPointCloud()
    db.tables.blockTable.modelSpace.appendEntity(cloud)
    cloud.savedFilename = '.\\mustang.pcg'
    cloud.origin = new AcGePoint3d(1, 2, 3)
    cloud.extentsMin = new AcGePoint3d(0, 0, 0)
    cloud.extentsMax = new AcGePoint3d(2, 3, 1)
    cloud.ucsOrigin = new AcGePoint3d(1, 2, 3)

    expect(cloud.dxfTypeName).toBe('ACDBPOINTCLOUD')
    const filer = new AcDbDxfFiler()
    cloud.dxfOutFields(filer)
    const pairs = parsePairs(filer.toString())
    expect(valuesByCode(pairs, '100')).toContain('AcDbPointCloud')
    expect(valuesByCode(pairs, '1')).toContain('.\\mustang.pcg')
    expect(valuesByCode(pairs, '10')).toContain('1')
    expect(valuesByCode(pairs, '20')).toContain('2')
    expect(valuesByCode(pairs, '30')).toContain('3')
  })

  it('falls back UCS origin to insertion point when DXF omits groups 13/23/33', () => {
    const cloud = new AcDbPointCloud()
    const filer = new AcDbDxfFiler()
    filer.writeSubclassMarker('AcDbPointCloud')
    filer.writeInt32(90, 2)
    filer.writePoint3d(10, { x: 34.937, y: 25.331, z: -1 })
    filer.writeString(1, '.\\mustang.pcg')
    filer.writePoint3d(11, { x: 4.66, y: 4.33, z: -1.67 })
    filer.writePoint3d(12, { x: 10.47, y: 9.46, z: 0.5 })
    filer.writePoint3d(210, { x: 1, y: 0, z: 0 })
    filer.writePoint3d(211, { x: 0, y: 1, z: 0 })
    filer.writePoint3d(212, { x: 0, y: 0, z: 1 })

    cloud.dxfInFields(AcDbDxfFiler.fromString(filer.toString()))

    expect(cloud.origin).toMatchObject({ x: 34.937, y: 25.331, z: -1 })
    expect(cloud.ucsOrigin).toMatchObject({ x: 34.937, y: 25.331, z: -1 })
  })
})
