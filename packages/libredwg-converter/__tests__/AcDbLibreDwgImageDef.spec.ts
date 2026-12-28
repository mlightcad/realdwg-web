import { AcDbDatabase } from '@mlightcad/data-model'

import { AcDbLibreDwgConverter } from '../src/AcDbLibreDwgConverter'

describe('LibreDWG image definitions', () => {
  const convert = (imageDefs: unknown[]) => {
    const db = new AcDbDatabase()
    const converter = new AcDbLibreDwgConverter({ useWorker: false })
    ;(
      converter as unknown as {
        processImageDefs(model: unknown, db: AcDbDatabase): void
      }
    ).processImageDefs({ objects: { IMAGEDEF: imageDefs } }, db)
    return db
  }

  it('preserves image definition fields and exports them as AutoCAD DXF', () => {
    const db = convert([
      {
        handle: 'B0',
        fileName: 'C:\\images\\site.png',
        size: { x: 640, y: 480 },
        sizeOfOnePixel: { x: 0.25, y: 0.5 },
        isLoaded: 0,
        resolutionUnits: 5
      },
      {
        handle: 'B1',
        fileName: '',
        size: { x: 320, y: 200 },
        sizeOfOnePixel: { x: 0.125, y: 0.125 },
        isLoaded: 1,
        resolutionUnits: 0
      }
    ])

    const [first, second] = [...db.objects.imageDefinition.entries()].map(
      ([, def]) => def
    )
    expect(first.sourceFileName).toBe('C:\\images\\site.png')
    expect(first.imageSize).toMatchObject({ x: 640, y: 480 })
    expect(first.pixelSize).toMatchObject({ x: 0.25, y: 0.5 })
    expect(first.isLoaded).toBe(false)
    expect(first.resolutionUnits).toBe(5)

    expect(second.sourceFileName).toBe('')
    expect(second.imageSize).toMatchObject({ x: 320, y: 200 })
    expect(second.pixelSize).toMatchObject({ x: 0.125, y: 0.125 })
    expect(second.isLoaded).toBe(true)
    expect(second.resolutionUnits).toBe(0)

    const dxf = db.dxfOut(undefined, 16, 'AC1032') as string
    expect(dxf).toContain(
      [
        '100',
        'AcDbRasterImageDef',
        '90',
        '0',
        '1',
        'C:\\images\\site.png',
        '10',
        '640',
        '20',
        '480',
        '11',
        '0.25',
        '21',
        '0.5',
        '280',
        '0',
        '281',
        '5',
        ''
      ].join('\n')
    )
  })

  it('keeps default values when image definition fields are missing', () => {
    const db = convert([{ handle: 'B0', fileName: 'site.png' }])
    const [[, def]] = [...db.objects.imageDefinition.entries()]

    expect(def.imageSize).toMatchObject({ x: 0, y: 0 })
    expect(def.pixelSize).toMatchObject({ x: 1, y: 1 })
    expect(def.isLoaded).toBe(true)
    expect(def.resolutionUnits).toBe(0)
  })
})
