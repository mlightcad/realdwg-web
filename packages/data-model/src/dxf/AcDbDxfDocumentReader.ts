import {
  ACCM_DEFAULT_UI_YIELD_BUDGET_MS,
  AcCmUiYieldGate,
  accmYieldToUi
} from '@mlightcad/common'
import { AcGePoint3d } from '@mlightcad/geometry-engine'

import { AcDbDxfFiler } from '../base/AcDbDxfFiler.js'
import type { AcDbObjectId } from '../base/AcDbObject.js'
import {
  AcDbBlockTableRecord,
  AcDbBlockTableRecordFlag
} from '../database/AcDbBlockTableRecord.js'
import type { AcDbClass } from '../database/AcDbClass.js'
import type { AcDbDatabase } from '../database/AcDbDatabase.js'
import { AcDbDimStyleTableRecord } from '../database/AcDbDimStyleTableRecord.js'
import { AcDbLayerTableRecord } from '../database/AcDbLayerTableRecord.js'
import { AcDbLinetypeTableRecord } from '../database/AcDbLinetypeTableRecord.js'
import { AcDbRegAppTableRecord } from '../database/AcDbRegAppTableRecord.js'
import { AcDbTextStyleTableRecord } from '../database/AcDbTextStyleTableRecord.js'
import { AcDbUcsTableRecord } from '../database/AcDbUcsTableRecord.js'
import { AcDbViewportTableRecord } from '../database/AcDbViewportTableRecord.js'
import { AcDbViewTableRecord } from '../database/AcDbViewTableRecord.js'
import { AcDbModelerGeometry } from '../entity/AcDb3dSolid.js'
import { AcDbAttribute } from '../entity/AcDbAttribute.js'
import { AcDbBlockReference } from '../entity/AcDbBlockReference.js'
import type { AcDbEntity } from '../entity/AcDbEntity.js'
import { AcDbUnknownEntity } from '../entity/AcDbUnknownEntity.js'
import { acdbCombineDxfBinaryChunks } from '../misc/proxyGraphic/index.js'
import {
  acdbDxfInAcdsData,
  acdbNormalizeDxfHandle
} from './AcDbDxfAcdsDataReader.js'
import { acdbDxfInEntity } from './AcDbDxfEntityFactory.js'
import { acdbDxfInHeader } from './AcDbDxfHeaderReader.js'
import { AcDbDxfObjectsReader } from './AcDbDxfObjectsReader.js'

export interface AcDbDxfDocumentReaderOptions {
  /**
   * How often to check parse progress / UI yield while streaming entities
   * (entity count). Actual yields are time-budgeted via {@link yieldBudgetMs}.
   */
  entityBatchSize?: number
  /**
   * Minimum wall time between cooperative UI yields during parse.
   * Defaults to {@link ACCM_DEFAULT_UI_YIELD_BUDGET_MS}.
   */
  yieldBudgetMs?: number
  /**
   * Called with approximate parse completion in `[0, 1]` based on byte
   * offset. Used by the native converter to emit mid-PARSE progress.
   */
  onProgress?: (ratio: number) => void | Promise<void>
  /** Total DXF byte length for {@link onProgress}. */
  totalBytes?: number
}

export interface AcDbDxfDocumentReaderResult {
  /**
   * Entities without a native class. They are kept as
   * {@link AcDbUnknownEntity} and written back verbatim.
   */
  unknownEntityCount: number
  /** OBJECTS-section records kept verbatim (no native reader yet). */
  unknownObjectCount: number
}

/**
 * Single-pass streaming DXF document reader.
 *
 * Walks HEADER → CLASSES → TABLES → BLOCKS → ENTITIES → OBJECTS in file
 * order and writes directly into {@link AcDbDatabase}. Does not buffer the
 * whole file as tag groups.
 */
export class AcDbDxfDocumentReader {
  private _unknownEntityCount = 0
  private _unknownObjectCount = 0
  /** ATTRIB entities waiting for their owning INSERT (keyed by INSERT objectId). */
  private readonly _attributeMap = new Map<AcDbObjectId, AcDbAttribute[]>()
  private readonly _acdsByHandle = new Map<string, Uint8Array>()
  /**
   * INSERT whose ATTRIB sequence may follow. ATTRIBs between an INSERT and
   * its SEQEND belong to it structurally (DXF R12 files carry no 330 owner
   * handles), as ezdxf and ODA link them.
   */
  private _openInsert?: AcDbBlockReference
  private readonly _yieldGate: AcCmUiYieldGate

  constructor(
    private readonly _db: AcDbDatabase,
    private readonly _options: AcDbDxfDocumentReaderOptions = {}
  ) {
    this._yieldGate = new AcCmUiYieldGate(
      this._options.yieldBudgetMs ?? ACCM_DEFAULT_UI_YIELD_BUDGET_MS
    )
  }

  get unknownEntityCount() {
    return this._unknownEntityCount
  }

  get unknownObjectCount() {
    return this._unknownObjectCount
  }

  async read(filer: AcDbDxfFiler): Promise<AcDbDxfDocumentReaderResult> {
    this._unknownEntityCount = 0
    this._unknownObjectCount = 0
    this._attributeMap.clear()
    this._acdsByHandle.clear()
    this._openInsert = undefined
    filer.database = this._db

    while (!filer.atEof) {
      const item = filer.readItem()
      if (!item) break
      if (Number(item.code) !== 0) continue

      const name = String(item.value).toUpperCase()
      if (name === 'EOF') break
      if (name === 'SECTION') {
        const sectionName = this.readSectionName(filer)
        await this.readSection(filer, sectionName)
        continue
      }
    }

    this.flushRemainingAttributes()
    this.applyAcdsDataToModelerGeometry()

    return {
      unknownEntityCount: this._unknownEntityCount,
      unknownObjectCount: this._unknownObjectCount
    }
  }

  private readSectionName(filer: AcDbDxfFiler): string {
    const item = filer.readItem()
    if (item && Number(item.code) === 2) {
      return String(item.value).toUpperCase()
    }
    if (item) filer.pushBackItem(item)
    return ''
  }

  private async readSection(filer: AcDbDxfFiler, section: string) {
    switch (section) {
      case 'HEADER':
        acdbDxfInHeader(filer, this._db)
        await this.reportParseProgress(filer)
        break
      case 'CLASSES':
        this.readClassesSection(filer)
        await this.reportParseProgress(filer)
        break
      case 'TABLES':
        this.readTablesSection(filer)
        await this.reportParseProgress(filer)
        break
      case 'BLOCKS':
        await this.readBlocksSection(filer)
        await this.reportParseProgress(filer)
        break
      case 'ENTITIES':
        await this.readEntitiesSection(filer)
        await this.reportParseProgress(filer)
        break
      case 'OBJECTS':
        {
          const objectsReader = new AcDbDxfObjectsReader(this._db)
          objectsReader.read(filer)
          this._unknownObjectCount += objectsReader.unknownObjectCount
        }
        await this.reportParseProgress(filer)
        break
      case 'ACDSDATA':
        for (const [handle, bytes] of Object.entries(
          acdbDxfInAcdsData(filer).byOwnerHandle
        )) {
          this._acdsByHandle.set(handle, bytes)
        }
        await this.reportParseProgress(filer)
        break
      case 'THUMBNAILIMAGE':
        this.readThumbnailImageSection(filer)
        await this.reportParseProgress(filer)
        break
      default:
        this.skipUntilEndSec(filer)
        await this.reportParseProgress(filer)
        break
    }
  }

  /**
   * Attaches ACDSDATA `ASM_Data` SAB payloads to matching 3DSOLID and REGION
   * entities (keyed by entity handle / group 5).
   *
   * Modern DXF files often store modeler geometry only in ACDSDATA rather than
   * inline encrypted SAT groups 1/3.
   */
  private applyAcdsDataToModelerGeometry(): void {
    if (this._acdsByHandle.size === 0) return
    for (const btr of this._db.tables.blockTable.newIterator()) {
      for (const entity of btr.newIterator()) {
        if (entity instanceof AcDbModelerGeometry) {
          const bytes = this._acdsByHandle.get(
            acdbNormalizeDxfHandle(entity.objectId)
          )
          if (bytes) entity.setSabBytes(bytes)
        }
      }
    }
    this._acdsByHandle.clear()
  }

  private readThumbnailImageSection(filer: AcDbDxfFiler) {
    let expectedLength = 0
    const dataChunks: Array<string | Uint8Array> = []
    while (!filer.atEof) {
      const item = filer.readItem()
      if (!item) break
      if (Number(item.code) === 0) {
        const name = String(item.value).toUpperCase()
        if (name === 'ENDSEC') break
        // Unexpected — push back and stop
        filer.pushBackItem(item)
        break
      }
      if (Number(item.code) === 90) {
        expectedLength = Number(item.value) || 0
      } else if (Number(item.code) === 310) {
        // ASCII readers may leave hex as string; typed binary pairs yield Uint8Array.
        if (item.value instanceof Uint8Array) {
          dataChunks.push(item.value)
        } else {
          dataChunks.push(String(item.value))
        }
      }
    }
    if (dataChunks.length === 0) return
    const bytes = acdbCombineDxfBinaryChunks(dataChunks)
    if (!bytes || bytes.length === 0) return
    this._db.thumbnailImage =
      expectedLength > 0 && bytes.length > expectedLength
        ? bytes.subarray(0, expectedLength)
        : bytes
  }

  private readClassesSection(filer: AcDbDxfFiler) {
    const classes: AcDbClass[] = []

    while (!filer.atEof) {
      const item = filer.peekItem()
      if (!item) break
      if (Number(item.code) !== 0) {
        filer.readItem()
        continue
      }

      const name = String(item.value).toUpperCase()
      if (name === 'ENDSEC') {
        filer.readItem()
        break
      }
      if (name === 'CLASS') {
        filer.readItem()
        const dxfClass = this.readClassRecord(filer)
        if (dxfClass.name || dxfClass.cppClassName) {
          classes.push(dxfClass)
        }
        continue
      }

      filer.readItem()
      filer.skipToEndOfObject()
    }

    if (classes.length > 0) {
      this._db.classes = classes
    }
  }

  private readClassRecord(filer: AcDbDxfFiler): AcDbClass {
    const result: AcDbClass = {
      name: '',
      cppClassName: '',
      appName: '',
      proxyFlag: 0,
      instanceCount: 0,
      wasProxy: false,
      isEntity: false
    }

    while (!filer.atEndOfObject && !filer.atEof) {
      const item = filer.readItem()
      if (!item) break
      const code = Number(item.code)
      switch (code) {
        case 1:
          result.name = String(item.value)
          break
        case 2:
          result.cppClassName = String(item.value)
          break
        case 3:
          result.appName = String(item.value)
          break
        case 90:
          result.proxyFlag = Number(item.value)
          break
        case 91:
          result.instanceCount = Number(item.value)
          break
        case 280:
          result.wasProxy = Number(item.value) !== 0
          break
        case 281:
          result.isEntity = Number(item.value) !== 0
          break
        default:
          // Tolerate unknown CLASS fields without ending early on soft codes.
          break
      }
    }

    return result
  }

  private readTablesSection(filer: AcDbDxfFiler) {
    while (!filer.atEof) {
      const item = filer.peekItem()
      if (!item) break
      if (Number(item.code) !== 0) {
        filer.readItem()
        continue
      }

      const name = String(item.value).toUpperCase()
      if (name === 'ENDSEC') {
        filer.readItem()
        break
      }
      if (name === 'TABLE') {
        filer.readItem()
        const tableName = this.readTableName(filer)
        this.readTable(filer, tableName)
        continue
      }

      // Unexpected — skip object
      filer.readItem()
      filer.skipToEndOfObject()
    }

    this.resolveDimStyleHandles()
    this._db.ensureTextStyleDefaults()
  }

  /**
   * DIMSTYLE groups 340–347 are handles (text style / arrow block / linetype
   * records), but {@link AcDbDimStyleTableRecord} stores names. BLOCK_RECORD
   * follows DIMSTYLE in the TABLES section, so resolve once the section is read.
   * Handles that resolve to nothing fall back to the defaults.
   */
  private resolveDimStyleHandles() {
    const { textStyleTable, blockTable, dimStyleTable, linetypeTable } =
      this._db.tables
    const resolve = (
      value: string,
      table: typeof textStyleTable | typeof blockTable | typeof linetypeTable
    ): string | undefined => {
      if (!value || table.getAt(value)) return undefined
      const record = table.getIdAt(value)
      if (record) return record.name
      // An unresolvable hex value is a dangling handle, not a record name.
      return /^[0-9A-F]+$/i.test(value) ? '' : undefined
    }
    for (const dimStyle of dimStyleTable.newIterator()) {
      const textStyle = resolve(dimStyle.dimtxsty, textStyleTable)
      if (textStyle != null) {
        dimStyle.dimtxsty =
          textStyle ||
          AcDbDimStyleTableRecord.DEFAULT_DIM_VALUES.dimtxsty ||
          ''
      }
      const ldrblk = resolve(dimStyle.dimldrblk, blockTable)
      if (ldrblk != null) dimStyle.dimldrblk = ldrblk
      const blk = resolve(dimStyle.dimblk, blockTable)
      if (blk != null) dimStyle.dimblk = blk
      const blk1 = resolve(dimStyle.dimblk1, blockTable)
      if (blk1 != null) dimStyle.dimblk1 = blk1
      const blk2 = resolve(dimStyle.dimblk2, blockTable)
      if (blk2 != null) dimStyle.dimblk2 = blk2
      const ltype = resolve(dimStyle.dimltype, linetypeTable)
      if (ltype != null) dimStyle.dimltype = ltype
      const ltex1 = resolve(dimStyle.dimltex1, linetypeTable)
      if (ltex1 != null) dimStyle.dimltex1 = ltex1
      const ltex2 = resolve(dimStyle.dimltex2, linetypeTable)
      if (ltex2 != null) dimStyle.dimltex2 = ltex2
    }
  }

  private readTableName(filer: AcDbDxfFiler): string {
    while (!filer.atEof) {
      const item = filer.peekItem()
      if (!item) return ''
      const code = Number(item.code)
      if (code === 0) return ''
      filer.readItem()
      if (code === 2) return String(item.value).toUpperCase()
    }
    return ''
  }

  private readTable(filer: AcDbDxfFiler, tableName: string) {
    switch (tableName) {
      case 'LAYER':
        this.readNamedTable(filer, 'LAYER', () => new AcDbLayerTableRecord(), r => {
          if (r.name) this._db.tables.layerTable.add(r)
        })
        break
      case 'LTYPE':
        this.readNamedTable(
          filer,
          'LTYPE',
          () => new AcDbLinetypeTableRecord(),
          r => {
            if (r.name) this._db.tables.linetypeTable.add(r)
          }
        )
        break
      case 'STYLE':
        this.readNamedTable(
          filer,
          'STYLE',
          () => new AcDbTextStyleTableRecord(),
          r => {
            // Shape-file STYLE entries often have an empty name.
            this._db.tables.textStyleTable.add(r)
          }
        )
        break
      case 'DIMSTYLE':
        this.readNamedTable(
          filer,
          'DIMSTYLE',
          () =>
            new AcDbDimStyleTableRecord({
              ...AcDbDimStyleTableRecord.DXF_INITIAL_DIM_VALUES
            }),
          r => {
            if (r.name) this._db.tables.dimStyleTable.add(r)
          }
        )
        break
      case 'VPORT':
        this.readNamedTable(
          filer,
          'VPORT',
          () => new AcDbViewportTableRecord(),
          r => {
            if (r.name) this._db.tables.viewportTable.add(r)
          }
        )
        break
      case 'APPID':
        this.readNamedTable(
          filer,
          'APPID',
          () => new AcDbRegAppTableRecord(),
          r => {
            if (r.name) this._db.tables.appIdTable.add(r)
          }
        )
        break
      case 'VIEW':
        this.readNamedTable(
          filer,
          'VIEW',
          () => new AcDbViewTableRecord(),
          r => {
            if (r.name) this._db.tables.viewTable.add(r)
          }
        )
        break
      case 'UCS':
        this.readNamedTable(
          filer,
          'UCS',
          () => new AcDbUcsTableRecord(),
          r => {
            if (r.name) this._db.tables.ucsTable.add(r)
          }
        )
        break
      case 'BLOCK_RECORD':
        this.readBlockRecordTable(filer)
        break
      default:
        this.skipUntilEndTab(filer)
        break
    }
  }

  private readNamedTable<T extends { dxfIn(filer: AcDbDxfFiler): unknown }>(
    filer: AcDbDxfFiler,
    recordType: string,
    create: () => T,
    add: (record: T) => void
  ) {
    while (!filer.atEof) {
      const item = filer.peekItem()
      if (!item) break
      if (Number(item.code) !== 0) {
        filer.readItem()
        continue
      }

      const name = String(item.value).toUpperCase()
      if (name === 'ENDTAB') {
        filer.readItem()
        break
      }
      if (name === 'ENDSEC') {
        break
      }
      if (name === recordType) {
        filer.readItem()
        const record = create()
        record.dxfIn(filer)
        add(record)
        continue
      }

      filer.readItem()
      filer.skipToEndOfObject()
    }
  }

  private readBlockRecordTable(filer: AcDbDxfFiler) {
    let cleared = false

    while (!filer.atEof) {
      const item = filer.peekItem()
      if (!item) break
      if (Number(item.code) !== 0) {
        filer.readItem()
        continue
      }

      const name = String(item.value).toUpperCase()
      if (name === 'ENDTAB') {
        filer.readItem()
        break
      }
      if (name === 'ENDSEC') {
        break
      }
      if (name === 'BLOCK_RECORD') {
        filer.readItem()
        if (!cleared) {
          this._db.tables.blockTable.removeAll()
          cleared = true
        }
        const record = new AcDbBlockTableRecord()
        record.dxfIn(filer)
        if (record.name) {
          this._db.tables.blockTable.add(record)
        }
        continue
      }

      filer.readItem()
      filer.skipToEndOfObject()
    }
  }

  private skipUntilEndTab(filer: AcDbDxfFiler) {
    while (!filer.atEof) {
      const item = filer.readItem()
      if (!item) break
      if (
        Number(item.code) === 0 &&
        String(item.value).toUpperCase() === 'ENDTAB'
      ) {
        break
      }
    }
  }

  private async readBlocksSection(filer: AcDbDxfFiler) {
    const batchSize = Math.max(1, this._options.entityBatchSize ?? 200)
    let sinceYield = 0

    while (!filer.atEof) {
      const item = filer.peekItem()
      if (!item) break
      if (Number(item.code) !== 0) {
        filer.readItem()
        continue
      }

      const name = String(item.value).toUpperCase()
      if (name === 'ENDSEC') {
        filer.readItem()
        break
      }
      if (name === 'BLOCK') {
        filer.readItem()
        const yielded = await this.readBlockDefinition(
          filer,
          batchSize,
          sinceYield
        )
        sinceYield = yielded
        continue
      }

      filer.readItem()
      filer.skipToEndOfObject()
    }
  }

  /**
   * Reads one BLOCK … ENDBLK definition: sync BTR metadata, then stream entities.
   * @returns Updated sinceYield counter for batching.
   */
  private async readBlockDefinition(
    filer: AcDbDxfFiler,
    batchSize: number,
    sinceYield: number
  ): Promise<number> {
    const header = this.readBlockBeginFields(filer)
    const btr = this.ensureBlockTableRecord(header)
    let hasEntities = false
    this._openInsert = undefined

    while (!filer.atEof) {
      const item = filer.peekItem()
      if (!item) break
      if (Number(item.code) !== 0) {
        filer.readItem()
        continue
      }

      const typeName = String(item.value).toUpperCase()
      if (typeName === 'ENDBLK') {
        filer.readItem()
        filer.skipToEndOfObject()
        break
      }
      if (typeName === 'ENDSEC') {
        break
      }

      hasEntities = true
      filer.readItem()
      // SEQEND closes INSERT+ATTRIB / POLYLINE vertex streams — not an entity.
      if (this.consumeSeqend(filer, typeName)) {
        this._openInsert = undefined
        sinceYield += 1
        if (sinceYield >= batchSize) {
          sinceYield = 0
          await this.yieldAndReportProgress(filer)
        }
        continue
      }
      // POLYLINE/DIMENSION composites are handled inside acdbDxfInEntity.
      const entity = acdbDxfInEntity(filer, typeName)
      if (entity) {
        this.countUnknownEntity(entity)
        // *Model_Space and the active *Paper_Space live in ENTITIES.
        // Inactive *Paper_SpaceN layouts keep their entities in the block.
        if (this.shouldAcceptBlockEntity(btr)) {
          this.acceptEntity(entity, btr)
        } else {
          this._openInsert = undefined
        }
      } else {
        this._openInsert = undefined
        filer.skipToEndOfObject()
      }

      sinceYield += 1
      if (sinceYield >= batchSize) {
        sinceYield = 0
        await this.yieldAndReportProgress(filer)
      }
    }

    // Some files only carry the xref path without flag bits. Group 1 of an
    // ordinary block may hold other text (or the file it was inserted from),
    // so the path alone counts only when the block is empty. Names starting
    // with '*' are anonymous or layout blocks, which are never xrefs (and
    // *Model_Space / *Paper_Space are always empty here).
    if (
      !hasEntities &&
      !btr.isXref &&
      !btr.name.startsWith('*') &&
      /\.(dwg|dxf)$/i.test(header.pathName.trim())
    ) {
      btr.flags |= AcDbBlockTableRecordFlag.Xref
    }

    // BLOCK group 71 bit 0 marks an unloaded xref (ObjectARX isUnloaded).
    // Ignore it for ordinary blocks, matching AutoCAD and LibreDWG.
    const isUnloaded = header.unloaded && btr.isXref
    if (btr.isUnloaded !== isUnloaded) {
      btr.isUnloaded = isUnloaded
    }

    return sinceYield
  }

  /**
   * Block definitions may own entities. `*Model_Space` and the active
   * `*Paper_Space` layout are streamed from the ENTITIES section. Inactive
   * layouts (`*Paper_Space0`, `*Paper_Space1`, …) keep their entities in the
   * block (ezdxf and some CAD writers); those must be read here.
   *
   * @see https://ezdxf.readthedocs.io/en/stable/dxfinternals/filestructure.html
   */
  private shouldAcceptBlockEntity(btr: AcDbBlockTableRecord): boolean {
    if (btr.isModelSapce) return false
    if (AcDbDxfDocumentReader.isActivePaperSpaceName(btr.name)) return false
    return true
  }

  /**
   * The active paper-space layout's internal block name is exactly
   * `*Paper_Space`. Numbered names are inactive layouts.
   */
  private static isActivePaperSpaceName(name: string): boolean {
    return (
      name.toLowerCase() ===
      AcDbBlockTableRecord.PAPER_SPACE_NAME_PREFIX.toLowerCase()
    )
  }

  /** Consume a SEQEND object after its `(0, SEQEND)` pair was already read. */
  private consumeSeqend(filer: AcDbDxfFiler, typeName: string): boolean {
    if (typeName !== 'SEQEND') return false
    filer.skipToEndOfObject()
    return true
  }

  private readBlockBeginFields(filer: AcDbDxfFiler): {
    name: string
    flags: number
    unloaded: boolean
    origin: AcGePoint3d
    pathName: string
    comments: string
    objectId?: string
    ownerId?: string
  } {
    const origin = new AcGePoint3d()
    let name = ''
    let flags = 0
    let unloaded = false
    let pathName = ''
    let comments = ''
    let objectId: string | undefined
    let ownerId: string | undefined

    while (!filer.atEndOfObject && !filer.atEof && !filer.atExtendedData) {
      const item = filer.readItem()
      if (!item) break
      const code = Number(item.code)
      if (code === 100) {
        // Consume AcDbEntity / AcDbBlockBegin markers; continue fields after.
        continue
      }
      const n = Number(item.value)
      switch (code) {
        case 5:
          objectId = String(item.value)
          break
        case 330:
          ownerId = String(item.value)
          break
        case 2:
        case 3:
          if (!name) name = String(item.value)
          break
        case 70:
          flags = n
          break
        case 71:
          unloaded = (n & 1) !== 0
          break
        case 10:
          origin.x = n
          break
        case 20:
          origin.y = n
          break
        case 30:
          origin.z = n
          break
        case 1:
          pathName = String(item.value)
          break
        case 4:
          comments = String(item.value)
          break
        case 8:
        case 67:
        case 410:
          // Entity common fields on BLOCK — ignore for BTR metadata.
          break
        default:
          // Unknown BLOCK begin field — keep scanning until end of object.
          break
      }
    }

    return {
      name,
      flags,
      unloaded,
      origin,
      pathName,
      comments,
      objectId,
      ownerId
    }
  }

  private ensureBlockTableRecord(header: {
    name: string
    flags: number
    origin: AcGePoint3d
    pathName: string
    comments: string
    objectId?: string
    ownerId?: string
  }): AcDbBlockTableRecord {
    let btr = header.name
      ? this._db.tables.blockTable.getAt(header.name)
      : undefined

    if (!btr) {
      btr = new AcDbBlockTableRecord()
      btr.name = header.name || '*UNKNOWN'
      if (header.objectId) {
        btr.objectId = header.objectId
      }
      this._db.tables.blockTable.add(btr)
    }

    btr.origin.copy(header.origin)
    if (header.comments) btr.comments = header.comments
    if (header.pathName) btr.pathName = header.pathName
    btr.flags = AcDbBlockTableRecord.sanitizeImportedFlags(header.flags)
    return btr
  }

  private async readEntitiesSection(filer: AcDbDxfFiler) {
    const batchSize = Math.max(1, this._options.entityBatchSize ?? 200)
    let sinceYield = 0
    const modelSpace = this._db.tables.blockTable.modelSpace
    this._openInsert = undefined

    while (!filer.atEof) {
      const item = filer.peekItem()
      if (!item) break
      if (Number(item.code) !== 0) {
        filer.readItem()
        continue
      }

      const name = String(item.value).toUpperCase()
      if (name === 'ENDSEC') {
        filer.readItem()
        break
      }

      filer.readItem()
      // SEQEND closes INSERT+ATTRIB / POLYLINE vertex streams — not an entity.
      if (this.consumeSeqend(filer, name)) {
        this._openInsert = undefined
        sinceYield += 1
        if (sinceYield >= batchSize) {
          sinceYield = 0
          await this.yieldAndReportProgress(filer)
        }
        continue
      }
      // POLYLINE/DIMENSION composites are handled inside acdbDxfInEntity.
      const entity = acdbDxfInEntity(filer, name)
      if (entity) {
        this.countUnknownEntity(entity)
        this.acceptEntity(entity, this.resolveEntityOwner(entity, modelSpace))
      } else {
        this._openInsert = undefined
        filer.skipToEndOfObject()
      }

      sinceYield += 1
      if (sinceYield >= batchSize) {
        sinceYield = 0
        await this.yieldAndReportProgress(filer)
      }
    }
  }

  /**
   * Chooses model vs paper space BTR for an ENTITIES-section entity.
   * Prefers ownerId (330) when it names a space BTR; falls back to DXF group 67.
   */
  private resolveEntityOwner(
    entity: AcDbEntity,
    modelSpace: AcDbBlockTableRecord
  ): AcDbBlockTableRecord {
    const ownerId = entity.getAttrWithoutException('ownerId')
    if (ownerId) {
      const owner = this._db.tables.blockTable.getIdAt(ownerId)
      if (owner && (owner.isModelSapce || owner.isPaperSapce)) {
        return owner
      }
    }
    if (entity.dxfPaperSpace) {
      const paper = this._db.tables.blockTable.getAt(
        AcDbBlockTableRecord.PAPER_SPACE_NAME_PREFIX
      )
      if (paper) return paper
    }
    return modelSpace
  }

  /**
   * Appends an entity (or links ATTRIB → INSERT).
   */
  private acceptEntity(
    entity: AcDbEntity,
    owner: AcDbBlockTableRecord
  ): void {
    if (entity instanceof AcDbAttribute) {
      const insert = this._openInsert
      if (insert) {
        insert.appendAttributes(entity)
        return
      }
      this.linkOrDeferAttribute(entity, owner)
      return
    }

    owner.appendEntity(entity)
    this._openInsert =
      entity instanceof AcDbBlockReference ? entity : undefined

    if (entity instanceof AcDbBlockReference) {
      const pending = this._attributeMap.get(entity.objectId)
      if (pending && pending.length > 0) {
        for (const attrib of pending) {
          entity.appendAttributes(attrib)
        }
        this._attributeMap.delete(entity.objectId)
      }
    }
  }

  private countUnknownEntity(entity: AcDbEntity) {
    if (entity instanceof AcDbUnknownEntity) {
      this._unknownEntityCount += 1
    }
  }

  private linkOrDeferAttribute(
    attrib: AcDbAttribute,
    ownerBtr: AcDbBlockTableRecord
  ): void {
    const insertId = attrib.getAttrWithoutException('ownerId')
    if (!insertId || insertId === '0') return

    const insert =
      (ownerBtr.getIdAt(insertId) as AcDbBlockReference | undefined) ??
      (this._db.tables.blockTable.getEntityById(insertId) as
        | AcDbBlockReference
        | undefined)

    if (insert instanceof AcDbBlockReference) {
      insert.appendAttributes(attrib)
      return
    }

    let list = this._attributeMap.get(insertId)
    if (!list) {
      list = []
      this._attributeMap.set(insertId, list)
    }
    list.push(attrib)
  }

  private flushRemainingAttributes(): void {
    for (const [insertId, attribs] of this._attributeMap) {
      const insert = this._db.tables.blockTable.getEntityById(insertId)
      if (insert instanceof AcDbBlockReference) {
        for (const attrib of attribs) {
          insert.appendAttributes(attrib)
        }
      }
    }
    this._attributeMap.clear()
  }

  private skipUntilEndSec(filer: AcDbDxfFiler) {
    while (!filer.atEof) {
      const item = filer.readItem()
      if (!item) break
      if (
        Number(item.code) === 0 &&
        String(item.value).toUpperCase() === 'ENDSEC'
      ) {
        break
      }
    }
  }

  private async reportParseProgress(filer: AcDbDxfFiler) {
    const { onProgress, totalBytes } = this._options
    if (!onProgress || !totalBytes || totalBytes <= 0) return
    const ratio = Math.min(1, Math.max(0, filer.position().byteOffset / totalBytes))
    await onProgress(ratio)
  }

  private async yieldAndReportProgress(filer: AcDbDxfFiler) {
    await this.reportParseProgress(filer)
    // Progress may fire every batch; UI yield is time-budgeted so large DXFs
    // are not dominated by per-batch requestAnimationFrame waits.
    await this._yieldGate.maybeYield(accmYieldToUi)
  }
}
