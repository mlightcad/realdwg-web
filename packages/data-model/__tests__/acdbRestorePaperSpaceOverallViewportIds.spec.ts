import {
  AcDbBlockTableRecord,
  AcDbDatabase,
  acdbHostApplicationServices,
  AcDbViewport,
  acdbIsDefaultPaperSpaceViewport,
  acdbRestorePaperSpaceOverallViewportIds
} from '../src'

function createPaperBlock() {
  const db = new AcDbDatabase()
  acdbHostApplicationServices().workingDatabase = db
  const block = new AcDbBlockTableRecord()
  block.name = '*Paper_Space'
  // Paper-space BTRs use layoutId / name conventions; force paper flag via name.
  db.tables.blockTable.add(block)
  return { db, block }
}

describe('acdbRestorePaperSpaceOverallViewportIds', () => {
  it('restores overall ID 1 for a LibreDWG-renumbered letter-size layout', () => {
    const { block } = createPaperBlock()
    expect(block.isPaperSapce).toBe(true)

    const overall = new AcDbViewport()
    overall.number = 3
    overall.centerPoint.set(4.021899493660513, 5.075049099959727, 0)
    overall.viewCenter.set(4.021899493660513, 5.075049099959727, 0)
    overall.width = 14.857750197351905
    overall.height = 11.13749975670041
    overall.viewHeight = 11.13749975670041

    const content = new AcDbViewport()
    content.number = 4
    content.centerPoint.set(4, 5.071567647405676, 0)
    content.viewCenter.set(3.8987991665557753, 5.287095144542022, 0)
    content.width = 7.5
    content.height = 10
    content.viewHeight = 10.389346938437676

    block.appendEntity([overall, content])
    acdbRestorePaperSpaceOverallViewportIds(block)

    expect(overall.number).toBe(1)
    expect(content.number).toBe(2)
    expect(acdbIsDefaultPaperSpaceViewport(overall)).toBe(true)
    expect(acdbIsDefaultPaperSpaceViewport(content)).toBe(false)
  })

  it('leaves layouts that are already canonical alone', () => {
    const { block } = createPaperBlock()
    const overall = new AcDbViewport()
    overall.number = 1
    overall.centerPoint.set(10, 10, 0)
    overall.viewCenter.set(12, 11, 0)
    overall.width = 100
    overall.height = 80
    overall.viewHeight = 50

    const content = new AcDbViewport()
    content.number = 2
    content.centerPoint.set(20, 20, 0)
    content.viewCenter.set(1000, 2000, 0)
    content.width = 50
    content.height = 40
    content.viewHeight = 400

    block.appendEntity([overall, content])
    acdbRestorePaperSpaceOverallViewportIds(block)

    expect(overall.number).toBe(1)
    expect(content.number).toBe(2)
    expect(acdbIsDefaultPaperSpaceViewport(overall)).toBe(true)
    expect(acdbIsDefaultPaperSpaceViewport(content)).toBe(false)
  })

  it('reassigns when a content viewport stole ID 1', () => {
    const { block } = createPaperBlock()

    const content = new AcDbViewport()
    content.number = 1
    content.centerPoint.set(100, 80, 0)
    content.viewCenter.set(50000, 60000, 0)
    content.width = 200
    content.height = 150
    content.viewHeight = 3000

    const overall = new AcDbViewport()
    overall.number = 2
    overall.centerPoint.set(10, 10, 0)
    overall.viewCenter.set(10, 10, 0)
    overall.width = 100
    overall.height = 80
    overall.viewHeight = 80

    block.appendEntity([content, overall])
    acdbRestorePaperSpaceOverallViewportIds(block)

    expect(overall.number).toBe(1)
    expect(content.number).toBe(2)
    expect(acdbIsDefaultPaperSpaceViewport(overall)).toBe(true)
    expect(acdbIsDefaultPaperSpaceViewport(content)).toBe(false)
  })

  it('picks a panned overall by largest paper area when nothing looks at itself', () => {
    const { block } = createPaperBlock()

    // WJL-540-style panned overall renumbered to 3; content at 4.
    const overall = new AcDbViewport()
    overall.number = 3
    overall.centerPoint.set(212.94625000000005, 150.46771666666663, 0)
    overall.viewCenter.set(196.9315564634066, 173.4165135464331, 0)
    overall.width = 831.7100360642607
    overall.height = 413.0260723312315
    overall.viewHeight = 268.5587661106557

    const content = new AcDbViewport()
    content.number = 4
    content.centerPoint.set(217.86285003986046, 150.35178346297505, 0)
    content.viewCenter.set(1976.105445626634, 1438.3653768818137, 0)
    content.width = 389.99999998199996
    content.height = 277.0425531914894
    content.viewHeight = 1968.0851063829787

    block.appendEntity([overall, content])
    acdbRestorePaperSpaceOverallViewportIds(block)

    expect(overall.number).toBe(1)
    expect(content.number).toBe(2)
  })

  it('reassigns when a content viewport stole ID 1 from a panned overall', () => {
    // Content has ID 1 and the real overall is panned (center ≠ viewCenter), so
    // looksAtItself / broken-origin do not fire. Min-ID fallback would pick
    // content and alreadyCanonical would wrongly no-op — use paper area.
    const { block } = createPaperBlock()

    const content = new AcDbViewport()
    content.number = 1
    content.centerPoint.set(217.86285003986046, 150.35178346297505, 0)
    content.viewCenter.set(1976.105445626634, 1438.3653768818137, 0)
    content.width = 389.99999998199996
    content.height = 277.0425531914894
    content.viewHeight = 1968.0851063829787

    const overall = new AcDbViewport()
    overall.number = 2
    overall.centerPoint.set(212.94625000000005, 150.46771666666663, 0)
    overall.viewCenter.set(196.9315564634066, 173.4165135464331, 0)
    overall.width = 831.7100360642607
    overall.height = 413.0260723312315
    overall.viewHeight = 268.5587661106557

    block.appendEntity([content, overall])
    acdbRestorePaperSpaceOverallViewportIds(block)

    expect(overall.number).toBe(1)
    expect(content.number).toBe(2)
    expect(acdbIsDefaultPaperSpaceViewport(overall)).toBe(true)
    expect(acdbIsDefaultPaperSpaceViewport(content)).toBe(false)
  })

  it('picks the sheet-sized panned overall when floating VPs hold lower IDs', () => {
    const { block } = createPaperBlock()

    const contentA = new AcDbViewport()
    contentA.number = 2
    contentA.centerPoint.set(100, 80, 0)
    contentA.viewCenter.set(50000, 60000, 0)
    contentA.width = 200
    contentA.height = 150
    contentA.viewHeight = 3000

    const contentB = new AcDbViewport()
    contentB.number = 3
    contentB.centerPoint.set(300, 200, 0)
    contentB.viewCenter.set(1000, 2000, 0)
    contentB.width = 180
    contentB.height = 120
    contentB.viewHeight = 900

    const overall = new AcDbViewport()
    overall.number = 5
    overall.centerPoint.set(212.94625000000005, 150.46771666666663, 0)
    overall.viewCenter.set(196.9315564634066, 173.4165135464331, 0)
    overall.width = 831.7100360642607
    overall.height = 413.0260723312315
    overall.viewHeight = 268.5587661106557

    block.appendEntity([contentA, contentB, overall])
    acdbRestorePaperSpaceOverallViewportIds(block)

    expect(overall.number).toBe(1)
    expect(contentA.number).toBe(2)
    expect(contentB.number).toBe(3)
  })

  it('picks a broken-origin overall before falling back to paper area', () => {
    const { block } = createPaperBlock()

    const content = new AcDbViewport()
    content.number = 3
    content.centerPoint.set(100, 80, 0)
    content.viewCenter.set(50000, 60000, 0)
    content.width = 200
    content.height = 150
    content.viewHeight = 3000

    const overall = new AcDbViewport()
    overall.number = 5
    overall.centerPoint.set(0, 0, 0)
    overall.viewCenter.set(50, 40, 0)
    overall.width = 100
    overall.height = 80
    overall.viewHeight = 80

    block.appendEntity([content, overall])
    acdbRestorePaperSpaceOverallViewportIds(block)

    expect(overall.number).toBe(1)
    expect(content.number).toBe(2)
  })
})
