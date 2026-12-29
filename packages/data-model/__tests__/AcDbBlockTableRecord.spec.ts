import { AcGePoint3d } from '@mlightcad/geometry-engine'
import { AcDbBlockTableRecord, AcDbBlockTableRecordFlag } from '../src/database/AcDbBlockTableRecord'
import { AcDbDatabase } from '../src/database/AcDbDatabase'
import { AcDbLine } from '../src/entity/AcDbLine'
import { expectDetachedClone } from '../test-utils/cloneTestUtils'

describe('AcDbBlockTableRecord', () => {
  it('creates a detached clone with a new objectId', () => {
    expectDetachedClone(() => new AcDbBlockTableRecord())
  })

  it('notifies entityAppended for user blocks only when they are the current space', () => {
    const db = new AcDbDatabase()
    const block = new AcDbBlockTableRecord()
    block.name = 'DEF'
    db.tables.blockTable.add(block)

    let appendCount = 0
    db.events.entityAppended.addEventListener(() => {
      appendCount++
    })

    block.appendEntity(new AcDbLine(new AcGePoint3d(0, 0, 0), new AcGePoint3d(1, 0, 0)))
    expect(appendCount).toBe(0)

    db.currentSpaceId = block.objectId
    block.appendEntity(new AcDbLine(new AcGePoint3d(0, 1, 0), new AcGePoint3d(1, 1, 0)))
    expect(appendCount).toBe(1)
  })

  it('detects unresolved xrefs from flags and empty content', () => {
    const xref = new AcDbBlockTableRecord()
    xref.name = 'BASE'
    xref.flags = AcDbBlockTableRecordFlag.Xref
    xref.pathName = 'C:\\drawings\\base.dwg'
    expect(xref.isXref).toBe(true)
    expect(xref.isOverlayReference).toBe(false)
    expect(xref.isUnresolvedXref).toBe(true)

    const overlay = new AcDbBlockTableRecord()
    overlay.flags =
      AcDbBlockTableRecordFlag.XrefOverlay | AcDbBlockTableRecordFlag.Resolved
    expect(overlay.isXref).toBe(true)
    expect(overlay.isOverlayReference).toBe(true)
    expect(overlay.isUnresolvedXref).toBe(false)
  })

  it('strips AutoCAD-internal Resolved/Referenced bits on import', () => {
    // AutoCAD often writes 36 (Xref|Resolved) for attached xrefs whose geometry
    // is not present in the host file.
    const sanitized = AcDbBlockTableRecord.sanitizeImportedFlags(
      AcDbBlockTableRecordFlag.Xref | AcDbBlockTableRecordFlag.Resolved
    )
    expect(sanitized).toBe(AcDbBlockTableRecordFlag.Xref)

    const xref = new AcDbBlockTableRecord()
    xref.flags = sanitized
    xref.pathName = '.\\xref1.dwg'
    expect(xref.isUnresolvedXref).toBe(true)

    expect(
      AcDbBlockTableRecord.sanitizeImportedFlags(
        AcDbBlockTableRecordFlag.Xref |
          AcDbBlockTableRecordFlag.Resolved |
          AcDbBlockTableRecordFlag.Referenced
      )
    ).toBe(AcDbBlockTableRecordFlag.Xref)
  })

  it('reports isUnloaded only for xref block table records', () => {
    const xref = new AcDbBlockTableRecord()
    xref.flags = AcDbBlockTableRecordFlag.Xref
    xref.isUnloaded = true
    expect(xref.isUnloaded).toBe(true)

    // Like ObjectARX AcDbBlockTableRecord::isUnloaded(), ordinary blocks are
    // never unloaded xrefs.
    const ordinary = new AcDbBlockTableRecord()
    ordinary.isUnloaded = true
    expect(ordinary.isUnloaded).toBe(false)
  })
})
