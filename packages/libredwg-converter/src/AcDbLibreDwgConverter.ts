import {
  AcCmColor,
  AcDbBatchProcessing,
  AcDbBlockScaling,
  AcDbBlockTableRecord,
  AcDbConversionProgressCallback,
  acdbCreateWorkerApi,
  AcDbDatabase,
  AcDbDatabaseConverter,
  AcDbDatabaseConverterConfig,
  AcDbDictionary,
  AcDbDictionaryVar,
  AcDbDimStyleTableRecord,
  AcDbDimStyleTableRecordAttrs,
  AcDbDimTextHorizontal,
  AcDbDimTextVertical,
  AcDbDimVerticalJustification,
  AcDbDimZeroSuppression,
  AcDbDimZeroSuppressionAngular,
  AcDbDwgVersion,
  AcDbEntity,
  AcDbGroup,
  acdbHexStringsToBytes,
  acdbImportDynBlockMetadata,
  AcDbLayerFilterPersistSource,
  AcDbLayerTableRecord,
  AcDbLayout,
  AcDbLinetypeTableRecord,
  AcDbLinetypeTableRecordAttrs,
  acdbNormalizeDimStyleColorNumber,
  acdbNormalizeExtensionDictionaryId,
  AcDbObject,
  AcDbOpenDatabaseError,
  AcDbParsingTaskResult,
  AcDbPlotPaperUnits,
  AcDbPlotRotation,
  AcDbPlotShadePlotResLevel,
  AcDbPlotShadePlotType,
  AcDbPlotStdScaleType,
  AcDbPlotType,
  AcDbRasterImageDef,
  acdbReadLayerFilterTree,
  acdbRestorePaperSpaceOverallViewportIds,
  AcDbSortentsTable,
  AcDbSymbolTableRecord,
  AcDbTextStyleTableRecord,
  AcDbTextStyleTableRecordAttrs,
  AcDbViewportTableRecord,
  AcGePoint2d,
  AcGiDefaultLightingType,
  AcGiLineWeight,
  AcGiOrthographicType,
  AcGiRenderMode,
  ByLayer,
  DEFAULT_MLEADER_STYLE,
  DEFAULT_TEXT_STYLE,
  VPORT_FALLBACK_CENTER_2D,
  VPORT_FALLBACK_LLC,
  VPORT_FALLBACK_URC,
  VPORT_FALLBACK_VIEW_DIR,
  VPORT_FALLBACK_VIEW_TARGET
} from '@mlightcad/data-model'
import {
  DwgCommonObject,
  DwgCommonTableEntry,
  DwgDatabase,
  DwgEntity,
  DwgGroupObject,
  DwgLayoutObject,
  DwgMTextObjectContextDataObject,
  DwgSortentsTableObject
} from '@mlightcad/libredwg-web'

import { AcDbEntityConverter } from './AcDbEntitiyConverter.js'
import {
  convertLibreDwgAssocObjects,
  linkLibreDwgAssocNetworkDictionary,
  linkLibreDwgAssocReactors
} from './AcDbLibreDwgAssocConverter.js'
import {
  AcDbObjectConverter,
  type LibreDwgDictionaryVarObject,
  type LibreDwgDimensionObjectContextDataObject,
  type LibreDwgHatchScaleContextDataObject,
  type LibreDwgMLeaderObjectContextDataObject
} from './AcDbObjectConverter.js'

const MODEL_SPACE = '*MODEL_SPACE'

/**
 * Database converter for DWG/DXF files based on
 * [libredwg-web](https://github.com/mlightcad/libredwg-web).
 * DXF import requires libredwg-web ≥ 0.8.6 (WASM built with DXF read enabled).
 */
export class AcDbLibreDwgConverter extends AcDbDatabaseConverter<DwgDatabase> {
  private readonly pendingBlockEntities: Array<{
    entities: DwgEntity[]
    block: AcDbBlockTableRecord
    isPaperSpace: boolean
  }> = []

  constructor(config: AcDbDatabaseConverterConfig = {}) {
    super(config)
    this.config.useWorker = true
    if (!this.config.parserWorkerUrl) {
      this.config.parserWorkerUrl = '/assets/libredwg-parser-worker.js'
    }
  }

  protected async parse(data: ArrayBuffer, timeout?: number) {
    const effectiveConfig = this.config
    const resolvedTimeout = this.getParserWorkerTimeout(data, timeout)

    if (effectiveConfig.useWorker && effectiveConfig.parserWorkerUrl) {
      const api = acdbCreateWorkerApi({
        workerUrl: effectiveConfig.parserWorkerUrl,
        timeout: resolvedTimeout,
        // One concurrent worker needed for parser
        maxConcurrentWorkers: 1
      })
      const result = await api.execute<
        ArrayBuffer,
        AcDbParsingTaskResult<DwgDatabase>
      >(data)
      // Release worker
      api.destroy()
      AcDbOpenDatabaseError.throwOnWorkerParseFailure(result)
      return result.data!
    } else {
      throw new Error('dwg converter can run in web worker only!')
    }
  }

  protected processLineTypes(model: DwgDatabase, db: AcDbDatabase) {
    const lineTypes = model.tables.LTYPE.entries
    lineTypes.forEach(item => {
      const attrs: AcDbLinetypeTableRecordAttrs = {
        name: item.name,
        description: item.description,
        standardFlag: item.standardFlag,
        totalPatternLength: item.totalPatternLength,
        pattern: item.pattern
      }
      const record = new AcDbLinetypeTableRecord(attrs)
      this.processCommonTableEntryAttrs(item, record)
      db.tables.linetypeTable.add(record)
    })
  }

  protected processTextStyles(model: DwgDatabase, db: AcDbDatabase) {
    const textStyles = model.tables.STYLE.entries
    textStyles.forEach(item => {
      const attrs: AcDbTextStyleTableRecordAttrs = {
        name: item.name,
        standardFlag: item.standardFlag,
        fixedTextHeight: item.fixedTextHeight,
        widthFactor: item.widthFactor,
        obliqueAngle: item.obliqueAngle,
        textGenerationFlag: item.textGenerationFlag,
        lastHeight: item.lastHeight,
        font: item.font,
        bigFont: item.bigFont,
        extendedFont: (item as { extendedFont?: string }).extendedFont
      }
      const record = new AcDbTextStyleTableRecord(attrs)
      this.processCommonTableEntryAttrs(item, record)
      db.tables.textStyleTable.add(record)
    })
    db.ensureTextStyleDefaults()
  }

  protected processDimStyles(model: DwgDatabase, db: AcDbDatabase) {
    const dimStyles = model.tables.DIMSTYLE.entries
    dimStyles.forEach(item => {
      const attrs: AcDbDimStyleTableRecordAttrs = {
        name: item.name,
        ownerId: item.ownerHandle,
        dimpost: item.DIMPOST || '',
        dimapost: item.DIMAPOST || '',
        dimscale: item.DIMSCALE,
        dimasz: item.DIMASZ,
        dimexo: item.DIMEXO,
        dimdli: item.DIMDLI,
        dimexe: item.DIMEXE,
        dimrnd: item.DIMRND,
        dimdle: item.DIMDLE,
        dimtp: item.DIMTP,
        dimtm: item.DIMTM,
        dimtxt: item.DIMTXT,
        dimcen: item.DIMCEN,
        dimtsz: item.DIMTSZ,
        dimaltf: item.DIMALTF,
        dimlfac: item.DIMLFAC,
        dimtvp: item.DIMTVP,
        dimtfac: item.DIMTFAC,
        dimgap: item.DIMGAP,
        dimtfill:
          item.DIMTFILL === 1 || item.DIMTFILL === 2 ? item.DIMTFILL : 0,
        dimtfillclr: acdbNormalizeDimStyleColorNumber(item.DIMTFILLCLR),
        dimtxtdirection: item.DIMTXTDIRECTION === 1 ? 1 : 0,
        dimaltrnd: item.DIMALTRND,
        dimtol: item.DIMTOL == null || item.DIMTOL == 0 ? 0 : 1,
        dimlim: item.DIMLIM == null || item.DIMLIM == 0 ? 0 : 1,
        dimtih: item.DIMTIH == null || item.DIMTIH == 0 ? 0 : 1,
        dimtoh: item.DIMTOH == null || item.DIMTOH == 0 ? 0 : 1,
        dimse1: item.DIMSE1 == null || item.DIMSE1 == 0 ? 0 : 1,
        dimse2: item.DIMSE2 == null || item.DIMSE2 == 0 ? 0 : 1,
        dimtad: item.DIMTAD as unknown as AcDbDimTextVertical.Center,
        dimzin: item.DIMZIN as unknown as AcDbDimZeroSuppression.Feet,
        dimazin: item.DIMAZIN as unknown as AcDbDimZeroSuppressionAngular.None,
        dimalt: item.DIMALT,
        dimaltd: item.DIMALTD,
        dimtofl: item.DIMTOFL,
        dimsah: item.DIMSAH,
        dimtix: item.DIMTIX,
        dimsoxd: item.DIMSOXD,
        // LibreDWG returns CMC objects / packed ints for these — normalize to
        // plain ACI (0/1..255/256) or packed RGB so dim block builders never
        // see NaN colorIndex when constructing MTEXT.
        dimclrd: acdbNormalizeDimStyleColorNumber(item.DIMCLRD),
        dimclre: acdbNormalizeDimStyleColorNumber(item.DIMCLRE),
        dimclrt: acdbNormalizeDimStyleColorNumber(item.DIMCLRT),
        dimadec: item.DIMADEC || 0,
        dimunit: item.DIMUNIT || 2,
        dimdec: item.DIMDEC,
        dimtdec: item.DIMTDEC,
        dimaltu: item.DIMALTU,
        dimalttd: item.DIMALTTD,
        dimaunit: item.DIMAUNIT,
        dimfrac: item.DIMFRAC,
        dimlunit: item.DIMLUNIT,
        dimdsep: item.DIMDSEP || '.',
        dimtmove: item.DIMTMOVE || 0,
        dimjust: item.DIMJUST as unknown as AcDbDimTextHorizontal.Center,
        dimsd1: item.DIMSD1,
        dimsd2: item.DIMSD2,
        dimtolj: item.DIMTOLJ as unknown as AcDbDimVerticalJustification.Bottom,
        dimtzin: item.DIMTZIN as unknown as AcDbDimZeroSuppression.Feet,
        dimaltz: item.DIMALTZ as unknown as AcDbDimZeroSuppression.Feet,
        dimalttz: item.DIMALTTZ as unknown as AcDbDimZeroSuppression.Feet,
        dimfit: item.DIMFIT || 0,
        dimupt: item.DIMUPT,
        dimatfit: item.DIMATFIT,
        dimtxsty: this.resolveDimTextStyleName(model, item.DIMTXSTY),
        dimldrblk: this.resolveDimBlockName(model, item.DIMLDRBLK),
        dimblk: this.resolveDimBlockName(model, item.DIMBLK),
        dimblk1: this.resolveDimBlockName(model, item.DIMBLK1),
        dimblk2: this.resolveDimBlockName(model, item.DIMBLK2),
        // Unset for drawings older than R2000, which have no lineweights.
        dimlwd: item.DIMLWD ?? AcGiLineWeight.ByBlock,
        dimlwe: item.DIMLWE ?? AcGiLineWeight.ByBlock,
        // Linetype names; empty means ByBlock.
        dimltype: item.DIMLTYPE ?? '',
        dimltex1: item.DIMLTEX1 ?? '',
        dimltex2: item.DIMLTEX2 ?? ''
      }
      const record = new AcDbDimStyleTableRecord(attrs)
      this.processCommonTableEntryAttrs(item, record)
      db.tables.dimStyleTable.add(record)
    })
    const scales = (
      model as DwgDatabase & {
        dimStyleAnnotationScales?: Record<string, number>
      }
    ).dimStyleAnnotationScales
    if (scales) {
      for (const [name, factor] of Object.entries(scales)) {
        db.setDimStyleAnnotationScale(name, factor)
      }
    }
  }

  /**
   * DIMTXSTY is a hard pointer. LibreDWG exposes it as a numeric handle
   * (for example 0x28D → 653) rather than the text style name.
   */
  private resolveDimTextStyleName(
    model: DwgDatabase,
    dimTxsty: unknown
  ): string {
    if (typeof dimTxsty === 'string') {
      const text = dimTxsty.trim()
      if (text && !/^[0-9]+$/.test(text) && !/^[0-9A-F]+$/i.test(text)) {
        return text
      }
      if (text && /[A-Z]/i.test(text)) {
        const byHex = model.tables.STYLE.entries.find(
          entry => String(entry.handle).toUpperCase() === text.toUpperCase()
        )
        if (byHex?.name) return byHex.name
      }
    }
    const numeric = typeof dimTxsty === 'number' ? dimTxsty : Number(dimTxsty)
    if (Number.isFinite(numeric) && numeric > 0) {
      const hex = Math.trunc(numeric).toString(16).toUpperCase()
      const match = model.tables.STYLE.entries.find(
        entry => String(entry.handle).toUpperCase() === hex
      )
      if (match?.name) return match.name
    }
    return DEFAULT_TEXT_STYLE
  }

  /**
   * DIMLDRBLK / DIMBLK* are hard pointers. LibreDWG exposes DIMLDRBLK as a
   * numeric absref; DIMBLK* may be that absref or a block name, because the
   * `*_T` strings are often empty. An empty name, `0`, or `.` means the
   * closed-filled arrow. A missing block table yields that default instead of
   * throwing.
   */
  private resolveDimBlockName(model: DwgDatabase, value: unknown): string {
    const entries = model.tables.BLOCK_RECORD?.entries ?? []
    const byHandle = (handle: string) =>
      entries.find(
        entry => String(entry.handle).toUpperCase() === handle.toUpperCase()
      )?.name

    if (typeof value === 'string') {
      const text = value.trim()
      if (!text || text === '.') return ''
      // `_DOT` and other arrow names contain characters outside a handle.
      if (!/^[0-9A-F]+$/i.test(text)) return text
      const byName = entries.find(
        entry => entry.name.toUpperCase() === text.toUpperCase()
      )
      if (byName?.name) return byName.name
      if (/[A-Z]/i.test(text)) return byHandle(text) ?? text
    }

    const numeric = typeof value === 'number' ? value : Number(value)
    if (!Number.isFinite(numeric) || numeric <= 0) return ''
    return byHandle(Math.trunc(numeric).toString(16).toUpperCase()) ?? ''
  }

  protected processLayers(model: DwgDatabase, db: AcDbDatabase) {
    const layers = model.tables.LAYER.entries
    // LAYER.plotflag (DXF 290) exists only since R2000 (AC1015). LibreDWG
    // leaves the bit at 0 for R13/R14, which would mark every layer
    // non-plottable and hide the drawing when drawNoPlotLayers is false.
    const layerPlotFlagSupported = this.isLayerPlotFlagSupported(model)
    layers.forEach(item => {
      const color = new AcCmColor()
      this.applyLibreLayerColor(color, item)
      const record = new AcDbLayerTableRecord({
        name: item.name,
        standardFlags: item.standardFlag,
        linetype: item.lineType,
        lineWeight: item.lineweight,
        isOff: item.off,
        color: color,
        isPlottable: layerPlotFlagSupported ? item.plotFlag != 0 : true
      })
      this.processCommonTableEntryAttrs(item, record)
      db.tables.layerTable.add(record)
    })
  }

  /**
   * True when the drawing database version can carry LAYER plot flags.
   *
   * Pre-R2000 DWGs have no no-plot concept; treating LibreDWG's zeroed
   * `plotflag` as non-plottable blanks the canvas under the editor's default
   * `drawNoPlotLayers: false` policy.
   */
  private isLayerPlotFlagSupported(model: DwgDatabase): boolean {
    const acadver = model.header?.ACADVER
    const match =
      typeof acadver === 'string' ? /^AC(\d{4})$/.exec(acadver.trim()) : null
    if (match) {
      // AC1014 = R14, AC1015 = AutoCAD 2000.
      return Number(match[1]) >= 1015
    }
    // parseLibreDwgFile fills ACADVER from the parsed file, so this guess only
    // applies when the version is unknown. LibreDWG zeros every plotflag for
    // pre-R2000, so an all-zero table most likely means the field was never
    // authored. An R2000+ drawing whose layers are all genuinely no-plot is
    // misread here.
    const layers = model.tables?.LAYER?.entries ?? []
    if (layers.length === 0) return true
    return layers.some(layer => layer.plotFlag != 0)
  }

  /**
   * Maps a libredwg-web {@link DwgLayerTableEntry} colour onto {@link AcCmColor}.
   *
   * `libredwg-web` `convertLayer` leaves `colorIndex` at the ByLayer sentinel
   * **256** for CMC method `0xC2` while storing the real CMC RGB in `color`.
   * Layer colours cannot be ByLayer — treating 256 as ByLayer washes legend
   * solid fills white (same failure mode as dwg-converter's Index/256 bug).
   */
  private applyLibreLayerColor(
    target: AcCmColor,
    item: {
      colorIndex?: number
      color?: number
      colorName?: string
    }
  ) {
    const aci = item.colorIndex
    const rgb = item.color

    // ACI 1–255 wins. Check ByBlock (0) before the RGB fallback: libredwg's
    // convertLayer defaults `color` to 0xffffff even for the 0xc3/ByBlock path,
    // so treating any finite rgb first would mis-map ByBlock layers to white.
    if (aci != null && aci >= 1 && aci <= 255) {
      target.colorIndex = aci
    } else if (aci === 0) {
      target.colorIndex = 0
    } else if (rgb != null && Number.isFinite(rgb)) {
      // colorIndex 256 (or absent): CMC 0xC2 left the real RGB in `color`.
      target.setRGBValue(rgb & 0xffffff)
    } else {
      target.colorIndex = 256
    }

    if (item.colorName) {
      target.colorName = item.colorName
    }
  }

  protected processViewports(model: DwgDatabase, db: AcDbDatabase) {
    const viewports = model.tables.VPORT.entries
    viewports.forEach(item => {
      const record = new AcDbViewportTableRecord()
      // Keep the record TEMP while applying attrs. Assigning the DWG handle
      // first makes assertOpenForWrite consult workingDatabase and abort
      // conversion when it is unset (same fix as AcDbDwgConverter).
      if (item.circleSides) {
        record.circleSides = item.circleSides
      }
      record.standardFlag = item.standardFlag
      record.center.copy(item.center ?? VPORT_FALLBACK_CENTER_2D)
      record.lowerLeftCorner.copy(item.lowerLeftCorner ?? VPORT_FALLBACK_LLC)
      record.upperRightCorner.copy(item.upperRightCorner ?? VPORT_FALLBACK_URC)
      if (item.snapBasePoint) {
        record.snapBase.copy(item.snapBasePoint)
      }
      if (item.snapRotationAngle) {
        record.snapAngle = item.snapRotationAngle
      }
      if (item.snapSpacing) {
        record.snapIncrements.copy(item.snapSpacing)
      }
      if (item.majorGridLines) {
        record.gridMajor = item.majorGridLines
      }
      if (item.gridSpacing) {
        record.gridIncrements.copy(item.gridSpacing)
      }
      if (item.backgroundObjectId) {
        record.backgroundObjectId = item.backgroundObjectId
      }

      record.gsView.center.copy(item.center ?? VPORT_FALLBACK_CENTER_2D)
      record.gsView.viewDirectionFromTarget.copy(
        item.viewDirectionFromTarget ?? VPORT_FALLBACK_VIEW_DIR
      )
      record.gsView.viewTarget.copy(
        item.viewTarget ?? VPORT_FALLBACK_VIEW_TARGET
      )
      if (item.lensLength) {
        record.gsView.lensLength = item.lensLength
      }
      if (item.frontClippingPlane) {
        record.gsView.frontClippingPlane = item.frontClippingPlane
      }
      if (item.backClippingPlane) {
        record.gsView.backClippingPlane = item.backClippingPlane
      }
      if (item.viewHeight) {
        record.gsView.viewHeight = item.viewHeight
      }
      const aspectRatio = item.aspectRatio
      if (
        aspectRatio != null &&
        Number.isFinite(aspectRatio) &&
        aspectRatio > 0
      ) {
        record.gsView.aspectRatio = aspectRatio
      }
      if (item.viewTwistAngle) {
        record.gsView.viewTwistAngle = item.viewTwistAngle
      }
      if (item.frozenLayers) {
        record.gsView.frozenLayers = item.frozenLayers
      }
      if (item.styleSheet) {
        record.gsView.styleSheet = item.styleSheet
      }
      if (item.renderMode != null) {
        record.gsView.renderMode = item.renderMode as unknown as AcGiRenderMode
      }
      if (item.viewMode) {
        record.gsView.viewMode = item.viewMode
      }
      if (item.ucsIconSetting != null) {
        const icon = Math.trunc(item.ucsIconSetting)
        if (icon >= 0 && icon <= 3) {
          record.setUcsIconSysVar(icon)
        }
      }
      if (item.ucsOrigin) {
        record.gsView.ucsOrigin.copy(item.ucsOrigin)
      }
      if (item.ucsXAxis) {
        record.gsView.ucsXAxis.copy(item.ucsXAxis)
      }
      if (item.ucsYAxis) {
        record.gsView.ucsYAxis.copy(item.ucsYAxis)
      }
      if (item.orthographicType) {
        record.gsView.orthographicType =
          item.orthographicType as unknown as AcGiOrthographicType
      }
      if (item.shadePlotSetting) {
        record.gsView.shadePlotSetting = item.shadePlotSetting
      }
      if (item.shadePlotObjectId) {
        record.gsView.shadePlotObjectId = item.shadePlotObjectId
      }
      if (item.visualStyleObjectId) {
        record.gsView.visualStyleObjectId = item.visualStyleObjectId
      }
      if (item.isDefaultLightingOn) {
        record.gsView.isDefaultLightingOn = item.isDefaultLightingOn
      }
      if (item.defaultLightingType) {
        record.gsView.defaultLightingType =
          item.defaultLightingType as unknown as AcGiDefaultLightingType
      }
      if (item.brightness) {
        record.gsView.brightness = item.brightness
      }
      if (item.contrast) {
        record.gsView.contrast = item.contrast
      }
      if (item.ambientColor) {
        record.gsView.ambientColor = item.ambientColor
      }
      this.processCommonTableEntryAttrs(item, record)
      db.tables.viewportTable.add(record)
    })
  }

  protected processBlockTables(model: DwgDatabase, db: AcDbDatabase) {
    const btrs = model.tables.BLOCK_RECORD.entries
    // Register every BTR shell (and metadata) before appending entities.
    // Paper-space INSERTs often appear earlier in BLOCK_RECORD order than the
    // symbol blocks they reference (e.g. *Paper_Space before 注解2). Filling
    // layout entities in the same loop used to fire entityAppended while
    // getAt(blockName) was still undefined, so the viewer committed an empty
    // group and never retried.
    const pendingEntities = this.pendingBlockEntities
    pendingEntities.length = 0
    btrs.forEach(btr => {
      let dbBlock = db.tables.blockTable.getAt(btr.name)
      if (!dbBlock) {
        dbBlock = new AcDbBlockTableRecord()
        // Assign handle last so setAttr stays on a TEMP record (avoids
        // workingDatabase lookup while the BTR is still unbound).
        dbBlock.name = btr.name
        dbBlock.ownerId = btr.ownerHandle
        dbBlock.layoutId = btr.layout
        // Strip AutoCAD-internal Resolved/Referenced bits — converters do not
        // bind xref geometry, so those bits must not hide unresolved xrefs.
        dbBlock.flags = AcDbBlockTableRecord.sanitizeImportedFlags(
          btr.flags ?? 0
        )
        dbBlock.blockInsertUnits = btr.insertionUnits
        dbBlock.explodability = btr.explodability
        dbBlock.blockScaling = btr.scalability as AcDbBlockScaling
        dbBlock.objectId = btr.handle
        db.tables.blockTable.add(dbBlock)
      }
      // Always sync file-sourced metadata — including when the BTR already
      // existed (e.g. lazily created model/paper space).
      dbBlock.pathName = btr.xrefPath ?? ''
      dbBlock.isUnloaded = btr.isUnloaded ?? false
      if (btr.bmpPreview) {
        dbBlock.previewIcon = acdbHexStringsToBytes([btr.bmpPreview])
      }
      dbBlock.origin.copy(btr.basePoint)

      // Model space is filled later by processEntities (chunked + progress).
      if (dbBlock.isModelSapce || !btr.entities || btr.entities.length === 0) {
        return
      }
      pendingEntities.push({
        entities: btr.entities,
        block: dbBlock,
        isPaperSpace: dbBlock.isPaperSapce
      })
    })
  }

  /**
   * Appends the entities of every non-model-space block registered by
   * {@link processBlockTables}. Runs after `processObjects`, so extension
   * dictionaries (fields, spatial filters, …) already resolve when
   * `entityAppended` fires for paper-space layouts.
   */
  protected processBlocks(_model: DwgDatabase, _db: AcDbDatabase) {
    const pendingEntities = this.pendingBlockEntities
    // Symbol / anonymous block bodies first so paper INSERTs can resolve
    // nested definitions (and rendering-cache templates stay non-empty).
    for (const pending of pendingEntities) {
      if (pending.isPaperSpace) continue
      this.processEntitiesInBlock(pending.entities, pending.block)
    }
    // Paper layouts last — entityAppended converts these into the scene.
    for (const pending of pendingEntities) {
      if (!pending.isPaperSpace) continue
      this.processEntitiesInBlock(pending.entities, pending.block)
    }
    pendingEntities.length = 0
  }

  private processEntitiesInBlock(
    entities: DwgEntity[],
    blockTableRecord: AcDbBlockTableRecord
  ) {
    const orderedEntities =
      blockTableRecord.database.sortents !== 0
        ? (blockTableRecord
            .getSortentsTable(false)
            ?.orderItemsByHandle(entities, item => item.handle) ?? entities)
        : entities
    const converter = new AcDbEntityConverter()
    const entityCount = orderedEntities.length
    const dbEntities: AcDbEntity[] = []
    for (let i = 0; i < entityCount; i++) {
      const entity = orderedEntities[i]
      const dbEntity = converter.convert(entity)
      if (dbEntity) {
        dbEntities.push(dbEntity)
      }
    }
    // Use batch append to improve performance
    blockTableRecord.appendEntity(dbEntities)
    // Safety net: libredwg-web ≥ 0.9.13 assigns per-layout viewportId 1..N;
    // keep restore for older WASM builds and mis-assigned overall IDs.
    acdbRestorePaperSpaceOverallViewportIds(blockTableRecord)
  }

  /**
   * Breaks up the work into smaller chunks that are executed asynchronously. This is often referred to
   * as "batch processing" or "cooperative multitasking," where the time-consuming task is broken into
   * smaller pieces and executed in small intervals to allow the UI to remain responsive.
   */
  protected async processEntities(
    model: DwgDatabase,
    db: AcDbDatabase,
    minimumChunkSize: number,
    startPercentage: { value: number },
    progress?: AcDbConversionProgressCallback
  ) {
    const converter = new AcDbEntityConverter()

    // Get all of entities in model space
    let entities: DwgEntity[] = []
    model.tables.BLOCK_RECORD.entries.forEach(btr => {
      if (this.isModelSpace(btr.name)) entities = btr.entities
    })

    // Create an instance of AcDbBatchProcessing
    const entityCount = entities.length
    const batchProcessor = new AcDbBatchProcessing(
      entityCount,
      100 - startPercentage.value,
      minimumChunkSize
    )
    // Groups entities by their `type` property and flattens the result into a single array.
    const blockTableRecord = db.tables.blockTable.modelSpace
    if (this.config.convertByEntityType) {
      entities = this.groupAndFlattenByType(entities)
    } else if (db.sortents !== 0) {
      const sortents = blockTableRecord.getSortentsTable(false)
      if (sortents) {
        entities = sortents.orderItemsByHandle(entities, item => item.handle)
      }
    }

    // Process the ordered entities in chunks
    await batchProcessor.processChunk(async (start, end) => {
      // Logic for processing each chunk of entities
      const dbEntities: AcDbEntity[] = []
      for (let i = start; i < end; i++) {
        const entity = entities[i]
        const dbEntity = converter.convert(entity)
        if (dbEntity) {
          dbEntities.push(dbEntity)
        }
      }
      // Use batch append to improve performance
      blockTableRecord.appendEntity(dbEntities)

      // Update progress
      if (progress) {
        let percentage =
          startPercentage.value +
          (end / entityCount) * (100 - startPercentage.value)
        if (percentage > 100) percentage = 100
        await progress(percentage, 'ENTITY', 'IN-PROGRESS')
      }
    })

    // Dependencies attach to their objects as persistent reactors; entities
    // only exist now.
    linkLibreDwgAssocReactors(model.objects, db)
  }

  protected processClasses(model: DwgDatabase, db: AcDbDatabase) {
    if (!model.classes?.length) {
      return
    }
    db.classes = model.classes.map(entry => ({
      name: entry.dxfName,
      cppClassName: entry.cppName,
      appName: entry.appName,
      proxyFlag: entry.capabilitiesFlag,
      instanceCount: entry.instanceCount,
      wasProxy: entry.wasAProxyFlag,
      isEntity: entry.isAnEntityFlag
    }))
  }

  protected processHeader(model: DwgDatabase, db: AcDbDatabase) {
    const thumbnail = model.thumbnailImage
    if (thumbnail?.length) {
      db.thumbnailImage = thumbnail
    }

    const header = model.header
    this.processAcadVersion(header.ACADVER, db)
    if (typeof header.DWGCODEPAGE === 'string' && header.DWGCODEPAGE.trim()) {
      db.dwgCodePage = header.DWGCODEPAGE.trim()
    }
    // Color index 256 is 'ByLayer'
    if (header.CECOLOR) {
      if (header.CECOLOR.index >= 0 && header.CECOLOR.index <= 256) {
        db.cecolor.colorIndex = header.CECOLOR.index
      } else {
        db.cecolor.setRGBValue(header.CECOLOR.rgb)
      }
    }
    db.angbase = header.ANGBASE ?? 0
    db.angdir = header.ANGDIR ?? 0
    db.aunits = header.AUNITS ?? 0
    if (header.AUPREC != null) db.auprec = header.AUPREC
    if (header.LUNITS != null) db.lunits = header.LUNITS
    if (header.LUPREC != null) db.luprec = header.LUPREC
    if (header.UNITMODE != null) db.unitmode = header.UNITMODE
    if (header.MEASUREMENT != null) db.measurement = header.MEASUREMENT
    db.celtype = header.CELTYPE ?? ByLayer
    db.celtscale = header.CELTSCALE ?? 1
    db.ltscale = header.LTSCALE ?? 1
    // TILEMODE 0 = paper space layout active; 1 = model space (AutoCAD default)
    db.tilemode = header.TILEMODE ?? 1
    if (header.EXTMAX!) db.extmax = header.EXTMAX
    if (header.EXTMIN) db.extmin = header.EXTMIN
    // Initial value of INSUNITS:	1 (imperial) or 4 (metric)
    db.insunits = header.INSUNITS ?? 1
    db.pdmode = header.PDMODE ?? 0
    db.pdsize = header.PDSIZE ?? 0.0
    if (
      header.SORTENTS != null &&
      header.SORTENTS >= 0 &&
      header.SORTENTS <= 127
    ) {
      db.sortents = Math.trunc(header.SORTENTS)
    }
    // Match DXF $LWDISPLAY: 0 = hide lineweights, nonzero = show (default off).
    if (header.LWDISPLAY != null) {
      db.lwdisplay = header.LWDISPLAY !== 0
    }
    // Match DXF $PSLTSCALE / $ORTHOMODE (LibreDWG exposes both as numbers).
    if (header.PSLTSCALE != null) {
      db.psltscale = header.PSLTSCALE !== 0
    }
    if (header.ORTHOMODE != null) {
      db.orthomode = header.ORTHOMODE !== 0 ? 1 : 0
    }
    // LibreDWG already decodes the DWG lineweight index of CELWEIGHT, so this is
    // the DXF 370 value (-1 ByLayer, 25 = 0.25 mm). It is unset for drawings
    // older than R2000, which have no lineweights.
    if (header.CELWEIGHT != null) {
      db.celweight = header.CELWEIGHT
    }
    if (header.CLAYER != null) {
      const clayer = this.normalizeHeaderStringValue(header.CLAYER)
      if (clayer) db.clayer = clayer
    }
    if (header.CMLSCALE != null) db.cmlscale = header.CMLSCALE
    // DWG convert() may hand CMLSTYLE as a raw handle number; only accept names.
    const cmlstyle = this.normalizeHeaderStringValue(header.CMLSTYLE)
    if (cmlstyle) db.cmlstyle = cmlstyle
    const mirrtext = (header as { MIRRTEXT?: number }).MIRRTEXT
    if (mirrtext != null) {
      db.mirrtext = mirrtext
    }
    this.processXclipFrame(header.XCLIPFRAME, db)
    const headerExt = header as {
      NORTHDIRECTION?: number
      FILLETRAD?: number
      CHAMFERA?: number
      CHAMFERB?: number
      CHAMFERC?: number
      CHAMFERD?: number
    }
    if (headerExt.NORTHDIRECTION != null) {
      db.northdirection = headerExt.NORTHDIRECTION
    }
    if (headerExt.FILLETRAD != null) db.filletrad = headerExt.FILLETRAD
    if (headerExt.CHAMFERA != null) db.chamfera = headerExt.CHAMFERA
    if (headerExt.CHAMFERB != null) db.chamferb = headerExt.CHAMFERB
    if (headerExt.CHAMFERC != null) db.chamferc = headerExt.CHAMFERC
    if (headerExt.CHAMFERD != null) db.chamferd = headerExt.CHAMFERD
    // Drawing-backed UCS header vars (match DXF $UCS* / AcDbDxfHeaderReader).
    if (header.UCSBASE != null) db.ucsbase = String(header.UCSBASE)
    if (header.UCSNAME != null) db.ucsname = String(header.UCSNAME)
    if (header.UCSORG) db.ucsorg = header.UCSORG
    // libredwg-web types UCSXDIR/UCSYDIR as number; runtime values are points.
    const ucsXDir = this.asHeaderPoint3d(header.UCSXDIR)
    if (ucsXDir) db.ucsxdir = ucsXDir
    const ucsYDir = this.asHeaderPoint3d(header.UCSYDIR)
    if (ucsYDir) db.ucsydir = ucsYDir
    // WORLDUCS is derived by AcDbDatabase when UCSORG/UCSXDIR/UCSYDIR change.
    db.textstyle = header.TEXTSTYLE ?? DEFAULT_TEXT_STYLE
    // Match DXF header reader: new dimensions must inherit $DIMSTYLE.
    // Without this, DWG loads leave db.dimstyle as the constructor default
    // ("Standard"), so dims pick imperial 0.18 text/arrow while the drawing's
    // active style (e.g. metric "2-1" with dimtxt/dimasz=3) is ignored.
    db.dimstyle =
      this.normalizeHeaderStringValue(header.DIMSTYLE) ?? DEFAULT_TEXT_STYLE
    const cmleaderStyle =
      this.normalizeHeaderStringValue(
        (header as { CMLEADERSTYLE?: string }).CMLEADERSTYLE
      ) ?? DEFAULT_MLEADER_STYLE
    db.cmleaderstyle = cmleaderStyle
  }

  /**
   * Sets the database version from `$ACADVER`, as the DXF header reader does.
   *
   * Two kinds of drawings use the default R14 version:
   * - LibreDWG reports names {@link AcDbDwgVersion} does not list, such as
   *   `AC1.3` or `AC103-4`. They must not fail the open.
   * - Before R13 there are no handles, layouts or OBJECTS. The database has
   *   them anyway, and `dxfOut()` without a version would drop them.
   *
   * Always assign a version so a reused database does not keep the version of
   * the previously opened drawing.
   */
  private processAcadVersion(acadver: unknown, db: AcDbDatabase) {
    let target = 'AC1014'
    if (typeof acadver === 'string') {
      try {
        const version = new AcDbDwgVersion(acadver.trim())
        if (version.capabilities.supportsObjectsSection) {
          target = version.name
        }
      } catch {
        // Unknown versions use the default.
      }
    }
    db.version = target
  }

  /**
   * Keeps XCLIPFRAME of a DWG as the header variable that a DXF of the same
   * version has, like the DXF header reader does.
   *
   * A DWG header has XCLIPFRAME since R2004; for older drawings LibreDWG
   * returns 0. In a DXF it is group 280 since R2010. In R2004 and R2007 it is
   * group 290, a flag without room for 2. That value is not passed on, because
   * false would hide the frames; `AcDbVariableDictionary` has the value, and 2
   * is the initial value anyway.
   */
  private processXclipFrame(value: number | undefined, db: AcDbDatabase) {
    if (value !== 0 && value !== 1 && value !== 2) return

    const version = db.version.value
    if (version < new AcDbDwgVersion('AC1018').value) return
    const isFlag = version < new AcDbDwgVersion('AC1024').value
    if (isFlag && value === 2) return

    const code: number = isFlag ? 290 : 280
    db.addDxfHeaderExtra('$XCLIPFRAME', [
      { code, value: isFlag ? value === 1 : value }
    ])
  }

  private processCommonTableEntryAttrs(
    entry: DwgCommonTableEntry,
    dbEntry: AcDbSymbolTableRecord
  ) {
    dbEntry.name = entry.name
    dbEntry.objectId = entry.handle
    if (entry.ownerHandle != null) {
      dbEntry.ownerId = entry.ownerHandle
    }
  }

  protected processObjects(model: DwgDatabase, db: AcDbDatabase) {
    // Annotation-scale objects must be registered before dictionary materialization
    // so extension-dictionary chains (context data / viewport XRECORDs) resolve.
    this.processScales(model, db)
    this.processDictionaryVars(model, db)
    this.processMTextObjectContextData(model, db)
    this.processTextObjectContextData(model, db)
    this.processDimensionObjectContextData(model, db)
    this.processHatchScaleContextData(model, db)
    this.processBlkRefObjectContextData(model, db)
    this.processLeaderObjectContextData(model, db)
    this.processFcfObjectContextData(model, db)
    this.processMLeaderObjectContextData(model, db)
    this.processMTextAttributeObjectContextData(model, db)
    this.processXRecords(model, db)
    this.processGroups(model, db)
    this.processLayouts(model, db)
    this.processImageDefs(model, db)
    this.processLayerFilters(model, db)
    this.processLayerIndexes(model, db)
    this.processSpatialFilters(model, db)
    this.processSortentsTables(model, db)
    this.processLayerFilterTree(model, db)
    this.processMLeaderStyles(model, db)
    // Assoc objects must be resident before dictionaries are materialized so
    // ACAD_ASSOCNETWORK entries (NOD and space-block xdicts) resolve.
    convertLibreDwgAssocObjects(model.objects, db)
    this.processDynBlockMetadata(model, db)
    linkLibreDwgAssocNetworkDictionary(
      model.objects,
      (model.objects.DICTIONARY ?? []).map(dict => ({
        handle: String(dict.handle ?? ''),
        ownerHandle: String(dict.ownerHandle ?? '')
      })),
      db
    )
    const variables = this.attachVariableDictionary(model, db)
    if (variables) {
      this.finishCannoscale(variables, db)
      this.finishAnnoallvisible(variables, db)
    }
  }

  /**
   * Imports extension dictionaries and `ACDB_BLOCKREPRESENTATION_DATA`
   * objects so {@link AcDbDynBlockReference} works with LibreDWG-parsed
   * drawings.
   *
   * When a dictionary entry named `AcDbRepData` points at a handle that is not
   * a converted object, a placeholder is created by
   * {@link acdbImportDynBlockMetadata}.
   */
  private processDynBlockMetadata(model: DwgDatabase, db: AcDbDatabase) {
    const normalize = (handle?: string | number) =>
      handle == null || handle === '' || handle === 0
        ? ''
        : String(handle).trim().toUpperCase()

    // BTR extension dictionaries (when LibreDWG exposes them on entries).
    for (const btr of model.tables.BLOCK_RECORD.entries) {
      const dbBlock = db.tables.blockTable.getAt(btr.name)
      if (!dbBlock) continue
      const raw = btr as {
        extensionDictionary?: string
        ownerDictionaryHardId?: string | number
        ownerDictionarySoftId?: string | number
      }
      const xdict = acdbNormalizeExtensionDictionaryId(
        raw.extensionDictionary ??
          raw.ownerDictionaryHardId ??
          raw.ownerDictionarySoftId
      )
      if (xdict) {
        dbBlock.extensionDictionary = xdict
      }
    }

    const dictObjects = model.objects.DICTIONARY ?? []

    // Fallback for older DWG parsers that omit BTR extensionDictionary: link any
    // dictionary owned by a BTR that carries ACAD_SORTENTS.
    for (const dict of dictObjects) {
      if (!dict.entries?.ACAD_SORTENTS) continue
      const ownerId = normalize(dict.ownerHandle)
      const dictHandle = normalize(dict.handle)
      if (!ownerId || !dictHandle) continue
      const dbBlock = db.tables.blockTable.getIdAt(ownerId)
      if (dbBlock && !dbBlock.extensionDictionary) {
        dbBlock.extensionDictionary = dictHandle
      }
    }

    const dictionaries = dictObjects.map(dict => {
      const entries: Array<{ name: string; handle: string }> = []
      const src = dict.entries ?? {}
      for (const name in src) {
        const target = src[name]
        if (name && target) {
          entries.push({ name, handle: normalize(String(target)) })
        }
      }
      return {
        handle: normalize(dict.handle),
        ownerHandle: normalize(dict.ownerHandle) || undefined,
        entries
      }
    })

    // AcDbDynBlockReference prefers this data to the AcDbBlockRepBTag xdata of
    // the anonymous block, so leave out references that lead to no block.
    // Import even when no dictionaries were decoded, so valid representation
    // data is not lost on partially parsed drawings.
    const representationData = (model.objects.BLOCKREPRESENTATION ?? [])
      .map(data => ({
        handle: normalize(data.handle),
        ownerHandle: normalize(data.ownerHandle) || undefined,
        blockHandle: normalize(data.blockHandle)
      }))
      .filter(
        data => data.handle && db.tables.blockTable.getIdAt(data.blockHandle)
      )

    acdbImportDynBlockMetadata(db, { dictionaries, representationData })
  }

  /**
   * Reconstructs the Layer Manager filter tree (`AcLy*` classes) from the
   * `ACAD_LAYERFILTERS` / `ACLYDICTIONARY` dictionaries and their XRecords.
   *
   * @remarks
   * Reads `DICTIONARY` and `XRECORD` objects from the parsed DWG. When either
   * collection is empty, nested filter payloads are unavailable and this
   * method is a no-op.
   *
   * @param model - Parsed DWG database.
   * @param db - Target database whose {@link AcDbDatabase.layerFilters} is set.
   */
  private processLayerFilterTree(model: DwgDatabase, db: AcDbDatabase) {
    const dictObjects = model.objects.DICTIONARY
    const xrecordObjects = model.objects.XRECORD
    if (!dictObjects?.length || !xrecordObjects?.length) {
      return
    }

    const normalize = (handle?: string) =>
      handle ? String(handle).trim().toUpperCase() : ''

    const dictionaries: AcDbLayerFilterPersistSource['dictionaries'] = new Map()
    dictObjects.forEach(dict => {
      const entries: Record<string, string> = {}
      const src = dict.entries ?? {}
      for (const name in src) {
        const target = src[name]
        if (name && target) {
          entries[name] = normalize(String(target))
        }
      }
      dictionaries.set(normalize(dict.handle), {
        handle: normalize(dict.handle),
        ownerObjectId: normalize(dict.ownerHandle),
        entries
      })
    })

    const xrecords: AcDbLayerFilterPersistSource['xrecords'] = new Map()
    xrecordObjects.forEach(xrecord => {
      xrecords.set(normalize(xrecord.handle), {
        handle: normalize(xrecord.handle),
        ownerObjectId: normalize(xrecord.ownerHandle),
        extensionDictionaryId: normalize(xrecord.extensionDictionary),
        data: (xrecord.data ?? []).map(group => ({
          code: Number(group.code),
          value: group.value
        }))
      })
    })

    const tree = acdbReadLayerFilterTree({ dictionaries, xrecords })
    if (tree.root.getNestedFilters().length > 0) {
      db.layerFilters = tree
    }
  }

  private processLayouts(model: DwgDatabase, db: AcDbDatabase) {
    const layoutDict = db.objects.layout
    const layouts = model.objects.LAYOUT
    layouts.forEach(layout => {
      const dbLayout = new AcDbLayout()
      dbLayout.layoutName = layout.layoutName
      dbLayout.tabOrder = layout.tabOrder

      // Prefer BLOCK_RECORD.layoutId (same rule as the DXF reader). Model must
      // always track the live *Model_Space BTR — matching Model by layoutId
      // alone can latch onto a stale handle after bootstrap / handle-collision
      // rewrites. When layoutId is empty (common on R14 DWGs), fall back to
      // LAYOUT.paperSpaceTableId and then to an unbound *Paper_Space* BTR.
      dbLayout.objectId = layout.handle
      if (layout.layoutName === 'Model') {
        const modelSpace = db.tables.blockTable.modelSpace
        dbLayout.blockTableRecordId = modelSpace.objectId
        modelSpace.layoutId = dbLayout.objectId
      } else {
        for (const btr of db.tables.blockTable.newIterator()) {
          // layoutId types can differ (number vs string hex); compare as string.
          if (String(btr.layoutId) === String(dbLayout.objectId)) {
            dbLayout.blockTableRecordId = btr.objectId
            break
          }
        }
        if (!dbLayout.blockTableRecordId && layout.paperSpaceTableId) {
          const btr = db.tables.blockTable.getIdAt(
            String(layout.paperSpaceTableId)
          )
          // paperSpaceTableId is not always reliable, so only accept a paper
          // space BTR that is not already bound to another layout.
          if (btr?.isPaperSapce && !btr.layoutId) {
            dbLayout.blockTableRecordId = btr.objectId
            btr.layoutId = dbLayout.objectId
          }
        }
        if (!dbLayout.blockTableRecordId) {
          for (const btr of db.tables.blockTable.newIterator()) {
            if (!btr.isPaperSapce || btr.layoutId) continue
            dbLayout.blockTableRecordId = btr.objectId
            btr.layoutId = dbLayout.objectId
            break
          }
        }
      }
      dbLayout.limits.min.copy(layout.minLimit)
      dbLayout.limits.max.copy(layout.maxLimit)
      dbLayout.extents.min.copy(layout.minExtent)
      dbLayout.extents.max.copy(layout.maxExtent)
      if (layout.viewportId) {
        dbLayout.viewportArray.push(layout.viewportId)
      }
      this.applyLayoutPlotSettings(layout, dbLayout)
      this.processCommonObjectAttrs(layout, dbLayout)
      layoutDict.setAt(dbLayout.layoutName, dbLayout)
    })
  }

  /**
   * Copies LibreDWG LAYOUT.plotsettings onto {@link AcDbLayout}.
   * `paperWidth`/`paperHeight` ≤ 0 means no usable page setup.
   * Flag bits match DXF group 70 / {@link AcDbPlotSettings.dxfInFields}.
   */
  private applyLayoutPlotSettings(
    layout: DwgLayoutObject,
    dbLayout: AcDbLayout
  ) {
    const ps = layout.plotSettings
    if (!ps) {
      return
    }
    dbLayout.plotSettingsName = ps.pageSetupName ?? ''
    dbLayout.plotCfgName = ps.configName ?? ''
    dbLayout.canonicalMediaName = ps.paperSize ?? ''
    dbLayout.currentStyleSheet = ps.currentStyleSheet ?? ''
    dbLayout.plotViewName = ps.plotViewName ?? ''
    dbLayout.plotPaperMargins = {
      left: ps.marginLeft ?? 0,
      bottom: ps.marginBottom ?? 0,
      right: ps.marginRight ?? 0,
      top: ps.marginTop ?? 0
    }
    const width = ps.paperWidth ?? 0
    const height = ps.paperHeight ?? 0
    if (width > 0 && height > 0) {
      dbLayout.plotPaperSize = new AcGePoint2d(width, height)
    }
    dbLayout.plotOrigin = new AcGePoint2d(
      ps.plotOriginX ?? 0,
      ps.plotOriginY ?? 0
    )
    dbLayout.paperImageOrigin = new AcGePoint2d(
      ps.imageOriginX ?? 0,
      ps.imageOriginY ?? 0
    )
    dbLayout.plotWindowArea.min.set(
      ps.windowAreaXMin ?? 0,
      ps.windowAreaYMin ?? 0
    )
    dbLayout.plotWindowArea.max.set(
      ps.windowAreaXMax ?? 0,
      ps.windowAreaYMax ?? 0
    )
    const num = ps.printScaleNominator
    const den = ps.printScaleDenominator
    dbLayout.customPrintScale = {
      numerator: num != null && num !== 0 ? num : 1,
      denominator: den != null && den !== 0 ? den : 1
    }
    const units = ps.plotPaperUnit
    if (
      units === AcDbPlotPaperUnits.kInches ||
      units === AcDbPlotPaperUnits.kMillimeters ||
      units === AcDbPlotPaperUnits.kPixels
    ) {
      dbLayout.plotPaperUnits = units
    }
    const rotation = ps.plotRotation
    if (
      rotation === AcDbPlotRotation.k0degrees ||
      rotation === AcDbPlotRotation.k90degrees ||
      rotation === AcDbPlotRotation.k180degrees ||
      rotation === AcDbPlotRotation.k270degrees
    ) {
      dbLayout.plotRotation = rotation
    }
    const plotType = ps.plotType
    if (
      plotType === AcDbPlotType.kDisplay ||
      plotType === AcDbPlotType.kExtents ||
      plotType === AcDbPlotType.kLimits ||
      plotType === AcDbPlotType.kView ||
      plotType === AcDbPlotType.kWindow ||
      plotType === AcDbPlotType.kLayout
    ) {
      dbLayout.plotType = plotType
    }
    const stdScaleType = ps.standardScaleType
    if (
      typeof stdScaleType === 'number' &&
      stdScaleType >= AcDbPlotStdScaleType.kScaleToFit &&
      stdScaleType <= AcDbPlotStdScaleType.k1and1_2in_1ft
    ) {
      dbLayout.stdScaleType = stdScaleType
    }
    const shadePlot = ps.shadePlotMode
    if (
      shadePlot === AcDbPlotShadePlotType.kAsDisplayed ||
      shadePlot === AcDbPlotShadePlotType.kWireframe ||
      shadePlot === AcDbPlotShadePlotType.kHidden ||
      shadePlot === AcDbPlotShadePlotType.kRendered ||
      shadePlot === AcDbPlotShadePlotType.kVisualStyle ||
      shadePlot === AcDbPlotShadePlotType.kRenderPreset
    ) {
      dbLayout.shadePlot = shadePlot
    }
    const shadeRes = ps.shadePlotResolution
    if (
      shadeRes === AcDbPlotShadePlotResLevel.kDraft ||
      shadeRes === AcDbPlotShadePlotResLevel.kPreview ||
      shadeRes === AcDbPlotShadePlotResLevel.kNormal ||
      shadeRes === AcDbPlotShadePlotResLevel.kPresentation ||
      shadeRes === AcDbPlotShadePlotResLevel.kMaximum ||
      shadeRes === AcDbPlotShadePlotResLevel.kCustom
    ) {
      dbLayout.shadePlotResLevel = shadeRes
    }
    if (typeof ps.shadePlotCustomDPI === 'number') {
      dbLayout.shadePlotCustomDPI = ps.shadePlotCustomDPI
    }
    if (ps.shadePlotId) {
      dbLayout.shadePlotId = ps.shadePlotId
    }
    // DXF group 70 plot settings flags
    const flag = ps.layoutFlag ?? 0
    dbLayout.plotViewportBorders = (flag & 1) !== 0
    dbLayout.showPlotStyles = (flag & 2) !== 0
    dbLayout.plotCentered = (flag & 4) !== 0
    dbLayout.plotHidden = (flag & 8) !== 0
    dbLayout.useStandardScale = (flag & 16) !== 0
    dbLayout.plotPlotStyles = (flag & 32) !== 0
    dbLayout.scaleLineweights = (flag & 64) !== 0
    dbLayout.printLineweights = (flag & 128) !== 0
    dbLayout.drawViewportsFirst = (flag & 512) !== 0
    dbLayout.modelType = (flag & 1024) !== 0
  }

  private processImageDefs(model: DwgDatabase, db: AcDbDatabase) {
    const imageDefDict = db.objects.imageDefinition
    const imageDefs = model.objects.IMAGEDEF
    imageDefs.forEach(imageDef => {
      const dbImageDef = new AcDbRasterImageDef()
      dbImageDef.sourceFileName = imageDef.fileName
      if (imageDef.size) {
        dbImageDef.imageSize.copy(imageDef.size)
      }
      if (imageDef.sizeOfOnePixel) {
        dbImageDef.pixelSize.copy(imageDef.sizeOfOnePixel)
      }
      if (imageDef.isLoaded != null) {
        dbImageDef.isLoaded = Boolean(imageDef.isLoaded)
      }
      if (imageDef.resolutionUnits != null) {
        dbImageDef.resolutionUnits = imageDef.resolutionUnits
      }
      this.processCommonObjectAttrs(imageDef, dbImageDef)
      imageDefDict.setAt(dbImageDef.objectId, dbImageDef)
    })
  }

  private processLayerFilters(model: DwgDatabase, db: AcDbDatabase) {
    const layerFilters = model.objects.LAYER_FILTER
    if (!layerFilters?.length) return

    const layerFilterDict = db.objects.layerFilter
    const objectConverter = new AcDbObjectConverter()
    layerFilters.forEach(filter => {
      const dbFilter = objectConverter.convertLayerFilter(filter)
      layerFilterDict.setAt(dbFilter.objectId, dbFilter)
    })
  }

  private processSpatialFilters(model: DwgDatabase, db: AcDbDatabase) {
    const spatialFilters = model.objects.SPATIAL_FILTER
    if (!spatialFilters?.length) return

    const spatialFilterDict = db.objects.spatialFilter
    const objectConverter = new AcDbObjectConverter()
    spatialFilters.forEach(filter => {
      const dbFilter = objectConverter.convertSpatialFilter(filter)
      spatialFilterDict.setAt(dbFilter.objectId, dbFilter)
    })
  }

  private processLayerIndexes(model: DwgDatabase, db: AcDbDatabase) {
    const layerIndexes = model.objects.LAYER_INDEX
    if (!layerIndexes?.length) return

    const layerIndexDict = db.objects.layerIndex
    const objectConverter = new AcDbObjectConverter()
    layerIndexes.forEach(index => {
      const dbIndex = objectConverter.convertLayerIndex(index)
      layerIndexDict.setAt(dbIndex.objectId, dbIndex)
    })
  }

  private processMLeaderStyles(model: DwgDatabase, db: AcDbDatabase) {
    const mleaderStyles = model.objects.MLEADERSTYLE
    if (!mleaderStyles?.length) return

    const mleaderStyleDict = db.objects.mleaderStyle
    const objectConverter = new AcDbObjectConverter()
    mleaderStyles.forEach(style => {
      const dbStyle = objectConverter.convertMLeaderStyle(style)
      mleaderStyleDict.setAt(dbStyle.objectId, dbStyle)
    })
  }

  private processScales(model: DwgDatabase, db: AcDbDatabase) {
    const scales = model.objects.SCALE
    if (!scales?.length) return

    const scaleDict = db.objects.scale
    const objectConverter = new AcDbObjectConverter()
    for (const scale of scales) {
      const dbScale = objectConverter.convertScale(scale)
      const key = dbScale.scaleName || dbScale.objectId
      if (key) scaleDict.setAt(key, dbScale)
    }
  }

  private processDictionaryVars(model: DwgDatabase, db: AcDbDatabase) {
    const dictVars =
      model.objects.DICTIONARYVAR ??
      this.optionalObjectArray<LibreDwgDictionaryVarObject>(
        model,
        'DICTIONARYVAR'
      )
    if (!dictVars?.length) return

    const dictVarDict = db.objects.dictionaryVar
    const objectConverter = new AcDbObjectConverter()
    for (const dictVar of dictVars) {
      const dbVar = objectConverter.convertDictionaryVar(dictVar)
      if (dbVar.objectId) dictVarDict.setAt(dbVar.objectId, dbVar)
    }
  }

  private processMTextObjectContextData(model: DwgDatabase, db: AcDbDatabase) {
    const contexts = model.objects.MTEXTOBJECTCONTEXTDATA
    if (!contexts?.length) return

    const contextDict = db.objects.objectContextData
    const objectConverter = new AcDbObjectConverter()
    for (const context of contexts) {
      const dbContext = objectConverter.convertMTextObjectContextData(context)
      if (dbContext.objectId) contextDict.setAt(dbContext.objectId, dbContext)
    }
  }

  private processDimensionObjectContextData(
    model: DwgDatabase,
    db: AcDbDatabase
  ) {
    const keys = [
      'ALDIMOBJECTCONTEXTDATA',
      'ANGDIMOBJECTCONTEXTDATA',
      'ACDB_ANGDIMOBJECTCONTEXTDATA_CLASS',
      'ARCDIMOBJECTCONTEXTDATA',
      'ACDB_ARCDIMOBJECTCONTEXTDATA_CLASS',
      'DMDIMOBJECTCONTEXTDATA',
      'ACDB_DMDIMOBJECTCONTEXTDATA_CLASS',
      'ORDDIMOBJECTCONTEXTDATA',
      'ACDB_ORDDIMOBJECTCONTEXTDATA_CLASS',
      'RADDIMOBJECTCONTEXTDATA',
      'ACDB_RADDIMOBJECTCONTEXTDATA_CLASS',
      'RADIMOBJECTCONTEXTDATA',
      'ACDB_RADIMOBJECTCONTEXTDATA_CLASS',
      'RADDIMLGCOBJECTCONTEXTDATA',
      'ACDB_RADDIMLGCOBJECTCONTEXTDATA_CLASS'
    ]
    const objectConverter = new AcDbObjectConverter()
    const contextDict = db.objects.objectContextData
    let blockNames: Map<string, string> | undefined
    const resolveBlockName = (handle: string) => {
      blockNames ??= new Map(
        (model.tables.BLOCK_RECORD?.entries ?? []).map(btr => [
          String(btr.handle).toUpperCase(),
          btr.name
        ])
      )
      return blockNames.get(handle.toUpperCase())
    }
    for (const key of keys) {
      const contexts =
        this.optionalObjectArray<LibreDwgDimensionObjectContextDataObject>(
          model,
          key
        )
      if (!contexts?.length) continue
      for (const context of contexts) {
        const dbContext = objectConverter.convertDimensionObjectContextData(
          context,
          resolveBlockName
        )
        if (dbContext.objectId) {
          contextDict.setAt(dbContext.objectId, dbContext)
        }
      }
    }
  }

  private processTextObjectContextData(model: DwgDatabase, db: AcDbDatabase) {
    const contexts = model.objects.TEXTOBJECTCONTEXTDATA
    if (!contexts?.length) return
    const contextDict = db.objects.objectContextData
    const objectConverter = new AcDbObjectConverter()
    for (const context of contexts) {
      const dbContext = objectConverter.convertTextObjectContextData(context)
      if (dbContext.objectId) contextDict.setAt(dbContext.objectId, dbContext)
    }
  }

  private processHatchScaleContextData(model: DwgDatabase, db: AcDbDatabase) {
    const contexts =
      this.optionalObjectArray<LibreDwgHatchScaleContextDataObject>(
        model,
        'HATCHSCALECONTEXTDATA'
      ) ??
      this.optionalObjectArray<LibreDwgHatchScaleContextDataObject>(
        model,
        'ACDB_HATCHSCALECONTEXTDATA_CLASS'
      )
    if (!contexts?.length) return
    const contextDict = db.objects.objectContextData
    const objectConverter = new AcDbObjectConverter()
    for (const context of contexts) {
      const dbContext = objectConverter.convertHatchScaleContextData(context)
      if (dbContext.objectId) contextDict.setAt(dbContext.objectId, dbContext)
    }
  }

  private processBlkRefObjectContextData(model: DwgDatabase, db: AcDbDatabase) {
    const contexts = model.objects.BLKREFOBJECTCONTEXTDATA
    if (!contexts?.length) return
    const contextDict = db.objects.objectContextData
    const objectConverter = new AcDbObjectConverter()
    for (const context of contexts) {
      const dbContext = objectConverter.convertBlkRefObjectContextData(context)
      if (dbContext.objectId) contextDict.setAt(dbContext.objectId, dbContext)
    }
  }

  private processLeaderObjectContextData(model: DwgDatabase, db: AcDbDatabase) {
    const contexts = model.objects.LEADEROBJECTCONTEXTDATA
    if (!contexts?.length) return
    const contextDict = db.objects.objectContextData
    const objectConverter = new AcDbObjectConverter()
    for (const context of contexts) {
      const dbContext = objectConverter.convertLeaderObjectContextData(context)
      if (dbContext.objectId) contextDict.setAt(dbContext.objectId, dbContext)
    }
  }

  private processFcfObjectContextData(model: DwgDatabase, db: AcDbDatabase) {
    const contexts = model.objects.FCFOBJECTCONTEXTDATA
    if (!contexts?.length) return
    const contextDict = db.objects.objectContextData
    const objectConverter = new AcDbObjectConverter()
    for (const context of contexts) {
      const dbContext = objectConverter.convertFcfObjectContextData(context)
      if (dbContext.objectId) contextDict.setAt(dbContext.objectId, dbContext)
    }
  }

  private processMLeaderObjectContextData(
    model: DwgDatabase,
    db: AcDbDatabase
  ) {
    const contexts =
      this.optionalObjectArray<LibreDwgMLeaderObjectContextDataObject>(
        model,
        'MLEADEROBJECTCONTEXTDATA'
      ) ??
      this.optionalObjectArray<LibreDwgMLeaderObjectContextDataObject>(
        model,
        'ACDB_MLEADEROBJECTCONTEXTDATA_CLASS'
      )
    if (!contexts?.length) return
    const contextDict = db.objects.objectContextData
    const objectConverter = new AcDbObjectConverter()
    for (const context of contexts) {
      const dbContext = objectConverter.convertMLeaderObjectContextData(context)
      if (dbContext.objectId) contextDict.setAt(dbContext.objectId, dbContext)
    }
  }

  private processMTextAttributeObjectContextData(
    model: DwgDatabase,
    db: AcDbDatabase
  ) {
    const contexts =
      this.optionalObjectArray<DwgMTextObjectContextDataObject>(
        model,
        'MTEXTATTRIBUTEOBJECTCONTEXTDATA'
      ) ??
      this.optionalObjectArray<DwgMTextObjectContextDataObject>(
        model,
        'ACDB_MTEXTATTRIBUTEOBJECTCONTEXTDATA_CLASS'
      )
    if (!contexts?.length) return
    const contextDict = db.objects.objectContextData
    const objectConverter = new AcDbObjectConverter()
    for (const context of contexts) {
      const dbContext =
        objectConverter.convertMTextAttributeObjectContextData(context)
      if (dbContext.objectId) contextDict.setAt(dbContext.objectId, dbContext)
    }
  }

  private processXRecords(model: DwgDatabase, db: AcDbDatabase) {
    const xrecords = model.objects.XRECORD
    if (!xrecords?.length) return

    const xrecordDict = db.objects.xrecord
    const objectConverter = new AcDbObjectConverter()
    for (const xrecord of xrecords) {
      const dbXrecord = objectConverter.convertXRecord(xrecord)
      if (dbXrecord.objectId) xrecordDict.setAt(dbXrecord.objectId, dbXrecord)
    }
  }

  /**
   * Imports GROUP objects into `db.objects.group`, then renames entries from
   * the ACAD_GROUP dictionary so ObjectARX-style names are available.
   */
  private processGroups(model: DwgDatabase, db: AcDbDatabase) {
    const groups =
      model.objects.GROUP ??
      this.optionalObjectArray<DwgGroupObject>(model, 'GROUP')
    if (!groups?.length) return

    const groupDict = db.objects.group
    const objectConverter = new AcDbObjectConverter()
    const byHandle = new Map<string, AcDbGroup>()
    const normalize = (handle?: string | number) =>
      handle == null || handle === '' || handle === 0
        ? ''
        : String(handle).trim().toUpperCase()

    for (const group of groups) {
      const dbGroup = objectConverter.convertGroup(group)
      if (!dbGroup.objectId) continue
      groupDict.setAt(dbGroup.objectId, dbGroup)
      byHandle.set(normalize(dbGroup.objectId), dbGroup)
    }

    // Resolve ACAD_GROUP dictionary entry names → group.name / dict keys.
    let acadGroupHandle = ''
    for (const dict of model.objects.DICTIONARY ?? []) {
      const entries = dict.entries ?? {}
      if (entries.ACAD_GROUP) {
        acadGroupHandle = normalize(entries.ACAD_GROUP)
        break
      }
    }
    if (!acadGroupHandle) return

    const acadGroupDict = (model.objects.DICTIONARY ?? []).find(
      dict => normalize(dict.handle) === acadGroupHandle
    )
    if (!acadGroupDict?.entries) return

    for (const [entryName, entryHandle] of Object.entries(
      acadGroupDict.entries
    )) {
      const handle = normalize(entryHandle)
      const group = byHandle.get(handle)
      if (!group || !entryName) continue
      let storedKey: string | undefined
      for (const [key, existing] of groupDict.entries()) {
        if (normalize(existing.objectId) === handle) {
          storedKey = key
          break
        }
      }
      const occupied = groupDict.getAt(entryName)
      if (occupied && occupied !== group) {
        // Name collision with a different group — leave handle key and name.
        continue
      }
      if (storedKey != null && storedKey !== entryName) {
        groupDict.remove(storedKey)
        groupDict.setAt(entryName, group)
      } else if (!occupied) {
        groupDict.setAt(entryName, group)
      }
      group.name = entryName
    }
  }

  /**
   * Adds AcDbVariableDictionary to the root dictionary, where the variables of
   * the drawing are looked up by name and from where they are written to DXF.
   *
   * R13 and R14 drawings have the name of this dictionary in capitals.
   */
  private attachVariableDictionary(
    model: DwgDatabase,
    db: AcDbDatabase
  ): AcDbDictionary | undefined {
    const key = 'AcDbVariableDictionary'
    const root = db.objects.dictionary
    const attached = root.getAt(key)
    if (attached instanceof AcDbDictionary) return attached

    const dictionaries = model.objects.DICTIONARY ?? []
    const namedObjectDict = dictionaries.find(dict => {
      const owner = String(dict.ownerHandle ?? '')
        .trim()
        .toUpperCase()
      return !owner || owner === '0'
    })
    const search = namedObjectDict
      ? [
          namedObjectDict,
          ...dictionaries.filter(dict => dict !== namedObjectDict)
        ]
      : dictionaries

    for (const dict of search) {
      for (const [name, handle] of Object.entries(dict.entries ?? {})) {
        if (name.toUpperCase() !== key.toUpperCase()) continue
        const id = String(handle ?? '')
          .trim()
          .toUpperCase()
        if (!id || id === '0') continue
        const variables = db.getObjectById(id)
        // It is empty when libredwg-web does not return the variables.
        if (!(variables instanceof AcDbDictionary) || !variables.numEntries) {
          continue
        }
        try {
          root.setAt(key, variables)
        } catch {
          // Ownership conflicts — the variables can still be read.
        }
        return variables
      }
    }
    return undefined
  }

  /**
   * Reads CANNOSCALE from AcDbVariableDictionary → DICTIONARYVAR.
   */
  private finishCannoscale(variables: AcDbDictionary, db: AcDbDatabase) {
    const cannoscaleVar = variables.getAt('CANNOSCALE')
    if (cannoscaleVar instanceof AcDbDictionaryVar && cannoscaleVar.value) {
      db.cannoscale = cannoscaleVar.value
    }
  }

  /**
   * Reads ANNOALLVISIBLE from AcDbVariableDictionary → DICTIONARYVAR.
   */
  private finishAnnoallvisible(variables: AcDbDictionary, db: AcDbDatabase) {
    const annoVar = variables.getAt('ANNOALLVISIBLE')
    if (!(annoVar instanceof AcDbDictionaryVar) || annoVar.value == null) return
    const raw = String(annoVar.value).trim()
    db.annoallvisible = raw !== '0' && raw.toLowerCase() !== 'false'
  }

  /** Reads optional object arrays that newer libredwg-web builds may expose. */
  private optionalObjectArray<T>(
    model: DwgDatabase,
    key: string
  ): T[] | undefined {
    const objects = model.objects as Record<string, unknown>
    const value = objects[key]
    return Array.isArray(value) ? (value as T[]) : undefined
  }

  private processCommonObjectAttrs(
    object: DwgCommonObject,
    dbObject: AcDbObject
  ) {
    dbObject.objectId = object.handle
    if (object.ownerHandle != null) {
      dbObject.ownerId = object.ownerHandle
    }
  }

  /**
   * Groups entities by their `type` property and flattens the result into a single array.
   *
   * The order of `type` groups follows the order in which they first appear in the input array.
   * Items within each group preserve their original order.
   *
   * This runs in O(n) time, which is generally faster than sorting when you
   * don't care about alphabetical order of types.
   *
   * @param entities - The array of entities to group and flatten.
   *
   * @returns A new array of entities grouped by their `type` property.
   */
  private groupAndFlattenByType(entities: DwgEntity[]) {
    const groups: Record<string, DwgEntity[]> = {}
    const order: string[] = []

    for (const entity of entities) {
      if (!groups[entity.type]) {
        groups[entity.type] = []
        order.push(entity.type)
      }
      groups[entity.type].push(entity)
    }

    const result: DwgEntity[] = []
    for (const type of order) {
      // Avoid push(...group): large same-type groups hit apply arg limits.
      const group = groups[type]
      for (let i = 0; i < group.length; i++) {
        result.push(group[i])
      }
    }
    return result
  }

  private isModelSpace(name: string) {
    return name && name.toUpperCase() == MODEL_SPACE
  }

  private normalizeHeaderStringValue(value: unknown) {
    if (typeof value !== 'string') return undefined
    const trimmed = value.trim()
    return trimmed.length > 0 ? trimmed : undefined
  }

  /**
   * Coerces a LibreDWG header value to a 3D point when it looks like one.
   * Needed because some UCS direction fields are mistyped as `number` upstream.
   */
  private asHeaderPoint3d(
    value: unknown
  ): { x: number; y: number; z: number } | undefined {
    if (
      value != null &&
      typeof value === 'object' &&
      typeof (value as { x?: unknown }).x === 'number' &&
      typeof (value as { y?: unknown }).y === 'number' &&
      typeof (value as { z?: unknown }).z === 'number'
    ) {
      return value as { x: number; y: number; z: number }
    }
    return undefined
  }

  private processSortentsTables(model: DwgDatabase, db: AcDbDatabase) {
    const tables = this.optionalObjectArray<DwgSortentsTableObject>(
      model,
      'SORTENTSTABLE'
    )
    if (!tables?.length) return

    const normalize = (handle?: string) =>
      handle ? String(handle).trim().toUpperCase() : ''

    for (const raw of tables) {
      const handle = normalize(raw.handle)
      if (!handle) continue
      const sortents = new AcDbSortentsTable()
      sortents.database = db
      sortents.objectId = handle
      sortents.blockId = normalize(raw.blockOwnerHandle)
      sortents.setEntries(
        (raw.ents ?? []).map(entry => ({
          entityId: entry.entityHandle,
          sortHandle: entry.sortHandle
        }))
      )
      const ownerId = normalize(raw.ownerHandle)
      db.objects.sortentsTable.setAt(handle, sortents)
      if (ownerId && ownerId !== '0') {
        sortents.ownerId = ownerId
      }
    }
  }
}
