import { AcGePoint2d } from '@mlightcad/geometry-engine'

import { AcDbDxfFiler } from '../src/base/AcDbDxfFiler'
import { AcDbRasterImageDef } from '../src/object/AcDbRasterImageDef'
import { expectDetachedClone } from '../test-utils/cloneTestUtils'

describe('AcDbRasterImageDef', () => {
  // Fields of an image definition saved by AutoCAD.
  const dxf = (pixelHeightCode: number) =>
    [
      '100\nAcDbRasterImageDef',
      '90\n0',
      '1\nC:\\images\\site.png',
      '10\n640',
      '20\n480',
      '11\n0.25',
      `${pixelHeightCode}\n0.5`,
      '280\n1',
      '281\n5',
      ''
    ].join('\n')

  const read = (text: string) =>
    new AcDbRasterImageDef().dxfInFields(AcDbDxfFiler.fromString(text))

  it('creates a detached clone with a new objectId', () => {
    expectDetachedClone(() => new AcDbRasterImageDef())
  })

  it('reads the pixel size from DXF groups 11 and 21', () => {
    const imageDef = read(dxf(21))

    expect(imageDef.imageSize).toMatchObject({ x: 640, y: 480 })
    expect(imageDef.pixelSize).toMatchObject({ x: 0.25, y: 0.5 })
    expect(imageDef.isLoaded).toBe(true)
    expect(imageDef.resolutionUnits).toBe(5)
  })

  it('still reads group 12 of files saved by earlier versions', () => {
    expect(read(dxf(12)).pixelSize).toMatchObject({ x: 0.25, y: 0.5 })
  })

  it('writes the pixel size as the point 11/21', () => {
    const imageDef = new AcDbRasterImageDef()
    imageDef.sourceFileName = 'C:\\images\\site.png'
    imageDef.imageSize = new AcGePoint2d(640, 480)
    imageDef.pixelSize = new AcGePoint2d(0.25, 0.5)
    imageDef.resolutionUnits = 5
    const filer = new AcDbDxfFiler()

    imageDef.dxfOutFields(filer)

    expect(filer.toString()).toContain(dxf(21))
  })

  it('writes an empty image file name as AutoCAD does', () => {
    const imageDef = read(dxf(21).replace('C:\\images\\site.png', ''))
    const filer = new AcDbDxfFiler()

    imageDef.dxfOutFields(filer)

    expect(filer.toString()).toContain(
      dxf(21).replace('C:\\images\\site.png', '')
    )
  })
})
