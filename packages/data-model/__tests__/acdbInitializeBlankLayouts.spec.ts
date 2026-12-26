import { AcGePoint2d } from '@mlightcad/geometry-engine'

import {
  AcDbBlockTableRecord,
  AcDbDatabase,
  acdbHostApplicationServices,
  acdbInitializeBlankLayouts,
  acdbIsDefaultPaperSpaceViewport,
  AcDbLayout,
  AcDbLine,
  AcDbPlotPaperUnits,
  acdbResolveLayoutPrintableArea,
  acdbResolveLayoutSheet,
  AcDbShape,
  AcDbViewport
} from '../src'
import { AcDbFileType } from '../src/database/AcDbDatabaseConverterManager'

/** A drawing shaped like the ones tools write without AutoCAD. */
function createDrawing(options: { modelPaper?: boolean } = {}) {
  const db = new AcDbDatabase()
  db.createDefaultData()
  acdbHostApplicationServices().workingDatabase = db

  const modelLayout = db.objects.layout.getAt('Model')!
  if (options.modelPaper) {
    modelLayout.modelType = true
    modelLayout.plotPaperSize = new AcGePoint2d(215.9, 279.4)
    modelLayout.plotPaperUnits = AcDbPlotPaperUnits.kInches
    modelLayout.plotPaperMargins = { left: 6, bottom: 6, right: 6, top: 6 }
  }

  const paperLayout = db.objects.layout.getAt('Layout1')!
  const paper = db.tables.blockTable.getIdAt(paperLayout.blockTableRecordId)!
  return { db, modelLayout, paperLayout, paper }
}

function addLine(
  db: AcDbDatabase,
  x1: number,
  y1: number,
  x2: number,
  y2: number
) {
  const line = new AcDbLine()
  line.startPoint = { x: x1, y: y1, z: 0 }
  line.endPoint = { x: x2, y: y2, z: 0 }
  db.tables.blockTable.modelSpace.appendEntity(line)
}

function viewportsOf(block: AcDbBlockTableRecord) {
  return [...block.newIterator()].filter(
    (entity): entity is AcDbViewport => entity instanceof AcDbViewport
  )
}

describe('acdbInitializeBlankLayouts', () => {
  it('gives a blank layout the Model paper and a viewport on the model', () => {
    const { db, paperLayout, paper } = createDrawing({ modelPaper: true })
    addLine(db, 0, 0, 1000, 500)
    addLine(db, 400, 0, 1000, 2000)

    expect(acdbInitializeBlankLayouts(db)).toBe(1)

    // Letter turned landscape, in inches like the Model page setup.
    const sheet = acdbResolveLayoutSheet(paperLayout)!
    expect(sheet.paper).toMatchObject({ units: 'inch', rotation: 90 })
    expect(sheet.box.max.x - sheet.box.min.x).toBeCloseTo(11, 6)
    expect(sheet.box.max.y - sheet.box.min.y).toBeCloseTo(8.5, 6)
    expect(paperLayout.limits.min).toMatchObject(sheet.box.min)
    expect(paperLayout.limits.max).toMatchObject(sheet.box.max)

    const [viewport] = viewportsOf(paper)
    expect(viewportsOf(paper)).toHaveLength(1)
    expect(acdbIsDefaultPaperSpaceViewport(viewport!)).toBe(false)
    expect(viewport!.number).toBe(2)
    expect(viewport!.isOn()).toBe(true)

    // The viewport fills the printable area exactly.
    const printable = acdbResolveLayoutPrintableArea(paperLayout)!
    expect(viewport!.width).toBeCloseTo(printable.max.x - printable.min.x, 9)
    expect(viewport!.height).toBeCloseTo(printable.max.y - printable.min.y, 9)
    expect(viewport!.centerPoint.x).toBeCloseTo(
      (printable.min.x + printable.max.x) / 2,
      9
    )

    // The model (1000 x 2000, taller than the viewport) fits inside it.
    expect(viewport!.viewCenter.x).toBeCloseTo(500, 6)
    expect(viewport!.viewCenter.y).toBeCloseTo(1000, 6)
    const scale = viewport!.height / viewport!.viewHeight
    expect(2000 * scale).toBeLessThanOrEqual(viewport!.height)
    expect(1000 * scale).toBeLessThanOrEqual(viewport!.width)
  })

  it('ignores a shape whose placeholder bounds sit outside the saved extents', () => {
    const { db, paper } = createDrawing({ modelPaper: true })
    addLine(db, 20, 20, 40, 30)
    const shape = new AcDbShape()
    shape.position = { x: 5, y: 12.1, z: 0 }
    shape.size = 0.9
    shape.shapeNumber = 230
    db.tables.blockTable.modelSpace.appendEntity(shape)
    // AutoCAD leaves an unloaded shape out of EXTMIN/EXTMAX.
    db.extmin = { x: 20, y: 20, z: 0 }
    db.extmax = { x: 40, y: 30, z: 0 }

    acdbInitializeBlankLayouts(db)

    const [viewport] = viewportsOf(paper)
    expect(viewport!.viewCenter.x).toBeCloseTo(30, 6)
    expect(viewport!.viewCenter.y).toBeCloseTo(25, 6)
  })

  it('fits a wide model by width', () => {
    const { db, paper } = createDrawing({ modelPaper: true })
    addLine(db, 0, 0, 100000, 100)
    acdbInitializeBlankLayouts(db)

    const [viewport] = viewportsOf(paper)
    const scale = viewport!.height / viewport!.viewHeight
    expect(100000 * scale).toBeLessThanOrEqual(viewport!.width)
    expect(100000 * scale).toBeGreaterThan(viewport!.width * 0.9)
  })

  it('falls back to Letter or A4 by MEASUREMENT without a Model paper', () => {
    const imperial = createDrawing()
    addLine(imperial.db, 0, 0, 10, 10)
    imperial.db.measurement = 0
    acdbInitializeBlankLayouts(imperial.db)
    expect(acdbResolveLayoutSheet(imperial.paperLayout)!.paper).toMatchObject({
      widthMm: 215.9,
      units: 'inch'
    })

    const metric = createDrawing()
    addLine(metric.db, 0, 0, 10, 10)
    metric.db.measurement = 1
    acdbInitializeBlankLayouts(metric.db)
    const paper = acdbResolveLayoutSheet(metric.paperLayout)!.paper!
    expect(paper).toMatchObject({ widthMm: 210, heightMm: 297, units: 'mm' })
    // Portrait A4 is turned to a landscape sheet.
    expect(paper.rotation).toBe(90)
  })

  it('still gives an empty drawing a sheet, but no viewport', () => {
    const { db, paperLayout, paper } = createDrawing({ modelPaper: true })
    expect(acdbInitializeBlankLayouts(db)).toBe(1)
    expect(acdbResolveLayoutSheet(paperLayout)!.paper).toBeDefined()
    expect(viewportsOf(paper)).toHaveLength(0)
  })

  it('leaves layouts that have a paper size alone', () => {
    const { db, paperLayout, paper } = createDrawing({ modelPaper: true })
    addLine(db, 0, 0, 10, 10)
    paperLayout.plotPaperSize = new AcGePoint2d(420, 297)
    paperLayout.plotPaperUnits = AcDbPlotPaperUnits.kMillimeters

    expect(acdbInitializeBlankLayouts(db)).toBe(0)
    expect(paperLayout.plotPaperSize.x).toBe(420)
    expect(viewportsOf(paper)).toHaveLength(0)
  })

  it('leaves layouts that already hold entities alone', () => {
    const { db, paperLayout, paper } = createDrawing({ modelPaper: true })
    addLine(db, 0, 0, 10, 10)
    paper.appendEntity(new AcDbLine())

    expect(acdbInitializeBlankLayouts(db)).toBe(0)
    expect(paperLayout.plotPaperSize.x).toBe(0)
    expect(viewportsOf(paper)).toHaveLength(0)
  })

  it('is idempotent', () => {
    const { db, paper } = createDrawing({ modelPaper: true })
    addLine(db, 0, 0, 10, 10)
    expect(acdbInitializeBlankLayouts(db)).toBe(1)
    expect(acdbInitializeBlankLayouts(db)).toBe(0)
    expect(viewportsOf(paper)).toHaveLength(1)
  })

  it('never touches the Model layout', () => {
    const { db, modelLayout } = createDrawing()
    addLine(db, 0, 0, 10, 10)
    acdbInitializeBlankLayouts(db)
    expect(modelLayout).toBeInstanceOf(AcDbLayout)
    expect(modelLayout.plotPaperSize.x).toBe(0)
    expect(db.tables.blockTable.modelSpace.newIterator().count).toBe(1)
  })
})

describe('reading a drawing with blank layouts', () => {
  it('completes them for every converter', async () => {
    const { db: source } = createDrawing()
    addLine(source, 0, 0, 1000, 500)
    const text = source.dxfOut() as string

    const db = new AcDbDatabase()
    acdbHostApplicationServices().workingDatabase = db
    const bytes = Buffer.from(text, 'utf8')
    await db.read(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
      { readOnly: false },
      AcDbFileType.DXF
    )

    const layout = db.objects.layout.getAt('Layout1')!
    const paper = db.tables.blockTable.getIdAt(layout.blockTableRecordId)!
    expect(acdbResolveLayoutSheet(layout)?.paper).toBeDefined()
    expect(viewportsOf(paper)).toHaveLength(1)
  })
})
