import { AcDbPointCloud } from '@mlightcad/data-model'

import { AcDbEntityConverter } from '../src/AcDbEntitiyConverter'

describe('AcDbEntityConverter POINTCLOUD', () => {
  it('converts a POINTCLOUD entity into AcDbPointCloud', () => {
    const converter = new AcDbEntityConverter()
    const entity = converter.convert({
      type: 'POINTCLOUD',
      handle: '63E',
      ownerBlockRecordSoftId: '2',
      layer: '0',
      classVersion: 2,
      origin: { x: 34.937, y: 25.331, z: -1 },
      savedFilename: '.\\mustang.pcg',
      extentsMin: { x: 4.66, y: 4.33, z: -1.67 },
      extentsMax: { x: 10.47, y: 9.46, z: 0.5 },
      ucsOrigin: { x: 34.937, y: 25.331, z: -1 },
      ucsXDirection: { x: 0.8625, y: 0.506, z: 0 },
      ucsYDirection: { x: -0.506, y: 0.8625, z: 0 },
      ucsZDirection: { x: 0, y: 0, z: 1 },
      pointCloudDefHandle: '63F',
      pointCount: 1261679
    } as never)

    expect(entity).toBeInstanceOf(AcDbPointCloud)
    const cloud = entity as AcDbPointCloud
    expect(cloud.savedFilename).toBe('.\\mustang.pcg')
    expect(cloud.pointCloudDefId).toBe('63F')
    expect(cloud.pointCount).toBe(1261679)
    expect(cloud.boundaryPath().length).toBe(5)
    const box = cloud.geometricExtents
    expect(box.min.x).toBeLessThan(box.max.x)
    expect(box.min.y).toBeLessThan(box.max.y)
  })
})
