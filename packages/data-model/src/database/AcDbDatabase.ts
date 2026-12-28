/* eslint-disable simple-import-sort/imports */
import {
  AcCmColor,
  AcCmColorMethod,
  AcCmEventManager,
  AcCmTaskError,
  AcCmTransparency
} from '@mlightcad/common'

import { AcDbDxfFiler } from '../base/AcDbDxfFiler.js'
import {
  AcDbObject,
  AcDbObjectId,
  TEMP_OBJECT_ID_PREFIX,
  acdbAssignWorkingDatabase
} from '../base/AcDbObject.js'
import { AcDbOpenMode } from '../base/AcDbOpenMode.js'
import { AcDbDuplicateRecordCloning } from '../base/AcDbDuplicateRecordCloning.js'
import { AcDbDeepCloneType, AcDbIdMapping } from '../base/AcDbIdMapping.js'
import { AcDbDatabaseCloner } from './AcDbDatabaseCloner.js'
import type { AcDbTypedValue } from '../base/AcDbTypedValue.js'
import { AcDbRegenerator } from '../converter/AcDbRegenerator.js'
import {
  AcDbConverterType,
  AcDbDatabaseConverterManager,
  AcDbFileType
} from './AcDbDatabaseConverterManager.js'
import { AcDbEntity } from '../entity/AcDbEntity.js'
import { AcDbPolyline } from '../entity/AcDbPolyline.js'
import { AcDbUnknownEntity } from '../entity/AcDbUnknownEntity.js'
import { AcDbHatchAssociationIndex } from './AcDbHatchAssociationIndex.js'
import {
  ACAD_APPID,
  ACDB_COMPAREHATCH_DEFAULT,
  ACDB_COMPAREHATCH_MAX,
  ACDB_COMPAREHATCH_MIN,
  ACDB_MIRRTEXT_DEFAULT,
  ACDB_MIRRTEXT_MAX,
  ACDB_MIRRTEXT_MIN,
  ACDB_COMPARERCMARGIN_DEFAULT,
  ACDB_COMPARERCMARGIN_MAX,
  ACDB_COMPARERCMARGIN_MIN,
  ACDB_COMPARETEXT_DEFAULT,
  ACDB_COMPARETEXT_MAX,
  ACDB_COMPARETEXT_MIN,
  ACDB_COMPARETOLERANCE_DEFAULT,
  ACDB_COMPARETOLERANCE_MAX,
  ACDB_COMPARETOLERANCE_MIN,
  ACDB_UCSICON_DEFAULT,
  ACDB_SORTENTS_DEFAULT,
  ACDB_SORTENTS_MAX,
  ACDB_SORTENTS_MIN,
  ACDB_WORLDUCS_DEFAULT,
  ACDB_WORLDUCS_MAX,
  ACDB_WORLDUCS_MIN,
  acdbCoerceIntegerSysVar,
  acdbIsWorldUcs,
  ACTIVE_VPORT_NAME,
  ByBlock,
  ByLayer,
  DEFAULT_MLEADER_STYLE,
  DEFAULT_MLINE_STYLE,
  DEFAULT_LINE_TYPE,
  DEFAULT_TEXT_STYLE,
  MLIGHTCAD_APPID
} from '../misc/AcDbConstants.js'
import { acdbInitializeBlankLayouts } from '../misc/acdbInitializeBlankLayouts.js'
import { AcDbAngleUnits } from '../misc/AcDbAngleUnits.js'
import { AcDbDataGenerator } from '../misc/AcDbDataGenerator.js'
import { ACDB_DRAW_CIRCLE_SIDES_DRAFT } from '../misc/AcDbDrawTessellate.js'
import { AcDbFormatter } from '../misc/AcDbFormatter.js'
import { AcDbLinearUnits } from '../misc/AcDbLinearUnits.js'
import { AcDbUnitsValue } from '../misc/AcDbUnitsValue.js'
import { AcDbDictionary } from '../object/AcDbDictionary.js'
import { AcDbDictionaryVar } from '../object/AcDbDictionaryVar.js'
import { AcDbAssocManager } from '../object/assoc/AcDbAssocManager.js'
import { AcDbGroup } from '../object/AcDbGroup.js'
import { AcDbLayerFilter } from '../object/AcDbLayerFilter.js'
import { AcDbLayerIndex } from '../object/AcDbLayerIndex.js'
import { AcDbSpatialFilter } from '../object/AcDbSpatialFilter.js'
import { AcDbMLeaderStyle } from '../object/AcDbMLeaderStyle.js'
import { AcDbMlineStyle } from '../object/AcDbMlineStyle.js'
import { AcDbVisualStyle } from '../object/AcDbVisualStyle.js'
import { AcDbAnnotScaleObjectContextData } from '../object/AcDbAnnotScaleObjectContextData.js'
import { AcDbRasterImageDef } from '../object/AcDbRasterImageDef.js'
import { AcDbScale } from '../object/AcDbScale.js'
import { AcDbSortentsTable } from '../object/AcDbSortentsTable.js'
import { AcDbXrecord } from '../object/AcDbXrecord.js'
import { AcLyLayerFilterTree } from '../ly/AcLyLayerFilterTree.js'
import {
  ACAD_LAYERFILTERS_NAME,
  ACLY_DICTIONARY_NAME,
  acdbLayerGroupsToResultBuffer,
  acdbSerializeLayerFilterTree,
  type AcDbSerializedFilterNode
} from '../ly/AcLyLayerFilterIO.js'
import { acdbBytesToHexString } from '../misc/proxyGraphic/index.js'
import { AcDbBlockTable } from './AcDbBlockTable.js'
import { AcDbBlockTableRecord } from './AcDbBlockTableRecord.js'
import {
  AcDbConversionStage,
  AcDbStageStatus
} from './AcDbDatabaseConverter.js'
import type { AcDbConversionProgressCallback } from './AcDbDatabaseConverter.js'
import { AcDbOpenDatabaseError } from './AcDbOpenDatabaseError.js'
import { AcDbDimStyleTable } from './AcDbDimStyleTable.js'
import { AcDbDimStyleTableRecord } from './AcDbDimStyleTableRecord.js'
import { AcDbLayerTable } from './AcDbLayerTable.js'
import {
  AcDbLayerTableRecord,
  AcDbLayerTableRecordAttrs
} from './AcDbLayerTableRecord.js'
import { AcDbLinetypeTable } from './AcDbLinetypeTable.js'
import { AcDbLinetypeTableRecord } from './AcDbLinetypeTableRecord.js'
import { AcDbTextStyleTable } from './AcDbTextStyleTable.js'
import { AcDbTextStyleTableRecord } from './AcDbTextStyleTableRecord.js'
import { AcDbUcsTable } from './AcDbUcsTable.js'
import { AcDbViewTable } from './AcDbViewTable.js'
import { AcDbViewportTable } from './AcDbViewportTable.js'
import { AcDbViewportTableRecord } from './AcDbViewportTableRecord.js'
import {
  AcGeBox3d,
  AcGeCircArc2d,
  AcGeMatrix3d,
  AcGePoint3d,
  AcGePoint3dLike
} from '@mlightcad/geometry-engine'
import { AcDbDwgVersion } from './AcDbDwgVersion.js'
import type { AcDbClass } from './AcDbClass.js'
import { AcGiArrowType, AcGiLineWeight } from '@mlightcad/graphic-interface'
import { AcDbRegAppTable } from './AcDbRegAppTable.js'
import { AcDbRegAppTableRecord } from './AcDbRegAppTableRecord.js'
import { AcDbSysVarManager, AcDbSysVarType } from './AcDbSysVarManager.js'
import { AcDbSystemVariables } from './AcDbSystemVariables.js'
import { AcDbLayout } from '../object/layout/AcDbLayout.js'
import { AcDbLayoutDictionary } from '../object/layout/AcDbLayoutDictionary.js'
import { AcDbSymbolTable } from './AcDbSymbolTable.js'
import { AcDbLookupObjectNotFoundError } from './transaction/AcDbLookupObjectNotFoundError.js'
import { AcDbDatabaseTransactionManager } from './transaction/AcDbDatabaseTransactionManager.js'
import { acdbDxfObjectRecordName } from '../dxf/AcDbDxfObjectRecordName.js'

/** OBJECTS-section records chosen for one DXF export. */
interface AcDbDxfObjectsPlan {
  /** Records in write order; the named object dictionary comes first. */
  records: Array<{ object: AcDbObject; type: string }>
  /** XRecords not owned by a written dictionary, listed in MLIGHT_XRECORD. */
  looseXrecords: AcDbXrecord[]
  /** Upper-case handles of every OBJECTS record written. */
  writtenObjectIds: Set<string>
  /** Re-add ACAD_MLEADERSTYLE to the root dictionary after writing. */
  restoreMLeaderRoot: boolean
}

/**
 * HEADER variables {@link AcDbDatabase.dxfOut} writes from the live model.
 * Verbatim copies preserved from the source file are never written for these.
 */
const DXF_HEADER_NATIVE_VARS = new Set([
  '$ACADVER',
  '$HANDSEED',
  '$DWGCODEPAGE',
  '$INSUNITS',
  '$LUNITS',
  '$LUPREC',
  '$UNITMODE',
  '$MEASUREMENT',
  '$LTSCALE',
  '$LWDISPLAY',
  '$CELTSCALE',
  '$CELWEIGHT',
  '$CECOLOR',
  '$TILEMODE',
  '$PSLTSCALE',
  '$CLAYER',
  '$CELTYPE',
  '$CETRANSPARENCY',
  '$CMLSTYLE',
  '$CMLSCALE',
  '$CMLEADERSTYLE',
  '$HPCOLOR',
  '$HPBACKGROUNDCOLOR',
  '$HPLAYER',
  '$HPTRANSPARENCY',
  '$TEXTSTYLE',
  '$DIMSTYLE',
  '$ANGBASE',
  '$ANGDIR',
  '$AUNITS',
  '$AUPREC',
  '$EXTMIN',
  '$EXTMAX',
  '$PDMODE',
  '$PDSIZE',
  '$SORTENTS',
  '$OSMODE',
  '$ORTHOMODE',
  '$MIRRTEXT',
  '$NORTHDIRECTION',
  '$FILLETRAD',
  '$CHAMFERA',
  '$CHAMFERB',
  '$CHAMFERC',
  '$CHAMFERD',
  '$UCSBASE',
  '$UCSFOLLOW',
  '$UCSICON',
  '$UCSNAME',
  '$UCSORG',
  '$UCSXDIR',
  '$UCSYDIR'
])
// $UCSFOLLOW / $UCSICON remain native HEADER names for DXF I/O, but live on
// VPORT *Active (ObjectARX), not as AcDbDatabase fields.

/**
 * Event arguments for object events in the dictionary.
 */
export interface AcDbDictObjectEventArgs {
  /** The database that triggered the event */
  database: AcDbDatabase
  /** The object (or objects) involved in the event */
  object: AcDbObject | AcDbObject[]
  /** The key name of the object */
  key: string
}

/**
 * Event arguments for entity-related events.
 */
export interface AcDbEntityEventArgs {
  /** The database that triggered the event */
  database: AcDbDatabase
  /** The entity (or entities) involved in the event */
  entity: AcDbEntity | AcDbEntity[]
}

/**
 * Event arguments for layer-related events.
 */
export interface AcDbLayerEventArgs {
  /** The database that triggered the event */
  database: AcDbDatabase
  /** The layer involved in the event */
  layer: AcDbLayerTableRecord
}

/**
 * Event arguments for layer modification events.
 */
export interface AcDbLayerModifiedEventArgs extends AcDbLayerEventArgs {
  /** The changes made to the layer */
  changes: Partial<AcDbLayerTableRecordAttrs>
}

/**
 * The stage of opening one drawing file
 */
export type AcDbOpenFileStage = 'FETCH_FILE' | 'CONVERSION'

/**
 * Event arguments for progress events during database operations.
 */
export interface AcDbProgressdEventArgs {
  /** The database that triggered the event */
  database: AcDbDatabase
  /** The progress percentage (0-100) */
  percentage: number
  /** The current stage of opening one drawing file */
  stage: AcDbOpenFileStage
  /** The current sub stage */
  subStage?: AcDbConversionStage
  /** The status of the current sub stage */
  subStageStatus: AcDbStageStatus
  /**
   * Store data associated with the current sub stage. Its meaning of different sub stages
   * are as follows.
   * - 'PARSE' stage: statistics of parsing task
   * - Any stage with {@link subStageStatus} `'ERROR'`: `{ code, message, stage? }`
   *
   * Note: For now, 'PARSE' sub stages use this field only, except on errors.
   */
  data?: unknown
}

/**
 * Event arguments when opening a drawing database fails.
 */
export interface AcDbOpenFailedEventArgs {
  /** The database that failed to open */
  database: AcDbDatabase
  /** Structured failure information */
  error: AcDbOpenDatabaseError
}

/**
 * Options for reading a drawing database.
 *
 * These options control how a drawing database is opened and processed.
 */
export interface AcDbOpenDatabaseOptions {
  /**
   * Opens the drawing database in read-only mode.
   *
   * When true, the database will be opened in read-only mode, preventing
   * any modifications to the database content.
   */
  readOnly?: boolean

  /**
   * The minimum number of items in one chunk.
   *
   * If this value is greater than the total number of entities in the
   * drawing database, the total number is used. This controls how the
   * database processing is broken into chunks for better performance.
   */
  minimumChunkSize?: number

  /**
   * Timeout for web worker parsing in milliseconds.
   *
   * This option is used only when the selected converter parses the drawing
   * file in a web worker. If omitted, the converter-level timeout is used.
   */
  timeout?: number

  /**
   * Override the text encoding used to decode text content (layer names,
   * annotations, text entities, block attributes, ...).
   *
   * When omitted, the encoding is auto-detected from the file (DXF reads
   * `$DWGCODEPAGE`; DWG reads the header code page). When provided, it wins
   * over auto-detection — for example `'cp949'` or `'euc-kr'` for Korean
   * drawings whose declared code page is missing or wrong.
   */
  encoding?: string

  /**
   * System variables to override in the database.
   *
   * This allows overriding system variable values when opening a database.
   * For example, to disable line weight display regardless of the database's
   * stored value, set { 'lwdisplay': false }.
   *
   * The keys are system variable names (case-insensitive), and values can be
   * number, boolean, or string types.
   */
  sysVars?: Record<string, number | boolean | string>

  /**
   * Whether entities on non-plottable ("no-plot") layers are drawn.
   *
   * - `true` (default): desktop AutoCAD editor semantics — no-plot layers remain
   *   visible on screen (Defpoints, viewport frames on `*-NPLT`, etc.).
   * - `false`: web/publish viewer semantics (e.g. BIM 360 / ACC) — entities on
   *   no-plot layers are omitted from display.
   */
  drawNoPlotLayers?: boolean

  /**
   * Maximum number of segments used to tessellate a full circle when drawing.
   *
   * Lower values use less GPU memory and produce smaller HTML exports; higher
   * values look smoother on large arcs. Clamped to the DXF VPORT range
   * `[{@link AcGeCircArc2d.MIN_CIRCLE_SIDES}, {@link AcGeCircArc2d.MAX_CIRCLE_SIDES}]`.
   * When omitted, {@link ACDB_DRAW_CIRCLE_SIDES_DRAFT} (50) is used so
   * AutoCAD's common VIEWRES 1000 is not applied accidentally.
   *
   * Short arcs still use fewer segments than a full circle.
   */
  circleSides?: number

  /**
   * File name of the drawing being opened, including extension (for example `Plan.dwg`).
   *
   * When provided, updates the read-only **DWGNAME** system variable for this database.
   */
  fileName?: string
}

/**
 * Interface defining the tables available in a drawing database.
 *
 * This interface provides access to all the symbol tables in the database,
 * including block table, dimension style table, linetype table, text style table,
 * layer table, and viewport table.
 */
export interface AcDbTables {
  /** Registered application name table */
  readonly appIdTable: AcDbRegAppTable
  /** Block table containing block definitions */
  readonly blockTable: AcDbBlockTable
  /** Dimension style table containing dimension style definitions */
  readonly dimStyleTable: AcDbDimStyleTable
  /** Linetype table containing linetype definitions */
  readonly linetypeTable: AcDbLinetypeTable
  /** Text style table containing text style definitions */
  readonly textStyleTable: AcDbTextStyleTable
  /** UCS table containing named user coordinate systems */
  readonly ucsTable: AcDbUcsTable
  /** View table containing named view definitions */
  readonly viewTable: AcDbViewTable
  /** Layer table containing layer definitions */
  readonly layerTable: AcDbLayerTable
  /** Viewport table containing viewport definitions */
  readonly viewportTable: AcDbViewportTable
}

/**
 * Options used to specify default data to create
 */
export interface AcDbCreateDefaultDataOptions {
  layer?: boolean
  lineType?: boolean
  textStyle?: boolean
  dimStyle?: boolean
  layout?: boolean
}

/**
 * Appends one entity or a batch to `target`. Not `push(...items)`: a batch
 * can hold hundreds of thousands of entities (undoing a large import), which
 * exceeds the engine's argument limit and throws "Maximum call stack size
 * exceeded".
 */
function appendAll(target: AcDbEntity[], entity: AcDbEntity | AcDbEntity[]) {
  if (!Array.isArray(entity)) {
    target.push(entity)
    return
  }
  for (let i = 0; i < entity.length; i++) {
    target.push(entity[i])
  }
}

/**
 * The AcDbDatabase class represents an AutoCAD drawing file.
 *
 * Each AcDbDatabase object contains the various header variables, symbol tables,
 * table records, entities, and objects that make up the drawing. The AcDbDatabase
 * class has member functions to allow access to all the symbol tables, to read
 * and write to DWG files, to get or set database defaults, to execute various
 * database-level operations, and to get or set all header variables.
 *
 * @example
 * ```typescript
 * const database = new AcDbDatabase();
 * await database.read(dxfData, { readOnly: true });
 * const entities = database.tables.blockTable.modelSpace.entities;
 * ```
 */
/**
 * DXF record name → C++ class name of the ObjectDBX classes data-model can
 * create natively (CLASSES section entries, app name `ObjectDBX Classes`).
 */
const ACDB_OBJECTDBX_CLASSES: Record<string, string> = {
  ACDBASSOCNETWORK: 'AcDbAssocNetwork',
  ACDBASSOCACTION: 'AcDbAssocAction',
  ACDBASSOCARRAYACTIONBODY: 'AcDbAssocArrayActionBody',
  ACDBASSOCDEPENDENCY: 'AcDbAssocDependency',
  ACDBASSOCVERTEXACTIONPARAM: 'AcDbAssocVertexActionParam',
  ACDBASSOCEDGEACTIONPARAM: 'AcDbAssocEdgeActionParam'
}

export class AcDbDatabase extends AcDbObject {
  /** Sequence counter for default unsaved drawing names (Drawing1.dwg, Drawing2.dwg, ...). */
  private static _unsavedDrawingSequence = 0

  /** Version of the database */
  private _version: AcDbDwgVersion
  /**
   * Drawing code page name from `$DWGCODEPAGE` (e.g. `ANSI_1252`, `UTF-8`).
   * Used when writing pre-R2007 DXF so text encoding matches the header.
   */
  private _dwgCodePage: string | undefined
  /** Angle base for the database */
  private _angbase: number
  /** Angle direction for the database */
  private _angdir: number
  /** Angle units for the database */
  private _aunits: AcDbAngleUnits
  /** Angular display precision (AUPREC), used with {@link AcDbDatabase.aunits | AUNITS}. */
  private _auprec: number
  /** Linear unit display format (LUNITS) for coordinates and distances. */
  private _lunits: AcDbLinearUnits
  /** Linear display precision (LUPREC), used with {@link lunits}. */
  private _luprec: number
  /** Current entity color */
  private _cecolor: AcCmColor
  /** Current entity linetype scale */
  private _celtscale: number
  /** Current entity linetype name */
  private _celtype: string
  /** Current entity line weight value */
  private _celweight: AcGiLineWeight
  /** Current entity transparency level */
  private _cetransparency: AcCmTransparency
  /** Current layer for the database */
  private _clayer: string
  /** Current multiline style for newly created MLINE entities */
  private _cmlstyle: string
  /** Current multiline scale for newly created MLINE entities */
  private _cmlscale: number
  /** Current multileader style for newly created MLEADER entities */
  private _cmleaderstyle: string
  /** Default background color for newly created hatch patterns */
  private _hpbackgroundcolor: AcCmColor
  /** Default color for newly created hatches */
  private _hpcolor: AcCmColor
  /** Default layer for newly created hatches and fills */
  private _hplayer: string
  /** Default transparency for newly created hatches and fills */
  private _hptransparency: AcCmTransparency
  /** Current text style name for the database */
  private _textstyle: string
  /** Current dimension style name for the database ($DIMSTYLE) */
  private _dimstyle: string
  /** The extents of current Model Space */
  private _extents: AcGeBox3d
  /** Insertion units for the database */
  private _insunits: AcDbUnitsValue
  /** Feet-inch / fractional delimiter style (UNITMODE) */
  private _unitmode: number
  /** Legacy metric vs imperial flag (MEASUREMENT) */
  private _measurement: number
  /** Global linetype scale */
  private _ltscale: number
  /** The flag whether to display line weight */
  private _lwdisplay: boolean
  /** TILEMODE: 1 = model space active, 0 = paper space */
  private _tilemode: number
  /** PSLTSCALE: paper space linetype scaling */
  private _psltscale: boolean
  /** Point display mode */
  private _pdmode: number
  /** Point display size */
  private _pdsize: number
  /** Running object snap mode bitmask */
  private _osmode: number
  /** Orthogonal mode flag (ORTHOMODE): 0 = off, 1 = on */
  private _orthomode: number
  /** MIRRTEXT: whether TEXT/MTEXT are truly mirrored by MIRROR (0 = readable) */
  private _mirrtext: number
  /** NORTHDIRECTION: angle from WCS Y axis to grid north (radians) */
  private _northdirection: number
  /** FILLETRAD: current 2D fillet radius */
  private _filletrad: number
  /** CHAMFERA: first chamfer distance (CHAMMODE = 0) */
  private _chamfera: number
  /** CHAMFERB: second chamfer distance (CHAMMODE = 0) */
  private _chamferb: number
  /** CHAMFERC: chamfer length (CHAMMODE = 1) */
  private _chamferc: number
  /** CHAMFERD: chamfer angle in degrees (CHAMMODE = 1) */
  private _chamferd: number
  /** COMPAREHATCH: whether hatch objects are included in drawing comparison */
  private _comparehatch: number
  /** COMPARERCMARGIN: revision-cloud offset around comparison change sets */
  private _comparercmargin: number
  /** COMPARETEXT: whether text objects are included in drawing comparison */
  private _comparetext: number
  /** COMPARETOLERANCE: decimal-place geometric tolerance for drawing comparison */
  private _comparetolerance: number
  /** UCSBASE: named UCS used as the base for orthographic UCS settings */
  private _ucsbase: string
  /** UCSNAME: current UCS name (empty when unnamed) */
  private _ucsname: string
  /** UCSORG: current UCS origin in WCS */
  private _ucsorg: AcGePoint3d
  /** UCSXDIR: current UCS X direction */
  private _ucsxdir: AcGePoint3d
  /** UCSYDIR: current UCS Y direction */
  private _ucsydir: AcGePoint3d
  /** WORLDUCS: whether the current UCS matches the WCS */
  private _worlducs: number
  /** SORTENTS: object sorting bitflags ($SORTENTS, default 127) */
  private _sortents: number
  /** Tables in the database */
  private _tables: AcDbTables
  /** Class definitions from DXF CLASSES / DWG class table (needed for proxy entities). */
  private _classes: AcDbClass[] = []
  /** Nongraphical objects in the database */
  private _objects: {
    readonly dictionary: AcDbDictionary<AcDbDictionary>
    readonly dictionaryVar: AcDbDictionary<AcDbDictionaryVar>
    readonly group: AcDbDictionary<AcDbGroup>
    readonly imageDefinition: AcDbDictionary<AcDbRasterImageDef>
    readonly layerFilter: AcDbDictionary<AcDbLayerFilter>
    readonly layerIndex: AcDbDictionary<AcDbLayerIndex>
    readonly spatialFilter: AcDbDictionary<AcDbSpatialFilter>
    readonly layout: AcDbLayoutDictionary
    readonly mleaderStyle: AcDbDictionary<AcDbMLeaderStyle>
    readonly mlineStyle: AcDbDictionary<AcDbMlineStyle>
    readonly visualStyle: AcDbDictionary<AcDbVisualStyle>
    readonly objectContextData: AcDbDictionary<AcDbAnnotScaleObjectContextData>
    readonly scale: AcDbDictionary<AcDbScale>
    readonly sortentsTable: AcDbDictionary<AcDbSortentsTable>
    readonly xrecord: AcDbDictionary<AcDbXrecord>
  }
  /** Current annotation scale name (CANNOSCALE), e.g. `"1:100"`. */
  private _cannoscale: string
  /** Uppercase dimstyle name → annotative model/paper scale factor. */
  private _dimStyleAnnotationScales = new Map<string, number>()
  /**
   * Whether annotative objects that do not support the current annotation
   * scale are still displayed (ANNOALLVISIBLE). Defaults to AutoCAD's `1`.
   */
  private _annoallvisible: boolean
  /** Current space (model space or paper space) */
  private _currentSpace?: AcDbBlockTableRecord
  /** The maximum handle value in the database, used for generating unique object IDs */
  private _maxHandle: number
  /**
   * BigInt-tracked maximum handle. Engages once handles exceed
   * {@link Number.MAX_SAFE_INTEGER}; beyond that point float increments no
   * longer advance (`x + 1 === x`) and handle generation would spin forever.
   */
  private _maxHandleBig?: bigint
  /** Global registry of committed object handles across all database-resident objects */
  private _handleRegistry = new Map<AcDbObjectId, AcDbObject>()
  /** Lazily created formatter for lengths, angles, and coordinates */
  private _formatter?: AcDbFormatter
  /**
   * When false, entities on non-plottable layers are not drawn (viewer semantics).
   * Set from {@link AcDbOpenDatabaseOptions.drawNoPlotLayers} when opening a database.
   */
  private _drawNoPlotLayers = true
  /**
   * Display tessellation side count for a full circle.
   * Set from {@link AcDbOpenDatabaseOptions.circleSides} when opening a database.
   */
  private _drawCircleSides = ACDB_DRAW_CIRCLE_SIDES_DRAFT
  /** Current drawing file name (**DWGNAME**), including extension. */
  private _dwgname: string
  /**
   * Drawing thumbnail preview image (DXF `THUMBNAILIMAGE` / DWG preview).
   * Raw image bytes (typically BMP/DIB or PNG), or `undefined` when absent.
   */
  private _thumbnailImage?: Uint8Array
  /**
   * DXF HEADER variables without a native model, kept verbatim in file order
   * and re-emitted by {@link dxfOut} (ezdxf keeps the whole HEADER section).
   */
  private _dxfHeaderExtras: Array<{ name: string; pairs: AcDbTypedValue[] }> =
    []
  /** DWG version value of the file {@link _dxfHeaderExtras} came from. */
  private _dxfHeaderExtrasVersion = 0
  /**
   * OBJECTS-section records without a native class, kept verbatim
   * ({@link AcDbUnknownObject}) and re-emitted by {@link dxfOut}.
   */
  private _dxfUnknownObjects: AcDbObject[] = []
  /**
   * Layer Properties Manager filter tree (`AcLy*` / .NET `LayerFilterTree`).
   * Distinct from {@link objects.layerFilter} (`AcDbLayerFilter` index objects).
   */
  private _layerFilters: AcLyLayerFilterTree

  /** Manages transactions and undo/redo for this database. */
  readonly transactionManager: AcDbDatabaseTransactionManager

  /**
   * Reverse index + live rebuild for associative hatch boundary soft-pointers
   * (DXF 97/330).
   */
  readonly hatchAssociationIndex: AcDbHatchAssociationIndex

  private _eventBatchDepth = 0
  private _pendingEntityAppended: AcDbEntity[] = []
  private _pendingEntityErased: AcDbEntity[] = []
  private _pendingDictObjectSet: { object: AcDbObject; key: string }[] = []
  private _pendingDictObjectErased: { object: AcDbObject; key: string }[] = []
  private _lastOpenError: AcDbOpenDatabaseError | null = null

  /**
   * Events that can be triggered by the database.
   *
   * These events allow applications to respond to various database operations
   * such as entity modifications, layer changes, and progress updates.
   */
  public readonly events = {
    /** Fired when an object is set to the dictionary */
    dictObjetSet: new AcCmEventManager<AcDbDictObjectEventArgs>(),
    /** Fired when an object in the dictionary is removed */
    dictObjectErased: new AcCmEventManager<AcDbDictObjectEventArgs>(),
    /** Fired when an entity is appended to the database */
    entityAppended: new AcCmEventManager<AcDbEntityEventArgs>(),
    /** Fired when an entity is modified in the database */
    entityModified: new AcCmEventManager<AcDbEntityEventArgs>(),
    /** Fired when an entity is erased from the database */
    entityErased: new AcCmEventManager<AcDbEntityEventArgs>(),
    /** Fired when a layer is appended to the database */
    layerAppended: new AcCmEventManager<AcDbLayerEventArgs>(),
    /** Fired when a layer is modified in the database */
    layerModified: new AcCmEventManager<AcDbLayerModifiedEventArgs>(),
    /** Fired when a layer is erased from the database */
    layerErased: new AcCmEventManager<AcDbLayerEventArgs>(),
    /** Fired during database opening operations to report progress */
    openProgress: new AcCmEventManager<AcDbProgressdEventArgs>(),
    /** Fired when {@link AcDbDatabase.read} or {@link AcDbDatabase.openUri} fails */
    openFailed: new AcCmEventManager<AcDbOpenFailedEventArgs>()
  }

  /**
   * Creates a new AcDbDatabase instance.
   */
  constructor() {
    super({ objectId: '0' })
    AcDbDatabase._unsavedDrawingSequence += 1
    this._dwgname = `Drawing${AcDbDatabase._unsavedDrawingSequence}.dwg`
    this._version = new AcDbDwgVersion('AC1014')
    this._dwgCodePage = undefined
    this._angbase = 0
    this._angdir = 0
    this._aunits = AcDbAngleUnits.DecimalDegrees
    this._auprec = 0
    this._lunits = AcDbLinearUnits.Decimal
    this._luprec = 4
    this._celtscale = 1
    this._cecolor = new AcCmColor()
    this._celtype = ByLayer
    this._celweight = AcGiLineWeight.ByLayer
    this._cetransparency = new AcCmTransparency()
    this._clayer = '0'
    this._cmlstyle = DEFAULT_MLINE_STYLE
    this._cmlscale = 1
    this._cmleaderstyle = DEFAULT_MLEADER_STYLE
    this._hpbackgroundcolor = new AcCmColor(AcCmColorMethod.None)
    this._hpcolor = this._cecolor.clone()
    this._hplayer = '.'
    this._hptransparency = new AcCmTransparency()
    this._textstyle = DEFAULT_TEXT_STYLE
    this._dimstyle = DEFAULT_TEXT_STYLE
    this._extents = new AcGeBox3d()
    // TODO: Default value is 1 (imperial) or 4 (metric)
    this._insunits = AcDbUnitsValue.Millimeters
    this._unitmode = 0
    this._measurement = 1
    this._ltscale = 1
    this._lwdisplay = false
    this._tilemode = 1
    this._psltscale = true
    this._cannoscale = '1:1'
    this._dimStyleAnnotationScales = new Map()
    // AutoCAD initial value of ANNOALLVISIBLE is 1 (show unsupported).
    this._annoallvisible = true
    this._pdmode = 0
    this._pdsize = 0
    this._osmode = 0
    this._orthomode = 0
    this._mirrtext = ACDB_MIRRTEXT_DEFAULT
    this._northdirection = 0
    this._filletrad = 0
    this._chamfera = 0
    this._chamferb = 0
    this._chamferc = 0
    this._chamferd = 0
    this._comparehatch = ACDB_COMPAREHATCH_DEFAULT
    this._comparercmargin = ACDB_COMPARERCMARGIN_DEFAULT
    this._comparetext = ACDB_COMPARETEXT_DEFAULT
    this._comparetolerance = ACDB_COMPARETOLERANCE_DEFAULT
    this._ucsbase = ''
    this._ucsname = ''
    this._ucsorg = new AcGePoint3d(0, 0, 0)
    this._ucsxdir = new AcGePoint3d(1, 0, 0)
    this._ucsydir = new AcGePoint3d(0, 1, 0)
    this._worlducs = ACDB_WORLDUCS_DEFAULT
    this._sortents = ACDB_SORTENTS_DEFAULT
    this._maxHandle = 0
    this._tables = {
      appIdTable: new AcDbRegAppTable(this),
      blockTable: new AcDbBlockTable(this),
      dimStyleTable: new AcDbDimStyleTable(this),
      linetypeTable: new AcDbLinetypeTable(this),
      textStyleTable: new AcDbTextStyleTable(this),
      ucsTable: new AcDbUcsTable(this),
      viewTable: new AcDbViewTable(this),
      layerTable: new AcDbLayerTable(this),
      viewportTable: new AcDbViewportTable(this)
    }
    this._objects = {
      dictionary: new AcDbDictionary(this),
      dictionaryVar: new AcDbDictionary(this),
      group: new AcDbDictionary(this),
      imageDefinition: new AcDbDictionary(this),
      layerFilter: new AcDbDictionary(this),
      layerIndex: new AcDbDictionary(this),
      spatialFilter: new AcDbDictionary(this),
      layout: new AcDbLayoutDictionary(this),
      mleaderStyle: new AcDbDictionary(this),
      mlineStyle: new AcDbDictionary(this),
      visualStyle: new AcDbDictionary(this),
      objectContextData: new AcDbDictionary(this),
      scale: new AcDbDictionary(this),
      sortentsTable: new AcDbDictionary(this),
      xrecord: new AcDbDictionary(this)
    }
    this._layerFilters = new AcLyLayerFilterTree()
    this.transactionManager = new AcDbDatabaseTransactionManager(this)
    this.hatchAssociationIndex = new AcDbHatchAssociationIndex(this)
    this.hatchAssociationIndex.attachListeners()
    this.registerBootstrapHandles()
  }

  /**
   * Gets all tables in this drawing database.
   *
   * @returns Object containing all the symbol tables in the database
   *
   * @example
   * ```typescript
   * const tables = database.tables;
   * const layers = tables.layerTable;
   * const blocks = tables.blockTable;
   * ```
   */
  get tables() {
    return this._tables
  }

  /**
   * Gets or sets class definitions from the drawing (DXF CLASSES / DWG class table).
   *
   * Proxy entities resolve their application class ID (group code **91**)
   * against this list (IDs start at 500 for the first entry).
   */
  get classes(): readonly AcDbClass[] {
    return this._classes
  }
  set classes(classes: readonly AcDbClass[]) {
    this._classes = classes.map(entry => ({ ...entry }))
  }

  /**
   * Gets all nongraphical objects in this drawing database.
   *
   * @returns Object containing all nongraphical objects in the database
   *
   * @example
   * ```typescript
   * const objects = database.objects;
   * const layout = objects.layout;
   * ```
   */
  get objects() {
    return this._objects
  }

  /**
   * Gets the Layer Properties Manager filter tree for this database.
   *
   * @remarks
   * Mirrors AutoCAD .NET `Database.LayerFilters` / ObjectARX `AcLy*` filters.
   * This is the property/group filter **tree**, not the flat
   * {@link objects.layerFilter} dictionary used by `AcDbLayerFilter` /
   * `AcDbLayerIndex`.
   *
   * Like AutoCAD, treat this value as retrieved by value: mutate the tree,
   * then assign it back via the setter if your workflow expects that pattern.
   *
   * @returns The current {@link AcLyLayerFilterTree}.
   *
   * @example
   * ```typescript
   * const tree = db.layerFilters;
   * const filter = new AcLyLayerFilter();
   * filter.name = 'Unlocked Layers';
   * filter.setFilterExpression('LOCKED=="False"');
   * tree.root.addNested(filter);
   * db.layerFilters = tree;
   * ```
   */
  get layerFilters(): AcLyLayerFilterTree {
    return this._layerFilters
  }

  /**
   * Sets the Layer Properties Manager filter tree for this database.
   *
   * @param value - New filter tree.
   */
  set layerFilters(value: AcLyLayerFilterTree) {
    this._layerFilters = value ?? new AcLyLayerFilterTree()
  }

  /**
   * Looks up a database-resident object by its object ID.
   *
   * Uses the global handle registry maintained by {@link registerObjectHandle}.
   *
   * @param id - Object identifier to resolve
   * @param _openErased - Reserved for erased-object support
   * @returns The matching object, or undefined if not found
   */
  getObjectById(id: AcDbObjectId, _openErased = false): AcDbObject | undefined {
    if (id === this.objectId) {
      return this
    }
    return this._handleRegistry.get(id)
  }

  /**
   * Creates an extension dictionary for `owner` and registers it in this database.
   *
   * Used by {@link AcDbObject.createExtensionDictionary}. Returns the existing
   * dictionary id when one is already attached.
   */
  createExtensionDictionaryFor(owner: AcDbObject): AcDbObjectId | undefined {
    const existingId = owner.extensionDictionary
    if (existingId) {
      return existingId
    }

    const dict = new AcDbDictionary(this)
    dict.database = this
    dict.ownerId = owner.objectId
    this.commitObjectHandle(dict)
    owner.extensionDictionary = dict.objectId
    return dict.objectId
  }

  /**
   * Returns true when the transaction manager is actively recording changes.
   *
   * Shortcut for {@link AcDbDatabaseTransactionManager.isRecording}.
   */
  isUndoRecording(): boolean {
    return this.transactionManager.isRecording()
  }

  /**
   * Opens a database object, preferring the active transaction when present.
   *
   * Editor shortcut: when a transaction is active, objects are opened through it
   * so mutations are tracked for undo. Otherwise falls back to {@link getObjectById}.
   */
  private openObject<T extends AcDbObject>(
    objectId: AcDbObjectId,
    mode: AcDbOpenMode
  ): T | undefined {
    const tr = this.transactionManager.currentTransaction()
    if (tr) {
      try {
        const opened = tr.getObject<T>(objectId, mode)
        if (opened) {
          return opened
        }
      } catch (error) {
        // Soft-pointers / unresolved ids: match the declared `T | undefined`
        // contract and fall through to getObjectById.
        if (!AcDbLookupObjectNotFoundError.is(error)) {
          throw error
        }
      }
    }
    return this.getObjectById(objectId) as T | undefined
  }

  /**
   * Opens a database object for read through the active transaction when present.
   *
   * Editor shortcut; see {@link openObject}.
   */
  openObjectForRead<T extends AcDbObject>(
    objectId: AcDbObjectId
  ): T | undefined {
    return this.openObject<T>(objectId, AcDbOpenMode.kForRead)
  }

  /**
   * Opens a database object for write through the active transaction when present.
   *
   * Editor shortcut; see {@link openObject}.
   */
  openObjectForWrite<T extends AcDbObject>(
    objectId: AcDbObjectId
  ): T | undefined {
    return this.openObject<T>(objectId, AcDbOpenMode.kForWrite)
  }

  /**
   * Opens an entity for read through the active transaction when present.
   *
   * Editor shortcut; see {@link openObject}.
   */
  openEntityForRead(
    entityOrId: AcDbObjectId | AcDbEntity
  ): AcDbEntity | undefined {
    const objectId =
      typeof entityOrId === 'string' ? entityOrId : entityOrId.objectId
    return this.openObjectForRead<AcDbEntity>(objectId)
  }

  /**
   * Opens an entity for write through the active transaction when present.
   *
   * Editor shortcut; see {@link openObject}.
   */
  openEntityForWrite(
    entityOrId: AcDbObjectId | AcDbEntity
  ): AcDbEntity | undefined {
    const objectId =
      typeof entityOrId === 'string' ? entityOrId : entityOrId.objectId
    return this.openObjectForWrite<AcDbEntity>(objectId)
  }

  /**
   * Runs a database mutation as one undoable operation.
   *
   * Editor shortcut: skips creating a new undo mark when the transaction manager
   * is already recording (nested editor operations). Otherwise wraps `fn` in
   * {@link AcDbDatabaseTransactionManager.runUndoable}.
   */
  runDatabaseEdit(label: string, fn: () => void): void {
    if (this.isUndoRecording()) {
      fn()
      return
    }

    this.transactionManager.runUndoable(label, fn)
  }

  /**
   * Returns the top-level named object dictionaries owned by this database.
   */
  getRootDictionaries(): AcDbDictionary[] {
    return [
      this.objects.dictionary,
      this.objects.dictionaryVar,
      this.objects.group,
      this.objects.imageDefinition,
      this.objects.layerFilter,
      this.objects.layerIndex,
      this.objects.spatialFilter,
      this.objects.layout,
      this.objects.mleaderStyle,
      this.objects.mlineStyle,
      this.objects.visualStyle,
      this.objects.objectContextData,
      this.objects.scale,
      this.objects.sortentsTable,
      this.objects.xrecord
    ]
  }

  /**
   * Begins suppressing database events until {@link endEventBatch} is called.
   */
  beginEventBatch(): void {
    this._eventBatchDepth++
  }

  /**
   * Ends event batching and dispatches accumulated entity and layer events when the outermost batch closes.
   */
  endEventBatch(): void {
    if (this._eventBatchDepth <= 0) {
      return
    }
    this._eventBatchDepth--
    if (this._eventBatchDepth === 0) {
      this.transactionManager.flushPendingEntityModifiedEvents()
      this.transactionManager.flushPendingLayerModifiedEvents()
      this.flushEventBatch()
    }
  }

  /**
   * Ends the outermost event batch, flushing `entityAppended` notifications in
   * chunks so converters can report ENTITY progress while the viewer adds/renders.
   *
   * Nested batches still require matching {@link endEventBatch} /
   * {@link endEventBatchChunked} calls; only the outermost close flushes.
   *
   * @param chunkSize - Max entities per `entityAppended` dispatch
   * @param onChunk - Called after each chunk with `(flushed, total)`
   */
  async endEventBatchChunked(
    chunkSize: number,
    onChunk?: (flushed: number, total: number) => void | Promise<void>
  ): Promise<void> {
    if (this._eventBatchDepth <= 0) {
      return
    }
    this._eventBatchDepth--
    if (this._eventBatchDepth !== 0) {
      return
    }

    this.transactionManager.flushPendingEntityModifiedEvents()
    this.transactionManager.flushPendingLayerModifiedEvents()

    const appended = this.orderAppendedEntitiesByDrawOrder(
      this._pendingEntityAppended
    )
    this._pendingEntityAppended = []
    const total = appended.length
    const size = Math.max(1, chunkSize)

    if (total === 0) {
      this.flushEventBatchRemainder()
      return
    }

    // Dispatch in chunks; if onChunk throws, still flush remaining appends and
    // erase/dict queues so catch paths calling endEventBatch() are not needed.
    let flushed = 0
    try {
      for (let i = 0; i < total; i += size) {
        const end = Math.min(i + size, total)
        const chunk = appended.slice(i, end)
        this.events.entityAppended.dispatch({
          database: this,
          entity: chunk
        })
        flushed = end
        if (onChunk) {
          await onChunk(end, total)
        }
      }
    } finally {
      if (flushed < total) {
        this.events.entityAppended.dispatch({
          database: this,
          entity: appended.slice(flushed)
        })
      }
      this.flushEventBatchRemainder()
    }
  }

  /**
   * Returns true when database events are being batched.
   */
  isEventBatched(): boolean {
    return this._eventBatchDepth > 0
  }

  /**
   * Dispatches or queues an entity-appended notification.
   *
   * @param entity - One entity or batch of entities added to model/paper space
   */
  notifyEntityAppended(entity: AcDbEntity | AcDbEntity[]): void {
    if (this.isEventBatched()) {
      appendAll(this._pendingEntityAppended, entity)
      return
    }
    this.events.entityAppended.dispatch({
      database: this,
      entity
    })
  }

  /**
   * Dispatches or queues an entity-erased notification.
   *
   * @param entity - One entity or batch of entities removed from model/paper space
   */
  notifyEntityErased(entity: AcDbEntity | AcDbEntity[]): void {
    if (this.isEventBatched()) {
      appendAll(this._pendingEntityErased, entity)
      return
    }
    this.events.entityErased.dispatch({
      database: this,
      entity
    })
  }

  /**
   * Dispatches or queues a dictionary-object-set notification.
   *
   * @param object - Object inserted or replaced in a named dictionary
   * @param key - Dictionary key under which the object is stored
   */
  notifyDictObjectSet(object: AcDbObject, key: string): void {
    if (this.isEventBatched()) {
      this._pendingDictObjectSet.push({ object, key })
      return
    }
    this.events.dictObjetSet.dispatch({
      database: this,
      object,
      key
    })
  }

  /**
   * Dispatches or queues a dictionary-object-erased notification.
   *
   * @param object - Object removed from a named dictionary
   * @param key - Dictionary key that previously referenced the object
   */
  notifyDictObjectErased(object: AcDbObject, key: string): void {
    if (this.isEventBatched()) {
      this._pendingDictObjectErased.push({ object, key })
      return
    }
    this.events.dictObjectErased.dispatch({
      database: this,
      object,
      key
    })
  }

  /**
   * Dispatches all notifications accumulated while event batching was active.
   *
   * Appended and erased entities are dispatched in batch arrays where applicable.
   */
  private flushEventBatch(): void {
    if (this._pendingEntityAppended.length > 0) {
      const appended = this.orderAppendedEntitiesByDrawOrder(
        this._pendingEntityAppended
      )
      this._pendingEntityAppended = []
      this.events.entityAppended.dispatch({
        database: this,
        entity: appended
      })
    }

    this.flushEventBatchRemainder()
  }

  /**
   * Reorders batched `entityAppended` items per owning block record according
   * to each block's `ACAD_SORTENTS` table so progressive viewer conversion
   * reserves draw-order bands in true draw order.
   */
  private orderAppendedEntitiesByDrawOrder(
    entities: readonly AcDbEntity[]
  ): AcDbEntity[] {
    if (entities.length <= 1 || this._sortents === 0) {
      return [...entities]
    }
    const groupsByOwner = new Map<string, AcDbEntity[]>()
    for (const entity of entities) {
      const ownerId = (entity.getAttrWithoutException('ownerId') ?? '')
        .trim()
        .toUpperCase()
      let group = groupsByOwner.get(ownerId)
      if (!group) {
        group = []
        groupsByOwner.set(ownerId, group)
      }
      group.push(entity)
    }

    let anyReordered = false
    const orderedByOwner = new Map<string, AcDbEntity[]>()
    for (const [ownerId, group] of groupsByOwner) {
      if (!ownerId || group.length <= 1) continue
      let owner = this.getObjectById(ownerId)
      if (!(owner instanceof AcDbBlockTableRecord)) {
        owner = undefined
        for (const btr of this.tables.blockTable.newIterator()) {
          if ((btr.objectId ?? '').trim().toUpperCase() === ownerId) {
            owner = btr
            break
          }
        }
      }
      if (!(owner instanceof AcDbBlockTableRecord)) continue
      const sortents = owner.getSortentsTable(false)
      if (!sortents || sortents.numEntries === 0) continue
      orderedByOwner.set(ownerId, sortents.getFullDrawOrder(group))
      anyReordered = true
    }

    if (!anyReordered) {
      return [...entities]
    }

    const cursors = new Map<string, number>()
    return entities.map(entity => {
      const ownerId = (entity.getAttrWithoutException('ownerId') ?? '')
        .trim()
        .toUpperCase()
      const ordered = orderedByOwner.get(ownerId)
      if (!ordered) return entity
      const idx = cursors.get(ownerId) ?? 0
      cursors.set(ownerId, idx + 1)
      return ordered[idx] ?? entity
    })
  }

  /** Flushes non-append batch queues (erase / dictionary) after entity appends. */
  private flushEventBatchRemainder(): void {
    if (this._pendingEntityErased.length > 0) {
      const erased = this._pendingEntityErased
      this._pendingEntityErased = []
      this.events.entityErased.dispatch({
        database: this,
        entity: erased
      })
    }

    if (this._pendingDictObjectSet.length > 0) {
      const dictSet = this._pendingDictObjectSet
      this._pendingDictObjectSet = []
      for (const { object, key } of dictSet) {
        this.events.dictObjetSet.dispatch({
          database: this,
          object,
          key
        })
      }
    }

    if (this._pendingDictObjectErased.length > 0) {
      const dictErased = this._pendingDictObjectErased
      this._pendingDictObjectErased = []
      for (const { object, key } of dictErased) {
        this.events.dictObjectErased.dispatch({
          database: this,
          object,
          key
        })
      }
    }
  }

  /**
   * Formatter for linear distances, point coordinates, and angles using this database's
   * **LUNITS**, **AUNITS**, and related system variables.
   *
   * @example
   * ```typescript
   * database.formatter.formatLength(12.3456);
   * database.formatter.formatPoint3d(point);
   * database.formatter.formatAngle(angleRadians, { showUnits: true });
   * ```
   */
  get formatter(): AcDbFormatter {
    return (this._formatter ??= new AcDbFormatter(this))
  }

  /**
   * Generates a new unique object ID (handle) for the database.
   * The handle is a hexadecimal string that increments from the current max handle.
   *
   * @returns A new unique object ID as a hexadecimal string
   *
   * @example
   * ```typescript
   * const newHandle = database.generateHandle();
   * console.log(`New handle: ${newHandle}`);
   * ```
   */
  generateHandle(): AcDbObjectId {
    if (this._maxHandleBig != null) {
      this._maxHandleBig += BigInt(1)
      return this._maxHandleBig.toString(16).toUpperCase()
    }
    if (this._maxHandle >= Number.MAX_SAFE_INTEGER) {
      // Float precision can no longer advance the counter; switch to BigInt.
      this._maxHandleBig = BigInt(this._maxHandle)
      return this.generateHandle()
    }
    this._maxHandle++
    return this._maxHandle.toString(16).toUpperCase()
  }

  /**
   * Generates a handle that is not already registered in this database.
   *
   * @internal
   */
  generateUniqueHandle(): AcDbObjectId {
    let handle = this.generateHandle()
    while (this.isHandleTaken(handle)) {
      handle = this.generateHandle()
    }
    return handle
  }

  /**
   * Initializes {@link generateHandle} from a DXF/DWG `$HANDSEED` value.
   *
   * `$HANDSEED` is the next handle AutoCAD would assign; internal `_maxHandle`
   * is kept one below that value.
   *
   * @param seed - Hexadecimal handle seed from the drawing header
   */
  initializeHandleSeed(seed: string) {
    const nextBig = BigInt('0x' + seed)
    if (nextBig <= BigInt(0)) {
      return
    }
    const baseline = nextBig - BigInt(1)
    if (baseline <= BigInt(Number.MAX_SAFE_INTEGER)) {
      if (this._maxHandleBig == null) {
        const value = Number(baseline)
        if (value > this._maxHandle) {
          this._maxHandle = value
        }
      }
      return
    }
    // Handle seeds beyond float-safe range must be tracked with BigInt.
    if (this._maxHandleBig == null || baseline > this._maxHandleBig) {
      this._maxHandleBig = baseline
    }
  }

  /**
   * Adopts a handle from an external drawing when it is still available.
   *
   * When the preferred handle is already registered to another object, a new
   * unique handle is generated instead.
   *
   * @internal
   */
  adoptExternalHandle(
    object: AcDbObject,
    preferredId: AcDbObjectId
  ): AcDbObjectId {
    this.releaseObjectHandle(object)
    if (
      preferredId &&
      !preferredId.startsWith(TEMP_OBJECT_ID_PREFIX) &&
      !this.isHandleTaken(preferredId)
    ) {
      object.objectId = preferredId
      this.registerObjectHandle(object)
      this.updateMaxHandle(preferredId)
      return preferredId
    }
    return this.assignGeneratedHandle(object)
  }

  /**
   * Registers an object's current {@link AcDbObject.objectId} in the global handle map.
   *
   * @internal
   */
  registerObjectHandle(object: AcDbObject) {
    const objectId = object.objectId
    if (!objectId || objectId.startsWith(TEMP_OBJECT_ID_PREFIX)) {
      return
    }
    this._handleRegistry.set(objectId, object)
  }

  /**
   * Removes an object's handle from the global handle map.
   *
   * @internal
   */
  releaseObjectHandle(object: AcDbObject) {
    const objectId = object.objectId
    if (!objectId || objectId.startsWith(TEMP_OBJECT_ID_PREFIX)) {
      return
    }
    if (this._handleRegistry.get(objectId) === object) {
      this._handleRegistry.delete(objectId)
    }
  }

  /**
   * Returns true when a handle is already registered to another object.
   *
   * @internal
   */
  isHandleTaken(objectId: AcDbObjectId, except?: AcDbObject): boolean {
    if (!objectId || objectId.startsWith(TEMP_OBJECT_ID_PREFIX)) {
      return false
    }
    const owner = this._handleRegistry.get(objectId)
    return owner !== undefined && owner !== except
  }

  /**
   * Registers bootstrap tables, dictionaries, and the database object itself.
   */
  private registerBootstrapHandles() {
    this._handleRegistry.clear()
    this.registerObjectHandle(this)
    for (const table of [
      this._tables.blockTable,
      this._tables.dimStyleTable,
      this._tables.layerTable,
      this._tables.linetypeTable,
      this._tables.appIdTable,
      this._tables.textStyleTable,
      this._tables.ucsTable,
      this._tables.viewTable,
      this._tables.viewportTable
    ]) {
      this.registerObjectHandle(table)
    }
    for (const dictionary of [
      this._objects.dictionary,
      this._objects.dictionaryVar,
      this._objects.group,
      this._objects.imageDefinition,
      this._objects.layerFilter,
      this._objects.layerIndex,
      this._objects.spatialFilter,
      this._objects.layout,
      this._objects.mleaderStyle,
      this._objects.mlineStyle,
      this._objects.visualStyle,
      this._objects.objectContextData,
      this._objects.scale,
      this._objects.sortentsTable,
      this._objects.xrecord
    ]) {
      this.registerObjectHandle(dictionary)
    }
  }

  /**
   * Assigns a freshly generated unique handle to an object.
   *
   * @internal
   */
  private assignGeneratedHandle(object: AcDbObject): AcDbObjectId {
    const oldId = object.objectId
    this.releaseObjectHandle(object)
    const handle = this.generateUniqueHandle()
    object.objectId = handle
    this.registerObjectHandle(object)
    if (oldId && oldId !== handle) {
      this.updateMaxHandle(handle)
      // When a BTR is displaced by a later import claiming its handle, keep
      // child entity ownerIds in sync. Otherwise ATTDEF.isLooseInDrawingSpace
      // cannot resolve the owner BTR and may draw attribute tags into the
      // block render cache (overlapping INSERT ATTRIB values).
      if (object instanceof AcDbBlockTableRecord) {
        for (const entity of object.newIterator()) {
          if (entity.getAttrWithoutException('ownerId') === oldId) {
            entity.ownerId = handle
          }
        }
        // Keep AcDbLayout.blockTableRecordId in sync. Default Model/Layout1
        // BTRs often receive low generated handles; later ENTITIES with those
        // same handles displace the BTR and leave layouts pointing at the
        // usurping entity (setCurrentLayoutBtrId then throws).
        for (const layout of this._objects.layout.newIterator()) {
          if (layout.blockTableRecordId === oldId) {
            layout.blockTableRecordId = handle
          }
        }
        const normOld = oldId.trim().toUpperCase()
        for (const [, sortents] of this._objects.sortentsTable.entries()) {
          if (sortents.blockId === normOld) {
            sortents.blockId = handle
          }
        }
        if (object.extensionDictionary) {
          const extDict = this.getObjectById(object.extensionDictionary)
          if (
            extDict &&
            extDict.getAttrWithoutException('ownerId') === oldId
          ) {
            extDict.ownerId = handle
          }
        }
      }
      // When a layout is reminted, keep BTR.layoutId soft-pointers current so
      // heal / paper-space binding still recognizes the owning layout.
      if (object instanceof AcDbLayout) {
        for (const btr of this._tables.blockTable.newIterator()) {
          if (btr.layoutId === oldId) {
            btr.layoutId = handle
          }
        }
      }
      // Same for symbol tables / dictionaries: getIdAt requires ownerId ===
      // the container's objectId. A DXF *Model_Space with handle "2" displaces
      // the bootstrap block table (also "2"); without rewriting record
      // ownerIds, getIdAt("2") returns undefined and layouts fail to open
      // (https://github.com/mlightcad/realdwg-web/issues/233).
      if (object instanceof AcDbSymbolTable) {
        for (const record of object.newIterator(true)) {
          if (record.getAttrWithoutException('ownerId') === oldId) {
            record.ownerId = handle
          }
        }
      }
      if (object instanceof AcDbDictionary) {
        for (const entry of object.newIterator()) {
          if (entry.getAttrWithoutException('ownerId') === oldId) {
            entry.ownerId = handle
          }
        }
      }
    }
    return handle
  }

  /**
   * Updates the maximum handle value if the provided handle is greater.
   * This is called when setting an object's objectId from external sources (e.g., reading DXF/DWG).
   *
   * @param handle - The handle to check and potentially update maxHandle with
   *
   * @example
   * ```typescript
   * database.updateMaxHandle('1A2B');
   * ```
   */
  updateMaxHandle(handle: string): void {
    this.trackMaxHandle(handle)
  }

  /**
   * Records the maximum seen handle, staying float-precise below
   * {@link Number.MAX_SAFE_INTEGER} and switching to BigInt tracking above it.
   */
  private trackMaxHandle(handle: string): void {
    if (this._maxHandleBig != null) {
      // BigInt mode only engages for handles above float-safe range, so any
      // handle with fewer than 14 hex digits is guaranteed smaller — skip the
      // per-entity BigInt parse on the hot commit path.
      if (handle.length >= 14) {
        const big = BigInt('0x' + handle)
        if (big > this._maxHandleBig) {
          this._maxHandleBig = big
        }
      }
      return
    }

    const value = parseInt(handle, 16)
    if (isNaN(value)) {
      return
    }
    if (value > Number.MAX_SAFE_INTEGER) {
      this._maxHandleBig = BigInt('0x' + handle)
      return
    }
    if (value > this._maxHandle) {
      this._maxHandle = value
    }
  }

  /**
   * Commits an object's handle into the database.
   *
   * Generates a new handle when the object doesn't have one, when it is temporary,
   * or when a duplicate id exists in the target collection.
   *
   * @internal
   */
  commitObjectHandle(
    object: AcDbObject,
    hasId?: (id: AcDbObjectId) => boolean
  ) {
    const objectId = object.getAttrWithoutException('objectId')
    const tableDuplicate = hasId != null && objectId != null && hasId(objectId)
    const needsGenerated = !objectId || object.isTemp || tableDuplicate

    if (needsGenerated) {
      this.assignGeneratedHandle(object)
      return
    }

    const incumbent = this._handleRegistry.get(objectId)
    if (incumbent && incumbent !== object) {
      if (this.shouldPreserveIncomingHandle(object)) {
        this.assignGeneratedHandle(incumbent)
      } else {
        this.assignGeneratedHandle(object)
        return
      }
    }

    this.registerObjectHandle(object)
    this.updateMaxHandle(objectId)
  }

  /**
   * Returns true when an object already carries an explicit handle that should
   * be preserved over auto-generated registry occupants (typically DXF/DWG imports).
   */
  private shouldPreserveIncomingHandle(object: AcDbObject): boolean {
    return !object.isTemp
  }

  /**
   * Gets the object ID of the AcDbBlockTableRecord of the current space.
   *
   * Usually model space or paper space. Authoring modes such as Block Editor
   * may set this to a user block definition so appends notify the viewer.
   *
   * @returns The object ID of the current space
   *
   * @example
   * ```typescript
   * const currentSpaceId = database.currentSpaceId;
   * ```
   */
  get currentSpaceId() {
    if (!this._currentSpace) {
      this._currentSpace = this._tables.blockTable.modelSpace
    }
    return this._currentSpace.objectId
  }

  /**
   * Sets the current space by object ID.
   *
   * Accepts any block table record in the database (layout spaces or a block
   * definition used as the editing space).
   *
   * @param value - The object ID of the block table record to set as current space
   * @throws {Error} When the specified block table record ID doesn't exist
   *
   * @example
   * ```typescript
   * database.currentSpaceId = 'some-block-record-id';
   * ```
   */
  set currentSpaceId(value: AcDbObjectId) {
    const currentSpace = this.tables.blockTable.getIdAt(value)
    if (currentSpace == null) {
      throw new Error(
        `[AcDbDatabase] The specified block table record id '${value}' doesn't exist in the drawing database!`
      )
    } else {
      this._currentSpace = currentSpace
    }
  }

  /**
   * Angular unit **display and entry** format for the drawing (AutoCAD system variable **AUNITS**).
   *
   * This does not change how angles are stored internally (radians in geometry); it controls how
   * angles are formatted in the UI and how numeric angle input is interpreted, together with
   * {@link angbase} (**ANGBASE**) and {@link angdir} (**ANGDIR**).
   *
   * @returns Integer code matching {@link AcDbAngleUnits}:
   *
   * | Value | Meaning |
   * |------:|---------|
   * | `0` | **Decimal degrees** ??e.g. `45.5` |
   * | `1` | **Degrees/minutes/seconds** ??e.g. `45d30'15"` |
   * | `2` | **Gradians** ??e.g. `50g` (400 grads = full circle) |
   * | `3` | **Radians** ??e.g. `0.785398...` |
   * | `4` | **Surveyor's units** ??quadrant bearing notation (e.g. `N 45d30'15" E`) |
   *
   * @remarks
   * Prefer assigning {@link AcDbAngleUnits} enum members for readability instead of raw integers.
   *
   * @see {@link AcDbAngleUnits} for the canonical enum used by this codebase.
   * @see {@link https://help.autodesk.com/view/ACD/2027/ENU/?caas=caas/documentation/ACD/2014/ENU/files/GUID-C7C0F6A5-7982-43DB-97F9-5B9B0044E9FA-htm.html | AutoCAD Help: AUNITS}
   *
   * @example
   * ```typescript
   * const angleUnits = database.aunits;
   * ```
   */
  get aunits(): number {
    return this._aunits
  }

  /**
   * Sets **AUNITS** ??the angular unit display format (see {@link aunits} getter for value meanings).
   *
   * @param value - Integer `0`??4` per {@link AcDbAngleUnits}, or `undefined`/`null` coerced to `0` by the setter chain.
   *
   * @example
   * ```typescript
   * database.aunits = AcDbAngleUnits.DecimalDegrees;
   * ```
   */
  set aunits(value: number) {
    this.updateSysVar(
      AcDbSystemVariables.AUNITS,
      this._aunits,
      value ?? 0,
      nextValue => {
        this._aunits = nextValue
      }
    )
  }

  /**
   * Angular display precision for the drawing (**AUPREC**): how many decimal places (or equivalent)
   * are used when showing angles, in conjunction with {@link aunits}.
   *
   * AutoCAD typically uses integers in the range **0??**; behavior for other values is
   * implementation-defined in this library (stored as-is).
   *
   * @see {@link https://help.autodesk.com/view/ACD/2025/ENU/?guid=GUID-EE1ED20C-1096-4299-820F-83F1BC9B96F3 | AutoCAD Help: AUPREC}
   */
  get auprec(): number {
    return this._auprec
  }

  /**
   * Sets **AUPREC** ??angular display precision (see {@link auprec} getter).
   */
  set auprec(value: number) {
    this.updateSysVar(
      AcDbSystemVariables.AUPREC,
      this._auprec,
      value ?? 0,
      nextValue => {
        this._auprec = nextValue
      }
    )
  }

  /**
   * Linear unit **display and entry** format for coordinates and lengths (**LUNITS**).
   *
   * This does not set real-world drawing units for inserts (see {@link insunits}); it controls how
   * linear distances are shown and parsed (scientific, decimal, engineering, and so on).
   *
   * @returns Integer code matching {@link AcDbLinearUnits}:
   *
   * | Value | Meaning |
   * |------:|---------|
   * | `1` | **Scientific** |
   * | `2` | **Decimal** |
   * | `3` | **Engineering** (feet + decimal inches) |
   * | `4` | **Architectural** (feet + fractional inches) |
   * | `5` | **Fractional** |
   * | `6` | **Windows desktop** (processing / computational format) |
   *
   * @remarks
   * Prefer assigning {@link AcDbLinearUnits} enum members instead of raw integers.
   *
   * @see {@link AcDbLinearUnits}
   * @see {@link https://help.autodesk.com/view/ACD/2025/ENU/?guid=GUID-D7C80D1F-B1C0-44A9-898E-B3100FF391CB | AutoCAD Help: LUNITS}
   */
  get lunits(): number {
    return this._lunits
  }

  /**
   * Sets **LUNITS** ??linear display format (see {@link lunits} getter).
   *
   * @param value - Integer per {@link AcDbLinearUnits}, or coerced default {@link AcDbLinearUnits.Decimal} when `undefined`/`null`.
   */
  set lunits(value: number) {
    this.updateSysVar(
      AcDbSystemVariables.LUNITS,
      this._lunits,
      value ?? AcDbLinearUnits.Decimal,
      nextValue => {
        this._lunits = nextValue
      }
    )
  }

  /**
   * Linear display precision for the drawing (**LUPREC**): number of decimal places (or equivalent)
   * used when showing linear distances, together with {@link lunits}.
   *
   * AutoCAD typically uses integers in the range **0??**; initial value is commonly **4**.
   * Values outside that range are stored as-is by this library.
   *
   * @see {@link https://help.autodesk.com/view/ACD/2027/ENU/?guid=GUID-5FFF39D6-EFC7-49F5-B56A-6023EB5C0DE7 | AutoCAD Help: LUPREC}
   */
  get luprec(): number {
    return this._luprec
  }

  /**
   * Sets **LUPREC** ??linear display precision (see {@link luprec} getter).
   */
  set luprec(value: number) {
    this.updateSysVar(
      AcDbSystemVariables.LUPREC,
      this._luprec,
      value ?? 4,
      nextValue => {
        this._luprec = nextValue
      }
    )
  }

  /**
   * Gets the version of the database.
   *
   * @returns The version of the database
   *
   */
  get version(): AcDbDwgVersion {
    return this._version
  }

  /**
   * Sets the version of the database.
   *
   * @param value - The version value of the database
   */
  set version(value: string | number) {
    this.updateSysVar(
      AcDbSystemVariables.ACADVER,
      this._version,
      new AcDbDwgVersion(value),
      nextValue => {
        this._version = nextValue
      }
    )
  }

  /**
   * Gets the drawing code page name (`$DWGCODEPAGE`), when known.
   *
   * Populated from the HEADER when a DXF/DWG is read. Used by {@link dxfOut}
   * for pre-R2007 targets; R2007+ always writes `UTF-8`.
   */
  get dwgCodePage(): string | undefined {
    return this._dwgCodePage
  }

  /**
   * Sets the drawing code page name written as `$DWGCODEPAGE` for legacy DXF.
   *
   * @param value - Code page token such as `ANSI_1252` or `ANSI_936`
   */
  set dwgCodePage(value: string | undefined) {
    this._dwgCodePage = value?.trim() ? value.trim() : undefined
  }

  /**
   * Gets the drawing-units value for automatic scaling of blocks, images, or xrefs.
   *
   * This is the current INSUNITS value for the database.
   *
   * @returns The insertion units value
   *
   * @example
   * ```typescript
   * const insertionUnits = database.insunits;
   * ```
   */
  get insunits(): number {
    return this._insunits
  }

  /**
   * Sets the drawing-units value for automatic scaling.
   *
   * @param value - The new insertion units value
   *
   * @example
   * ```typescript
   * database.insunits = AcDbUnitsValue.Millimeters;
   * ```
   */
  set insunits(value: number) {
    // TODO: Default value is 1 (imperial) or 4 (metric)
    this.updateSysVar(
      AcDbSystemVariables.INSUNITS,
      this._insunits,
      value ?? 4,
      nextValue => {
        this._insunits = nextValue
      }
    )
  }

  /**
   * Controls how feet-inch and fractional linear values are delimited (**UNITMODE**).
   *
   * - `0`: Report format (for example `1'-3 1/2"`)
   * - `1`: Input format (for example `1'-3-1/2"`, fewer spaces)
   *
   * @see {@link https://help.autodesk.com/view/ACD/2027/ENU/?guid=GUID-C52134E8-10EB-4AE7-A0C0-8F798C68F823 | AutoCAD Help: UNITMODE}
   */
  get unitmode(): number {
    return this._unitmode
  }

  set unitmode(value: number) {
    this.updateSysVar(
      AcDbSystemVariables.UNITMODE,
      this._unitmode,
      value ?? 0,
      nextValue => {
        this._unitmode = nextValue
      }
    )
  }

  /**
   * Legacy drawing measurement system (**MEASUREMENT**): `0` = English, `1` = metric.
   *
   * When **INSUNITS** is unitless, this selects the default real-world unit family for labels.
   */
  get measurement(): number {
    return this._measurement
  }

  set measurement(value: number) {
    this.updateSysVar(
      AcDbSystemVariables.MEASUREMENT,
      this._measurement,
      value ?? 1,
      nextValue => {
        this._measurement = nextValue
      }
    )
  }

  /**
   * Gets the line type scale factor.
   *
   * @returns The line type scale factor
   *
   * @example
   * ```typescript
   * const lineTypeScale = database.ltscale;
   * ```
   */
  get ltscale(): number {
    return this._ltscale
  }

  /**
   * Sets the line type scale factor.
   *
   * @param value - The new line type scale factor
   *
   * @example
   * ```typescript
   * database.ltscale = 2.0;
   * ```
   */
  set ltscale(value: number) {
    this.updateSysVar(
      AcDbSystemVariables.LTSCALE,
      this._ltscale,
      value ?? 1,
      nextValue => {
        this._ltscale = nextValue
      }
    )
  }

  /**
   * Current annotation scale name (`CANNOSCALE`), e.g. `"1:100"`.
   */
  get cannoscale(): string {
    return this._cannoscale
  }
  set cannoscale(value: string) {
    this.updateSysVar(
      AcDbSystemVariables.CANNOSCALE,
      this._cannoscale,
      value || '1:1',
      nextValue => {
        this._cannoscale = nextValue
      }
    )
  }

  /**
   * Model-space feature scale (drawing units per paper unit) used by
   * annotative dimensions of `styleName`. Replaces DIMSCALE when present.
   */
  getDimStyleAnnotationScale(styleName: string): number | undefined {
    if (!styleName) return undefined
    return this._dimStyleAnnotationScales.get(styleName.trim().toUpperCase())
  }

  setDimStyleAnnotationScale(styleName: string, factor: number) {
    if (!styleName || !(factor > 0)) return
    this._dimStyleAnnotationScales.set(styleName.trim().toUpperCase(), factor)
  }

  /**
   * When `true`, annotative objects that do not support the current annotation
   * scale are still displayed (`ANNOALLVISIBLE`). Defaults to `true`, matching
   * AutoCAD's initial value.
   */
  get annoallvisible(): boolean {
    return this._annoallvisible
  }
  set annoallvisible(value: boolean) {
    // Coerce so status-bar toggles that write 0/1 still store a real boolean.
    const next = !!value
    this.updateSysVar(
      AcDbSystemVariables.ANNOALLVISIBLE,
      this._annoallvisible,
      next,
      nextValue => {
        this._annoallvisible = nextValue
      }
    )
  }

  /**
   * Gets the flag whether to display line weight.
   *
   * @returns The flag whether to display line weight.
   *
   * @example
   * ```typescript
   * const lineTypeScale = database.ltscale;
   * ```
   */
  get lwdisplay(): boolean {
    return this._lwdisplay
  }

  /**
   * Sets the flag whether to display line weight.
   *
   * @param value - The flag whether to display line weight.
   *
   * @example
   * ```typescript
   * database.lwdisplay = true;
   * ```
   */
  /**
   * Whether entities on non-plottable layers should be drawn.
   *
   * Configured via {@link AcDbOpenDatabaseOptions.drawNoPlotLayers} when the
   * database is opened. Defaults to `true`.
   */
  get drawNoPlotLayers() {
    return this._drawNoPlotLayers
  }

  /**
   * Display tessellation side count for a full circle.
   *
   * Configured via {@link AcDbOpenDatabaseOptions.circleSides} when the
   * database is opened. Defaults to {@link ACDB_DRAW_CIRCLE_SIDES_DRAFT}.
   */
  get drawCircleSides() {
    return this._drawCircleSides
  }
  set drawCircleSides(value: number) {
    this._drawCircleSides = AcGeCircArc2d.resolveCircleSides(value)
  }

  /**
   * Name of the current drawing file (**DWGNAME**), including extension.
   *
   * Read-only through the system-variable API; updated when a drawing is opened
   * or via {@link setDwgName} after save.
   *
   * @see https://help.autodesk.com/view/ACD/2023/ENU/?caas=caas/documentation/ACD/2014/ENU/files/GUID-A89861EF-5F4F-46C6-A1DB-9D985A3858C9-htm.html
   */
  get dwgname(): string {
    return this._dwgname
  }

  /**
   * Updates **DWGNAME** after opening or saving a drawing.
   *
   * @param value - Drawing file name, including extension.
   */
  setDwgName(value: string): void {
    const normalized = value.trim()
    if (!normalized) {
      return
    }

    this.updateSysVar(
      AcDbSystemVariables.DWGNAME,
      this._dwgname,
      normalized,
      nextValue => {
        this._dwgname = nextValue
      }
    )
  }

  /**
   * Gets or sets the drawing thumbnail preview image.
   *
   * Corresponds to AutoCAD .NET `Database.ThumbnailBitmap`, DXF
   * `THUMBNAILIMAGE` section (group codes 90/310), and the DWG file preview.
   * Stored as raw image bytes (typically BMP/DIB or PNG).
   *
   * @returns Thumbnail image bytes, or `undefined` when none exist.
   */
  /**
   * HEADER variables read from DXF that have no native model, in file order.
   * @internal
   */
  get dxfHeaderExtras(): ReadonlyArray<{
    name: string
    pairs: ReadonlyArray<AcDbTypedValue>
  }> {
    return this._dxfHeaderExtras
  }

  /** @internal Used by the DXF HEADER reader. */
  addDxfHeaderExtra(name: string, pairs: AcDbTypedValue[]) {
    const index = this._dxfHeaderExtras.findIndex(v => v.name === name)
    if (index >= 0) {
      this._dxfHeaderExtras[index] = { name, pairs }
    } else {
      this._dxfHeaderExtras.push({ name, pairs })
    }
    this._dxfHeaderExtrasVersion = this._version.value
  }

  /**
   * OBJECTS records read from DXF without a native class.
   * @internal
   */
  get dxfUnknownObjects(): ReadonlyArray<AcDbObject> {
    return this._dxfUnknownObjects
  }

  /** @internal Used by the DXF OBJECTS reader. */
  addDxfUnknownObject(object: AcDbObject) {
    this._dxfUnknownObjects.push(object)
  }

  /** @internal Used by the DXF HEADER reader. */
  clearDxfHeaderExtras() {
    this._dxfHeaderExtras = []
    this._dxfHeaderExtrasVersion = 0
  }

  get thumbnailImage(): Uint8Array | undefined {
    return this._thumbnailImage
  }
  set thumbnailImage(value: Uint8Array | undefined) {
    if (!value || value.length === 0) {
      this._thumbnailImage = undefined
      return
    }
    this._thumbnailImage = value
  }

  /**
   * Returns whether entities on the given layer should be drawn under the
   * current {@link drawNoPlotLayers} setting.
   *
   * Layer off/freeze visibility is handled separately by the viewer; this only
   * reflects the no-plot policy.
   */
  isLayerDrawable(layerName: string): boolean {
    if (this._drawNoPlotLayers) {
      return true
    }
    const layer = this.tables.layerTable.getAt(layerName)
    return layer == null || layer.isPlottable
  }

  set lwdisplay(value: boolean) {
    this.updateSysVar(
      AcDbSystemVariables.LWDISPLAY,
      this._lwdisplay,
      value ?? false,
      nextValue => {
        this._lwdisplay = nextValue
      }
    )
  }

  /**
   * TILEMODE: whether the Model tab or a paper-space layout is active.
   *
   * - `0`: Paper space (named layout) active
   * - `1`: Model space active (AutoCAD default)
   */
  get tilemode(): number {
    return this._tilemode
  }
  set tilemode(value: number) {
    this.updateSysVar(
      AcDbSystemVariables.TILEMODE,
      this._tilemode,
      value ?? 1,
      nextValue => {
        this._tilemode = nextValue
      }
    )
  }

  /**
   * CTAB: name of the current Model or layout tab.
   *
   * Reading returns the active layout name (default `"Model"`). Writing a
   * layout name activates that tab and syncs {@link tilemode} (`1` for Model,
   * `0` for paper-space layouts), matching AutoCAD SETVAR CTAB behavior.
   *
   * @see https://help.autodesk.com/view/CIV3D/2017/ENU/?guid=GUID-20529853-0C88-4417-8D8C-9783E9789BBC
   */
  get ctab(): string {
    const layout = this.objects.layout.getBtrIdAt(this.currentSpaceId)
    return layout?.layoutName || 'Model'
  }
  set ctab(value: string) {
    const name = String(value ?? 'Model')
    const layout = this.findLayoutNamed(name)
    if (!layout) {
      throw new Error(`Invalid CTAB value! Layout '${name}' not found.`)
    }
    if (!layout.blockTableRecordId) {
      throw new Error(
        `Invalid CTAB value! Layout '${layout.layoutName}' has no block table record.`
      )
    }
    const nextName = layout.layoutName
    const nextTilemode =
      layout.blockTableRecordId === this.tables.blockTable.modelSpace.objectId
        ? 1
        : 0
    this.updateSysVar(
      AcDbSystemVariables.CTAB,
      this.ctab,
      nextName,
      () => {
        this.currentSpaceId = layout.blockTableRecordId
        // Keep TILEMODE in the undo/event path when CTAB changes via SETVAR.
        this.updateSysVar(
          AcDbSystemVariables.TILEMODE,
          this._tilemode,
          nextTilemode,
          nextValue => {
            this._tilemode = nextValue
          }
        )
      }
    )
  }

  /**
   * Aligns {@link tilemode} with whether {@link currentSpaceId} is model space.
   *
   * Used by layout switching so TILEMODE tracks the active tab without going
   * through sysvar transaction / event plumbing.
   */
  alignTilemodeToCurrentSpace() {
    this._tilemode =
      this.currentSpaceId === this.tables.blockTable.modelSpace.objectId ? 1 : 0
  }

  /** PSLTSCALE: paper space linetype scaling. */
  get psltscale(): boolean {
    return this._psltscale
  }
  set psltscale(value: boolean) {
    this._psltscale = value
  }

  /**
   * Gets the color of new objects as they are created.
   *
   * @returns The current entity color
   *
   * @example
   * ```typescript
   * const currentColor = database.cecolor;
   * ```
   */
  get cecolor(): AcCmColor {
    return this._cecolor
  }

  /**
   * Sets the color of new objects as they are created.
   *
   * @param value - The new current entity color
   *
   * @example
   * ```typescript
   * database.cecolor = new AcCmColor(0xFF0000);
   * ```
   */
  set cecolor(value: AcCmColor) {
    this.updateSysVar(
      AcDbSystemVariables.CECOLOR,
      this._cecolor,
      value || 0,
      nextValue => {
        this._cecolor = nextValue.clone()
      }
    )
  }

  /**
   * The line type scaling for new objects relative to the ltscale setting. A line created with
   * celtscale = 2 in a drawing with ltscale set to 0.5 would appear the same as a line created
   * with celtscale = 1 in a drawing with ltscale = 1.
   */
  get celtscale(): number {
    return this._celtscale
  }
  set celtscale(value: number) {
    this.updateSysVar(
      AcDbSystemVariables.CELTSCALE,
      this._celtscale,
      value ?? 1,
      nextValue => {
        this._celtscale = nextValue
      }
    )
  }

  /**
   * The linetype of new objects as they are created.
   */
  get celtype(): string {
    return this._celtype
  }
  set celtype(value: string) {
    const nextValue = this.normalizeLinetypeName(value ?? ByLayer)
    this.updateSysVar(
      AcDbSystemVariables.CELTYPE,
      this._celtype,
      nextValue,
      normalizedValue => {
        this._celtype = normalizedValue
      }
    )
  }

  /**
   * The layer of new objects as they are created.
   */
  get celweight(): AcGiLineWeight {
    return this._celweight
  }
  set celweight(value: AcGiLineWeight) {
    this.updateSysVar(
      AcDbSystemVariables.CELWEIGHT,
      this._celweight,
      value ?? AcGiLineWeight.ByLayer,
      nextValue => {
        this._celweight = nextValue
      }
    )
  }

  /**
   * The transparency level of new objects as they are created.
   *
   * Can be ByLayer, ByBlock, or a value from 0 to 90 (percentage).
   */
  get cetransparency(): AcCmTransparency {
    return this._cetransparency
  }
  set cetransparency(value: AcCmTransparency) {
    this.updateSysVar(
      AcDbSystemVariables.CETRANSPARENCY,
      this._cetransparency,
      value ?? new AcCmTransparency(),
      nextValue => {
        this._cetransparency = nextValue.clone()
      }
    )
  }

  /**
   * The layer of new objects as they are created.
   */
  get clayer(): string {
    return this._clayer
  }
  set clayer(value: string) {
    this.updateSysVar(
      AcDbSystemVariables.CLAYER,
      this._clayer,
      value ?? '0',
      nextValue => {
        this._clayer = nextValue
      }
    )
  }

  /**
   * The multiline style name used for newly created MLINE entities.
   */
  get cmlstyle(): string {
    return this._cmlstyle
  }
  set cmlstyle(value: string) {
    this.updateSysVar(
      AcDbSystemVariables.CMLSTYLE,
      this._cmlstyle,
      value ?? DEFAULT_MLINE_STYLE,
      nextValue => {
        this._cmlstyle = nextValue
      }
    )
  }

  /**
   * The multiline scale used for newly created MLINE entities.
   */
  get cmlscale(): number {
    return this._cmlscale
  }
  set cmlscale(value: number) {
    this.updateSysVar(
      AcDbSystemVariables.CMLSCALE,
      this._cmlscale,
      value ?? 1,
      nextValue => {
        this._cmlscale = nextValue
      }
    )
  }

  /**
   * The multileader style name used for newly created MLEADER entities.
   */
  get cmleaderstyle(): string {
    return this._cmleaderstyle
  }
  set cmleaderstyle(value: string) {
    this.updateSysVar(
      AcDbSystemVariables.CMLEADERSTYLE,
      this._cmleaderstyle,
      value ?? DEFAULT_MLEADER_STYLE,
      nextValue => {
        this._cmleaderstyle = nextValue
      }
    )
  }

  /**
   * The default hatch background color string.
   */
  get hpbackgroundcolor(): AcCmColor {
    return this._hpbackgroundcolor
  }
  set hpbackgroundcolor(value: AcCmColor) {
    this.updateSysVar(
      AcDbSystemVariables.HPBACKGROUNDCOLOR,
      this._hpbackgroundcolor,
      value ?? new AcCmColor(AcCmColorMethod.None),
      nextValue => {
        this._hpbackgroundcolor = nextValue.clone()
      }
    )
  }

  /**
   * The default color string used for newly created hatches.
   */
  get hpcolor(): AcCmColor {
    return this._hpcolor
  }
  set hpcolor(value: AcCmColor) {
    this.updateSysVar(
      AcDbSystemVariables.HPCOLOR,
      this._hpcolor,
      value ?? this._cecolor,
      nextValue => {
        this._hpcolor = nextValue.clone()
      }
    )
  }

  /**
   * The default layer used for newly created hatches and fills.
   */
  get hplayer(): string {
    return this._hplayer
  }
  set hplayer(value: string) {
    this.updateSysVar(
      AcDbSystemVariables.HPLAYER,
      this._hplayer,
      value ?? '.',
      nextValue => {
        this._hplayer = nextValue
      }
    )
  }

  /**
   * The default transparency string used for newly created hatches and fills.
   */
  get hptransparency(): AcCmTransparency {
    return this._hptransparency
  }
  set hptransparency(value: AcCmTransparency) {
    this.updateSysVar(
      AcDbSystemVariables.HPTRANSPARENCY,
      this._hptransparency,
      value ?? new AcCmTransparency(),
      nextValue => {
        this._hptransparency = nextValue.clone()
      }
    )
  }

  /**
   * The text style name for new text objects.
   */
  get textstyle(): string {
    return this._textstyle
  }
  set textstyle(value: string) {
    this.updateSysVar(
      AcDbSystemVariables.TEXTSTYLE,
      this._textstyle,
      value ?? DEFAULT_TEXT_STYLE,
      nextValue => {
        this._textstyle = nextValue
      }
    )
  }

  /**
   * The dimension style name for new dimension objects (`$DIMSTYLE`).
   */
  get dimstyle(): string {
    return this._dimstyle
  }
  set dimstyle(value: string) {
    this.updateSysVar(
      AcDbSystemVariables.DIMSTYLE,
      this._dimstyle,
      value ?? DEFAULT_TEXT_STYLE,
      nextValue => {
        this._dimstyle = nextValue
      }
    )
  }

  /**
   * The zero (0) base angle with respect to the current UCS in radians.
   */
  get angbase(): number {
    return this._angbase
  }
  set angbase(value: number) {
    this.updateSysVar(
      AcDbSystemVariables.ANGBASE,
      this._angbase,
      value ?? 0,
      nextValue => {
        this._angbase = nextValue
      }
    )
  }

  /**
   * The direction of positive angles.
   * - 0: Counterclockwise
   * - 1: Clockwise
   */
  get angdir(): number {
    return this._angdir
  }
  set angdir(value: number) {
    this.updateSysVar(
      AcDbSystemVariables.ANGDIR,
      this._angdir,
      value ?? 0,
      nextValue => {
        this._angdir = nextValue
      }
    )
  }

  /**
   * The current Model Space EXTMAX value
   */
  get extmax(): AcGePoint3d {
    return this._extents.max
  }
  set extmax(value: AcGePoint3dLike) {
    if (value) {
      const oldExtMax = this._extents.max.clone()
      this._extents.expandByPoint(value)
      if (!this._extents.max.equals(oldExtMax)) {
        this.triggerSysVarChangedEvent(
          AcDbSystemVariables.EXTMAX,
          oldExtMax,
          this._extents.max
        )
      }
    }
  }

  /**
   * The current Model Space EXTMIN value
   */
  get extmin(): AcGePoint3d {
    return this._extents.min
  }
  set extmin(value: AcGePoint3dLike) {
    if (value) {
      const oldExtMin = this._extents.min.clone()
      this._extents.expandByPoint(value)
      if (!this._extents.min.equals(oldExtMin)) {
        this.triggerSysVarChangedEvent(
          AcDbSystemVariables.EXTMIN,
          oldExtMin,
          this._extents.min
        )
      }
    }
  }

  /**
   * The extents of current Model Space
   */
  get extents() {
    return this._extents
  }

  /**
   * Point display mode. Please get more details on value of this property from [this page](https://help.autodesk.com/view/ACDLT/2022/ENU/?guid=GUID-82F9BB52-D026-4D6A-ABA6-BF29641F459B).
   */
  get pdmode(): number {
    return this._pdmode
  }
  set pdmode(value: number) {
    this.updateSysVar(
      AcDbSystemVariables.PDMODE,
      this._pdmode,
      value ?? 0,
      nextValue => {
        this._pdmode = nextValue
      }
    )
  }

  /**
   * Point display size.
   * - 0: Creates a point at 5 percent of the drawing area height
   * - > 0: Specifies an absolute size
   * - < 0: Specifies a percentage of the viewport size
   */
  get pdsize(): number {
    return this._pdsize
  }
  set pdsize(value: number) {
    this.updateSysVar(
      AcDbSystemVariables.PDSIZE,
      this._pdsize,
      value ?? 0,
      nextValue => {
        this._pdsize = nextValue
      }
    )
  }

  /**
   * Running Object Snap (OSNAP) mode bitmask.
   */
  get osmode(): number {
    return this._osmode
  }
  set osmode(value: number) {
    this.updateSysVar(
      AcDbSystemVariables.OSMODE,
      this._osmode,
      value ?? 0,
      nextValue => {
        this._osmode = nextValue
      }
    )
  }

  /**
   * Orthogonal mode flag (ORTHOMODE). When on, cursor movement is constrained
   * to horizontal or vertical relative to the current UCS.
   */
  get orthomode(): number {
    return this._orthomode
  }
  set orthomode(value: number) {
    this.updateSysVar(
      AcDbSystemVariables.ORTHOMODE,
      this._orthomode,
      value ?? 0,
      nextValue => {
        this._orthomode = nextValue
      }
    )
  }

  /**
   * Whether TEXT / MTEXT / ATTRIB are truly mirrored by MIRROR (**MIRRTEXT**).
   *
   * - `0`: keep text readable after mirror (AutoCAD default)
   * - `1`: mirror text
   *
   * @see https://help.autodesk.com/view/ACD/2024/ENU/?guid=GUID-75AADC72-8BFA-4F42-BFD1-1852F3EE61DC
   */
  get mirrtext(): number {
    return this._mirrtext
  }
  set mirrtext(value: number) {
    const nextValue = acdbCoerceIntegerSysVar(
      'MIRRTEXT',
      value ?? ACDB_MIRRTEXT_DEFAULT,
      ACDB_MIRRTEXT_MIN,
      ACDB_MIRRTEXT_MAX
    )
    this.updateSysVar(
      AcDbSystemVariables.MIRRTEXT,
      this._mirrtext,
      nextValue,
      coerced => {
        this._mirrtext = coerced
      }
    )
  }

  /**
   * Angle between the WCS Y axis and grid north (**NORTHDIRECTION**), in
   * radians. Saved in the drawing. AutoCAD initial value is `0.0`.
   *
   * @see https://help.autodesk.com/view/CIV3D/2017/ENU/?guid=GUID-ABD3783D-4D11-40B0-9499-4FC7F42E155D
   */
  get northdirection(): number {
    return this._northdirection
  }
  set northdirection(value: number) {
    this.updateSysVar(
      AcDbSystemVariables.NORTHDIRECTION,
      this._northdirection,
      value ?? 0,
      nextValue => {
        this._northdirection = nextValue
      }
    )
  }

  /**
   * Current 2D fillet radius (**FILLETRAD**). Saved in the drawing.
   *
   * @see https://help.autodesk.com/cloudhelp/2025/ENU/AutoCAD-LT/files/GUID-BA2DD5FF-B663-48DB-95A8-6DEAFCEDDBF5.htm
   */
  get filletrad(): number {
    return this._filletrad
  }
  set filletrad(value: number) {
    this.updateSysVar(
      AcDbSystemVariables.FILLETRAD,
      this._filletrad,
      value ?? 0,
      nextValue => {
        this._filletrad = nextValue
      }
    )
  }

  /**
   * First chamfer distance when CHAMMODE is 0 (**CHAMFERA**).
   */
  get chamfera(): number {
    return this._chamfera
  }
  set chamfera(value: number) {
    this.updateSysVar(
      AcDbSystemVariables.CHAMFERA,
      this._chamfera,
      value ?? 0,
      nextValue => {
        this._chamfera = nextValue
      }
    )
  }

  /**
   * Second chamfer distance when CHAMMODE is 0 (**CHAMFERB**).
   */
  get chamferb(): number {
    return this._chamferb
  }
  set chamferb(value: number) {
    this.updateSysVar(
      AcDbSystemVariables.CHAMFERB,
      this._chamferb,
      value ?? 0,
      nextValue => {
        this._chamferb = nextValue
      }
    )
  }

  /**
   * Chamfer length when CHAMMODE is 1 (**CHAMFERC**).
   */
  get chamferc(): number {
    return this._chamferc
  }
  set chamferc(value: number) {
    this.updateSysVar(
      AcDbSystemVariables.CHAMFERC,
      this._chamferc,
      value ?? 0,
      nextValue => {
        this._chamferc = nextValue
      }
    )
  }

  /**
   * Chamfer angle in degrees when CHAMMODE is 1 (**CHAMFERD**).
   */
  get chamferd(): number {
    return this._chamferd
  }
  set chamferd(value: number) {
    this.updateSysVar(
      AcDbSystemVariables.CHAMFERD,
      this._chamferd,
      value ?? 0,
      nextValue => {
        this._chamferd = nextValue
      }
    )
  }

  /**
   * Whether hatch objects are included in drawing comparison (**COMPAREHATCH**).
   *
   * - `0`: Hatch objects are excluded (AutoCAD default)
   * - `1`: Hatch objects are included
   *
   * @see https://help.autodesk.com/view/ACD/2025/ENU/?guid=GUID-BBB5E4A0-B607-4898-9A6B-A65C51551EE5
   */
  get comparehatch(): number {
    return this._comparehatch
  }
  set comparehatch(value: number) {
    const nextValue = acdbCoerceIntegerSysVar(
      'COMPAREHATCH',
      value ?? ACDB_COMPAREHATCH_DEFAULT,
      ACDB_COMPAREHATCH_MIN,
      ACDB_COMPAREHATCH_MAX
    )
    this.updateSysVar(
      AcDbSystemVariables.COMPAREHATCH,
      this._comparehatch,
      nextValue,
      coerced => {
        this._comparehatch = coerced
      }
    )
  }

  /**
   * Offset between a change-set boundary and the revision cloud
   * (**COMPARERCMARGIN**). AutoCAD range is **1–25**; default is **5**.
   *
   * @see https://help.autodesk.com/view/ACD/2025/ENU/?guid=GUID-7A230058-048B-4EE6-949D-105AF6AC8E73
   */
  get comparercmargin(): number {
    return this._comparercmargin
  }
  set comparercmargin(value: number) {
    const nextValue = acdbCoerceIntegerSysVar(
      'COMPARERCMARGIN',
      value ?? ACDB_COMPARERCMARGIN_DEFAULT,
      ACDB_COMPARERCMARGIN_MIN,
      ACDB_COMPARERCMARGIN_MAX
    )
    this.updateSysVar(
      AcDbSystemVariables.COMPARERCMARGIN,
      this._comparercmargin,
      nextValue,
      coerced => {
        this._comparercmargin = coerced
      }
    )
  }

  /**
   * Whether text objects are included in drawing comparison (**COMPARETEXT**).
   *
   * - `0`: Text objects are excluded
   * - `1`: Text objects are included (AutoCAD default)
   *
   * @see https://help.autodesk.com/view/ACD/2025/ENU/?guid=GUID-1BE58261-FA5F-4914-BAC6-C1DF7E3D1E9C
   */
  get comparetext(): number {
    return this._comparetext
  }
  set comparetext(value: number) {
    const nextValue = acdbCoerceIntegerSysVar(
      'COMPARETEXT',
      value ?? ACDB_COMPARETEXT_DEFAULT,
      ACDB_COMPARETEXT_MIN,
      ACDB_COMPARETEXT_MAX
    )
    this.updateSysVar(
      AcDbSystemVariables.COMPARETEXT,
      this._comparetext,
      nextValue,
      coerced => {
        this._comparetext = coerced
      }
    )
  }

  /**
   * Decimal-place geometric tolerance used when comparing two drawings
   * (**COMPARETOLERANCE**). AutoCAD range is **0–14**; default is **6**.
   *
   * @see https://help.autodesk.com/view/ACD/2025/ENU/?guid=GUID-3131F7C8-7199-4EC5-9892-88C2D2A86F78
   */
  get comparetolerance(): number {
    return this._comparetolerance
  }
  set comparetolerance(value: number) {
    const nextValue = acdbCoerceIntegerSysVar(
      'COMPARETOLERANCE',
      value ?? ACDB_COMPARETOLERANCE_DEFAULT,
      ACDB_COMPARETOLERANCE_MIN,
      ACDB_COMPARETOLERANCE_MAX
    )
    this.updateSysVar(
      AcDbSystemVariables.COMPARETOLERANCE,
      this._comparetolerance,
      nextValue,
      coerced => {
        this._comparetolerance = coerced
      }
    )
  }

  /**
   * Named UCS used as the base for orthographic UCS settings (**UCSBASE**).
   * Empty string means World. Saved in the drawing.
   *
   * @see https://help.autodesk.com/cloudhelp/2027/ENU/AutoCAD-Core/files/GUID-1ACE78C5-459C-4BC1-85DA-18FC9C5FD572.htm
   */
  get ucsbase(): string {
    return this._ucsbase
  }
  set ucsbase(value: string) {
    this.updateSysVar(
      AcDbSystemVariables.UCSBASE,
      this._ucsbase,
      value ?? '',
      nextValue => {
        this._ucsbase = nextValue
      }
    )
  }

  /**
   * Object sorting methods bitmask (**SORTENTS** / `$SORTENTS`, range `0`–`127`,
   * default `127`). Saved in the drawing header.
   */
  get sortents(): number {
    return this._sortents
  }
  set sortents(value: number) {
    const nextValue = acdbCoerceIntegerSysVar(
      'SORTENTS',
      value ?? ACDB_SORTENTS_DEFAULT,
      ACDB_SORTENTS_MIN,
      ACDB_SORTENTS_MAX
    )
    this.updateSysVar(
      AcDbSystemVariables.SORTENTS,
      this._sortents,
      nextValue,
      coerced => {
        this._sortents = coerced
      }
    )
  }

  /**
   * Returns VPORT `*Active`, creating it with AutoCAD UCSICON default (`3`)
   * when missing. ObjectARX keeps **UCSICON** / **UCSFOLLOW** / **UCSVP** on
   * the viewport record, not on {@link AcDbDatabase}.
   */
  ensureActiveVport(): AcDbViewportTableRecord {
    const existing = this.tables.viewportTable.getActiveVport()
    if (existing) return existing
    const viewport = new AcDbViewportTableRecord()
    viewport.name = ACTIVE_VPORT_NAME
    viewport.setUcsIconSysVar(ACDB_UCSICON_DEFAULT)
    this.tables.viewportTable.add(viewport)
    return viewport
  }

  /**
   * Current UCS name for the active viewport (**UCSNAME**).
   * Empty when the UCS is unnamed. Read-only through {@link AcDbSysVarManager.setVar};
   * assign here when restoring UCS state (for example from DXF HEADER).
   *
   * @see https://help.autodesk.com/cloudhelp/2027/ENU/AutoCAD-Core/files/GUID-7F43D2F1-8AE0-4089-80B1-26EA037B0709.htm
   */
  get ucsname(): string {
    return this._ucsname
  }
  set ucsname(value: string) {
    this.updateSysVar(
      AcDbSystemVariables.UCSNAME,
      this._ucsname,
      value ?? '',
      nextValue => {
        this._ucsname = nextValue
      }
    )
  }

  /**
   * Origin of the current UCS in WCS (**UCSORG**). Read-only through
   * {@link AcDbSysVarManager.setVar}; assign here when restoring UCS state.
   *
   * @see https://help.autodesk.com/cloudhelp/2027/ENU/AutoCAD-Core/files/GUID-E74F3E89-C887-44EE-9369-F0ED67607169.htm
   */
  get ucsorg(): AcGePoint3d {
    return this._ucsorg
  }
  set ucsorg(value: AcGePoint3dLike) {
    const nextValue = new AcGePoint3d(value ?? { x: 0, y: 0, z: 0 })
    if (this._ucsorg.equals(nextValue)) return
    this.updateSysVar(
      AcDbSystemVariables.UCSORG,
      this._ucsorg,
      nextValue,
      coerced => {
        this._ucsorg = coerced
      }
    )
    this.syncWorldUcsFromCurrentUcs()
  }

  /**
   * X direction of the current UCS (**UCSXDIR**). Read-only through
   * {@link AcDbSysVarManager.setVar}; assign here when restoring UCS state.
   *
   * @see https://help.autodesk.com/cloudhelp/2027/ENU/AutoCAD-Core/files/GUID-F2A48D4C-47E8-4147-8580-C604351A8D27.htm
   */
  get ucsxdir(): AcGePoint3d {
    return this._ucsxdir
  }
  set ucsxdir(value: AcGePoint3dLike) {
    const nextValue = new AcGePoint3d(value ?? { x: 1, y: 0, z: 0 })
    if (this._ucsxdir.equals(nextValue)) return
    this.updateSysVar(
      AcDbSystemVariables.UCSXDIR,
      this._ucsxdir,
      nextValue,
      coerced => {
        this._ucsxdir = coerced
      }
    )
    this.syncWorldUcsFromCurrentUcs()
  }

  /**
   * Y direction of the current UCS (**UCSYDIR**). Read-only through
   * {@link AcDbSysVarManager.setVar}; assign here when restoring UCS state.
   *
   * @see https://help.autodesk.com/cloudhelp/2027/ENU/AutoCAD-Core/files/GUID-F2E99479-FC68-4460-BE1F-68383AC1BE98.htm
   */
  get ucsydir(): AcGePoint3d {
    return this._ucsydir
  }
  set ucsydir(value: AcGePoint3dLike) {
    const nextValue = new AcGePoint3d(value ?? { x: 0, y: 1, z: 0 })
    if (this._ucsydir.equals(nextValue)) return
    this.updateSysVar(
      AcDbSystemVariables.UCSYDIR,
      this._ucsydir,
      nextValue,
      coerced => {
        this._ucsydir = coerced
      }
    )
    this.syncWorldUcsFromCurrentUcs()
  }

  /**
   * Whether the current UCS coincides with the WCS (**WORLDUCS**).
   * Read-only through {@link AcDbSysVarManager.setVar}; kept in sync when
   * {@link ucsorg} / {@link ucsxdir} / {@link ucsydir} change. Not written to
   * the DXF HEADER.
   *
   * @see https://help.autodesk.com/cloudhelp/2027/ENU/AutoCAD-Core/files/GUID-2513B817-8652-49C9-87CE-9F44166F4453.htm
   */
  get worlducs(): number {
    return this._worlducs
  }
  set worlducs(value: number) {
    const nextValue = acdbCoerceIntegerSysVar(
      'WORLDUCS',
      value ?? ACDB_WORLDUCS_DEFAULT,
      ACDB_WORLDUCS_MIN,
      ACDB_WORLDUCS_MAX
    )
    this.updateSysVar(
      AcDbSystemVariables.WORLDUCS,
      this._worlducs,
      nextValue,
      coerced => {
        this._worlducs = coerced
      }
    )
  }

  /** Derives **WORLDUCS** from the current UCS origin and axes. */
  private syncWorldUcsFromCurrentUcs(): void {
    this.worlducs = acdbIsWorldUcs(this._ucsorg, this._ucsxdir, this._ucsydir)
      ? 1
      : 0
  }

  /**
   * The most recent failure from {@link read} or {@link openUri}, or `null` after a successful open.
   *
   * Useful when a caller catches no exception (for example a viewer that returns `false`)
   * but still needs to distinguish worker out-of-memory from other parse failures.
   */
  get lastOpenError(): AcDbOpenDatabaseError | null {
    return this._lastOpenError
  }

  /**
   * Reads drawing data from a string, ArrayBuffer, or typed-array view.
   *
   * This method parses the provided data and populates the database with
   * the resulting entities, tables, and objects. The method supports
   * both DXF and DWG file formats.
   *
   * @param data - The drawing data as a string, ArrayBuffer, or ArrayBufferView
   *   - For DXF files: Pass a string containing the DXF content, or bytes as
   *     an ArrayBuffer / Uint8Array (e.g. from `fetch` / `File` / `fs.readFile`)
   *   - For DWG files: Pass an ArrayBuffer or Uint8Array of the binary DWG data
   * @param options - Options for reading the database
   * @param fileType - The type of file being read (defaults to DXF)
   *
   * @example
   * ```typescript
   * // Reading a DXF file (string)
   * const database = new AcDbDatabase();
   * await database.read(dxfString, { readOnly: true }, AcDbFileType.DXF);
   *
   * // Reading a DXF file (Uint8Array / ArrayBuffer)
   * await database.read(
   *   new TextEncoder().encode(dxfString),
   *   { readOnly: true },
   *   AcDbFileType.DXF
   * );
   *
   * // Reading a DWG file (ArrayBuffer)
   * await database.read(dwgArrayBuffer, { readOnly: true }, AcDbFileType.DWG);
   * ```
   */
  async read(
    data: string | ArrayBuffer | ArrayBufferView,
    options: AcDbOpenDatabaseOptions,
    fileType: AcDbConverterType = AcDbFileType.DXF
  ) {
    const converter = AcDbDatabaseConverterManager.instance.get(fileType)
    if (converter == null)
      throw new Error(
        `Database converter for file type '${fileType}' isn't registered and can can't read this file!`
      )

    let buffer: ArrayBuffer
    if (typeof data === 'string') {
      const encoded = new TextEncoder().encode(data)
      buffer = encoded.buffer.slice(
        encoded.byteOffset,
        encoded.byteOffset + encoded.byteLength
      ) as ArrayBuffer
    } else if (data instanceof ArrayBuffer) {
      buffer = data
    } else if (ArrayBuffer.isView(data)) {
      // Copy the exact view range — Node Buffer / sliced Uint8Array may share
      // a larger underlying ArrayBuffer.
      buffer = data.buffer.slice(
        data.byteOffset,
        data.byteOffset + data.byteLength
      ) as ArrayBuffer
    } else {
      const openError = new AcDbOpenDatabaseError(
        'AcDbDatabase.read expects a string, ArrayBuffer, or ArrayBufferView',
        'unknown'
      )
      this._lastOpenError = openError
      this.events.openFailed.dispatch({ database: this, error: openError })
      throw openError
    }

    this.clear()
    this._lastOpenError = null
    this._drawNoPlotLayers = options?.drawNoPlotLayers ?? true
    this.drawCircleSides = options?.circleSides ?? ACDB_DRAW_CIRCLE_SIDES_DRAFT
    if (options?.fileName) {
      this.setDwgName(options.fileName)
    }

    // Ensure this database is the host working database for the duration of
    // conversion. Converters (including peer packages such as dxf-json-converter)
    // assign real handles on unbound objects; some entity getters still fall
    // back to the working database before append/add binds them.
    acdbAssignWorkingDatabase(this)

    try {
      await converter.read(buffer, this, {
        minimumChunkSize: (options && options.minimumChunkSize) || 10,
        progress: this.createConversionProgressHandler(),
        timeout: options?.timeout,
        encoding: options?.encoding,
        sysVars: options?.sysVars
      })
    } catch (error) {
      const openError = AcDbOpenDatabaseError.from(error)
      this._lastOpenError = openError
      this.events.openFailed.dispatch({ database: this, error: openError })
      throw openError
    }

    this._lastOpenError = null
    this.ensureDatabaseDefaults()
    // Done here rather than in a converter stage: DXF and DWG converters have
    // different pipelines, and this is the one place every file passes through.
    acdbInitializeBlankLayouts(this)
    this.hatchAssociationIndex.rebuildIndex()
  }

  private createConversionProgressHandler(): AcDbConversionProgressCallback {
    return async (
      percentage: number,
      stage: AcDbConversionStage,
      stageStatus: AcDbStageStatus,
      data?: unknown,
      taskError?: AcCmTaskError
    ) => {
      let progressData: unknown = data
      if (stageStatus === 'ERROR' && taskError) {
        const openError = AcDbOpenDatabaseError.fromTask(taskError)
        this._lastOpenError = openError
        progressData = {
          code: openError.code,
          message: openError.message,
          stage: openError.stage ?? stage
        }
      }

      this.events.openProgress.dispatch({
        database: this,
        percentage: percentage,
        stage: 'CONVERSION',
        subStage: stage,
        subStageStatus: stageStatus,
        data: progressData
      })
    }
  }

  /**
   * Read AutoCAD DXF or DWG drawing specified by the URL into the database object.
   * The method automatically detects the file type based on the URL extension:
   * - .dxf files are read as text using readAsText()
   * - .dwg files are read as binary data using readAsArrayBuffer()
   * @param url Input the URL linked to one AutoCAD DXF or DWG file
   * @param options Input options to read drawing data
   */
  async openUri(url: string, options: AcDbOpenDatabaseOptions): Promise<void> {
    this.events.openProgress.dispatch({
      database: this,
      percentage: 0,
      stage: 'FETCH_FILE',
      subStageStatus: 'START'
    })

    const response = await fetch(url)
    if (!response.ok) {
      this.events.openProgress.dispatch({
        database: this,
        percentage: 100,
        stage: 'FETCH_FILE',
        subStageStatus: 'ERROR'
      })
      throw new Error(
        `Failed to fetch file '${url}' with HTTP status code '${response.status}'!`
      )
    }

    const contentLength = response.headers.get('content-length')
    const totalBytes = contentLength ? parseInt(contentLength, 10) : null
    let loadedBytes = 0

    // Create a reader to track progress
    const reader = response.body?.getReader()
    if (!reader) {
      throw new Error('Failed to get response reader')
    }

    const chunks = []

    while (true) {
      const { done, value } = await reader.read()

      if (done) {
        break
      }

      chunks.push(value)
      loadedBytes += value.length

      // Calculate and report progress if we know the total size
      if (totalBytes !== null) {
        const percentage = Math.round((loadedBytes / totalBytes) * 100)
        this.events.openProgress.dispatch({
          database: this,
          percentage: percentage,
          stage: 'FETCH_FILE',
          subStageStatus: 'IN-PROGRESS'
        })
      }
    }

    // Combine all chunks into a single buffer
    const content = new Uint8Array(loadedBytes)
    let position = 0
    for (const chunk of chunks) {
      content.set(chunk, position)
      position += chunk.length
    }

    const fileName = this.getFileNameFromUri(url)
    if (fileName) {
      this.setDwgName(fileName)
    }
    const fileExtension = fileName.toLowerCase().split('.').pop()
    if (fileExtension === 'dwg') {
      // DWG files are binary, convert to ArrayBuffer
      await this.read(content.buffer, options, AcDbFileType.DWG)
    } else if (fileExtension === 'dxf') {
      await this.read(content.buffer, options, AcDbFileType.DXF)
    } else {
      await this.read(content.buffer, options, fileExtension)
    }

    this.events.openProgress.dispatch({
      database: this,
      percentage: 100,
      stage: 'FETCH_FILE',
      subStageStatus: 'END'
    })
  }

  /**
   * Exports the current database into DXF (ASCII string or binary bytes).
   *
   * The `fileName` parameter is kept for ObjectARX API parity. In this web
   * implementation the method returns the DXF payload instead of writing the
   * filesystem directly.
   *
   * @param _fileName - Kept for ObjectARX parity. Ignored in this implementation.
   * @param precision - Numeric precision used by the DXF filer.
   * @param version - Target DXF/DWG version name or value.
   * @param optionsOrThumbnail - Legacy boolean thumbnail flag, or options with
   *   `saveThumbnailImage` and `format: 'ascii' | 'binary'`.
   * @returns ASCII DXF string, or `Uint8Array` when format is `'binary'`.
   */
  dxfOut(
    _fileName?: string,
    precision: number = 16,
    version: AcDbDwgVersion | string | number = this.version.name,
    optionsOrThumbnail:
      | boolean
      | { saveThumbnailImage?: boolean; format?: 'ascii' | 'binary' } = false
  ): string | Uint8Array {
    this.ensureDatabaseDefaults()
    this.ensureDimStyleArrowBlocks()
    if (
      this._layerFilters.root.getNestedFilters().length > 0 &&
      !this.tables.layerTable.extensionDictionary
    ) {
      this.tables.layerTable.extensionDictionary = this.generateHandle()
    }

    const options =
      typeof optionsOrThumbnail === 'boolean'
        ? {
            saveThumbnailImage: optionsOrThumbnail,
            format: 'ascii' as const
          }
        : {
            saveThumbnailImage: optionsOrThumbnail.saveThumbnailImage ?? false,
            format: optionsOrThumbnail.format ?? 'ascii'
          }

    const outVersion =
      version instanceof AcDbDwgVersion ? version : new AcDbDwgVersion(version)
    const filer = new AcDbDxfFiler({
      database: this,
      precision,
      version: outVersion,
      outputFormat: options.format
    })
    filer.acisDataRecords = []

    // Undo/redo restores entities and blocks from snapshots that may predate
    // their association reactors; re-attach them before writing.
    AcDbAssocManager.linkLoadedObjects(this)

    const objectsPlan = filer.capabilities.supportsObjectsSection
      ? this.planDxfObjectsSection(filer)
      : undefined
    filer.writtenObjectIds = objectsPlan?.writtenObjectIds ?? new Set()
    this.ensureXDataAppIds(objectsPlan, filer.capabilities.supportsTransparency)

    this.writeDxfHeaderSection(filer)
    this.writeDxfClassesSection(filer, objectsPlan)
    this.writeDxfTablesSection(filer, outVersion)
    this.writeDxfBlocksSection(filer)
    this.writeDxfEntitiesSection(filer)
    this.writeDxfObjectsSection(filer, objectsPlan)
    this.writeDxfAcdsDataSection(filer)
    this.writeDxfThumbnailImageSection(filer, options.saveThumbnailImage)
    filer.writeStart('EOF')
    // `$HANDSEED` is written early in HEADER; patch it now that every handle
    // (including BLOCK/ENDBLK) has been assigned.
    filer.finalizeHandseed()
    return options.format === 'binary' ? filer.toBinary() : filer.toString()
  }

  /**
   * Triggers xxxAppended events with data in the database to redraw the associated viewer.
   */
  async regen() {
    const converter = new AcDbRegenerator(this)
    await converter.read(null as unknown as ArrayBuffer, this, {
      minimumChunkSize: 500,
      progress: this.createConversionProgressHandler()
    })
  }

  /**
   * Create default layer, line type, dimension type, text style and layout.
   * @param - Options to specify data to create
   */
  createDefaultData(
    options: AcDbCreateDefaultDataOptions = {
      layer: true,
      lineType: true,
      textStyle: true,
      dimStyle: true,
      layout: true
    }
  ) {
    const generator = new AcDbDataGenerator(this)

    // Create default layer
    if (options.layer) {
      generator.createDefaultLayer()
    }

    // Create default line type
    if (options.lineType) {
      generator.createDefaultLineType()
    }

    // Create default text style
    if (options.textStyle) {
      generator.createDefaultTextStyle()
    }

    // Create default dimension style
    if (options.dimStyle) {
      generator.createDefaultDimStyle()
    }

    // Create default layout for model space
    if (options.layout) {
      generator.createDefaultLayout()
    }
  }

  /**
   * Clones objects within this database.
   *
   * Mirrors `AcDbDatabase::deepCloneObjects()` in ObjectARX. Every entity in
   * `objectIds` is cloned and appended to the block table record `ownerId`.
   * Records the entities reference by name (layers, linetypes, styles, blocks)
   * are shared with the originals, except anonymous blocks such as dimension
   * blocks, which are copied so each clone owns its own definition.
   *
   * @param objectIds - Ids of the entities to clone.
   * @param ownerId - Id of the block table record that receives the clones.
   * @param idMap - Receives the source-to-clone id pairs.
   * @param _deferXlation - Accepted for ObjectARX compatibility; translation
   * always runs before this method returns.
   * @returns Ids of the clones, in the order of `objectIds`.
   * @throws Error when `ownerId` is not a block table record of this database.
   */
  deepCloneObjects(
    objectIds: AcDbObjectId[],
    ownerId: AcDbObjectId,
    idMap: AcDbIdMapping,
    _deferXlation = false
  ): AcDbObjectId[] {
    idMap.destDb ??= this
    if (idMap.deepCloneContext === AcDbDeepCloneType.kDcNone) {
      idMap.deepCloneContext = AcDbDeepCloneType.kDcObjects
    }
    return this.cloneObjectsInto(this, objectIds, ownerId, idMap)
  }

  /**
   * Clones objects from this database into another database.
   *
   * Mirrors `AcDbDatabase::wblockCloneObjects()` in ObjectARX: it is called on
   * the source database, `idMap.destDb` names the destination and `ownerId` is
   * a block table record of the destination. Every layer, linetype, text
   * style, dimension style, block definition (recursively), MLINE/MLEADER
   * style and image definition the entities need is cloned too. When the
   * destination already has a record with the same name, `drc` decides what
   * happens (see {@link AcDbDuplicateRecordCloning}).
   *
   * @param objectIds - Ids of the entities to clone.
   * @param ownerId - Id of the destination block table record.
   * @param idMap - Id mapping; `idMap.destDb` must be set.
   * @param drc - Duplicate record handling.
   * @param _deferXlation - Accepted for ObjectARX compatibility; translation
   * always runs before this method returns.
   * @returns Ids of the clones in the destination, in the order of `objectIds`.
   * @throws Error when `idMap.destDb` is missing or `ownerId` is not a block
   * table record of the destination.
   */
  wblockCloneObjects(
    objectIds: AcDbObjectId[],
    ownerId: AcDbObjectId,
    idMap: AcDbIdMapping,
    drc: AcDbDuplicateRecordCloning,
    _deferXlation = false
  ): AcDbObjectId[] {
    const dest = idMap.destDb
    if (!dest) {
      throw new Error('wblockCloneObjects requires idMap.destDb to be set.')
    }
    idMap.duplicateRecordCloning = drc
    if (idMap.deepCloneContext === AcDbDeepCloneType.kDcNone) {
      idMap.deepCloneContext = AcDbDeepCloneType.kDcWblkObjects
    }
    return this.cloneObjectsInto(dest, objectIds, ownerId, idMap)
  }

  /**
   * Writes the given entities, and everything they depend on, into a new
   * database.
   *
   * Mirrors the `AcDbDatabase::wblock(pOutputDb, outObjIds, basePoint)`
   * overload in ObjectARX, which COPYCLIP uses to fill the clipboard. The new
   * database gets default data (layer 0, Continuous, Standard styles) and the
   * entities keep their coordinates. The new database has no INSBASE header
   * variable, so callers that need a base point keep it themselves.
   *
   * @param objectIds - Ids of the entities to write. Defaults to all of model space.
   * @returns The new database.
   */
  wblock(objectIds?: AcDbObjectId[]): AcDbDatabase {
    const db = new AcDbDatabase()
    db.createDefaultData()
    db.insunits = this.insunits
    db.ltscale = this.ltscale
    const ids =
      objectIds ??
      Array.from(this.tables.blockTable.modelSpace.newIterator()).map(
        entity => entity.objectId
      )
    const idMap = new AcDbIdMapping(db, AcDbDeepCloneType.kDcWblkObjects)
    this.wblockCloneObjects(
      ids,
      db.tables.blockTable.modelSpace.objectId,
      idMap,
      AcDbDuplicateRecordCloning.Ignore
    )
    return db
  }

  /**
   * Inserts the model space of `sourceDb` into this database.
   *
   * Mirrors the `AcDbDatabase::insert()` overloads in ObjectARX, which
   * PASTECLIP and PASTEBLOCK use:
   * - With a transform, the model space entities of `sourceDb` are cloned into
   *   this model space and transformed. Returns the ids of the new entities.
   * - With a block name, a new block definition with that name is created
   *   from the model space of `sourceDb`. Returns the id of the new block
   *   table record.
   *
   * Records with a name this database already has are not imported: the
   * existing definition wins (`DRC_Ignore`), as in AutoCAD.
   *
   * @param transformOrBlockName - Transform to apply, or the name of the block to create.
   * @param sourceDb - Database to insert.
   * @param _preserveSourceDb - Accepted for ObjectARX compatibility; the
   * source database is never modified.
   * @throws Error when a block with `blockName` already exists.
   */
  insert(
    transform: AcGeMatrix3d,
    sourceDb: AcDbDatabase,
    preserveSourceDb?: boolean
  ): AcDbObjectId[]
  insert(
    blockName: string,
    sourceDb: AcDbDatabase,
    preserveSourceDb?: boolean
  ): AcDbObjectId
  insert(
    transformOrBlockName: AcGeMatrix3d | string,
    sourceDb: AcDbDatabase,
    _preserveSourceDb = true
  ): AcDbObjectId[] | AcDbObjectId {
    const entities = Array.from(
      sourceDb.tables.blockTable.modelSpace.newIterator()
    )
    const idMap = new AcDbIdMapping(
      this,
      AcDbDeepCloneType.kDcInsert,
      AcDbDuplicateRecordCloning.Ignore
    )

    if (typeof transformOrBlockName === 'string') {
      const blockTable = this.tables.blockTable
      if (blockTable.has(transformOrBlockName)) {
        throw new Error(`Block '${transformOrBlockName}' already exists.`)
      }
      const block = new AcDbBlockTableRecord({ name: transformOrBlockName })
      blockTable.add(block)
      new AcDbDatabaseCloner(sourceDb, this, idMap).cloneEntities(
        entities,
        block
      )
      return block.objectId
    }

    const clones = new AcDbDatabaseCloner(sourceDb, this, idMap).cloneEntities(
      entities,
      this.tables.blockTable.modelSpace,
      transformOrBlockName
    )
    return clones.map(clone => clone.objectId)
  }

  /** Shared implementation of deep and wblock object cloning. */
  private cloneObjectsInto(
    dest: AcDbDatabase,
    objectIds: AcDbObjectId[],
    ownerId: AcDbObjectId,
    idMap: AcDbIdMapping
  ): AcDbObjectId[] {
    const owner = dest.getObjectById(ownerId)
    if (!(owner instanceof AcDbBlockTableRecord)) {
      throw new Error(
        `Owner '${ownerId}' is not a block table record of the destination database.`
      )
    }
    const entities = objectIds
      .map(id => this.getObjectById(id))
      .filter((object): object is AcDbEntity => object instanceof AcDbEntity)
    const clones = new AcDbDatabaseCloner(this, dest, idMap).cloneEntities(
      entities,
      owner
    )
    return clones.map(clone => clone.objectId)
  }

  /**
   * Ensures style dictionaries contain defaults required by one entity type.
   *
   * This is primarily used during entity append so newly created entities can
   * immediately resolve their style references.
   *
   * @internal
   */
  ensureEntityStyleDefaults(entity: AcDbEntity) {
    if (entity.dxfTypeName === 'MLINE') {
      this.ensureMLineStyle(this._cmlstyle || DEFAULT_MLINE_STYLE)
    } else if (entity.dxfTypeName === 'MULTILEADER') {
      this.ensureMLeaderStyle(this._cmleaderstyle || DEFAULT_MLEADER_STYLE)
    } else if (entity.dxfTypeName === 'HATCH') {
      const hatch = entity as AcDbEntity & {
        applyPatternDefaultsFromSysVars?: (db: AcDbDatabase) => void
      }
      hatch.applyPatternDefaultsFromSysVars?.(this)
    }

    // Last: reading `entity.layer` materializes CLAYER for entities without an
    // explicit layer, which must not pre-empt sysvar defaults such as HPLAYER.
    this.ensureEntityLayer(entity)
  }

  /**
   * Creates the layer referenced by one entity when the layer table lacks it.
   *
   * AutoCAD creates such layers (color 7, Continuous, on, thawed) when it
   * loads a drawing whose entities reference undeclared layers, e.g. R12 DXF
   * files without a TABLES section. Doing it on append, before
   * `entityAppended` fires, lets viewers create the matching layer group
   * before they draw the entity (mlightcad/cad-viewer#901).
   */
  private ensureEntityLayer(entity: AcDbEntity) {
    const name = entity.layer
    if (!name || this.tables.layerTable.has(name)) {
      return
    }
    this.tables.layerTable.add(this.createDefaultLayerRecord(name))
  }

  /**
   * Builds a layer record with AutoCAD's defaults for a new layer.
   */
  private createDefaultLayerRecord(name: string) {
    const defaultColor = new AcCmColor()
    defaultColor.colorIndex = 7
    return new AcDbLayerTableRecord({
      name,
      standardFlags: 0,
      linetype: DEFAULT_LINE_TYPE,
      lineWeight: 0,
      isOff: false,
      color: defaultColor,
      isPlottable: true
    })
  }

  /**
   * Ensures the default text style exists in the text style table.
   *
   * This is invoked while converting STYLE records and again after a drawing
   * is fully opened so TEXT/MTEXT entities can resolve a style during
   * progressive rendering.
   */
  ensureTextStyleDefaults() {
    if (this.hasDefaultTextStyle()) {
      return
    }

    this.tables.textStyleTable.add(
      new AcDbTextStyleTableRecord({
        name: DEFAULT_TEXT_STYLE,
        standardFlag: 0,
        fixedTextHeight: 0,
        widthFactor: 1,
        obliqueAngle: 0,
        textGenerationFlag: 0,
        lastHeight: 0.2,
        font: 'SimKai',
        bigFont: '',
        extendedFont: 'SimKai'
      })
    )
  }

  private hasDefaultTextStyle() {
    const defaultNames = [DEFAULT_TEXT_STYLE, 'STANDARD']
    for (const name of defaultNames) {
      if (this.tables.textStyleTable.has(name)) {
        return true
      }
    }

    for (const record of this.tables.textStyleTable.newIterator()) {
      if (record.name.toUpperCase() === DEFAULT_TEXT_STYLE.toUpperCase()) {
        return true
      }
    }

    return false
  }

  /**
   * Creates the predefined arrow blocks named by dimension styles. They are
   * otherwise only created when a dimension is generated, and DXF references
   * them by handle, so the arrowhead of an unused style would be lost.
   */
  private ensureDimStyleArrowBlocks() {
    const predefined = new Set<string>(Object.values(AcGiArrowType))
    const generator = new AcDbDataGenerator(this)
    for (const style of this.tables.dimStyleTable.newIterator()) {
      const { dimblk, dimblk1, dimblk2, dimldrblk } = style
      for (const name of [dimblk, dimblk1, dimblk2, dimldrblk]) {
        if (name && predefined.has(name.toUpperCase())) {
          generator.ensureArrowBlock(name)
        }
      }
    }
  }

  /**
   * Ensures required default database data exists.
   *
   * This is used after opening a file (or before exporting) to fill in any
   * missing defaults such as layers, linetypes, text styles, dim styles,
   * viewports, layouts, and registered application IDs.
   */
  private ensureDatabaseDefaults() {
    if (!this.tables.layerTable.has('0')) {
      this.tables.layerTable.add(this.createDefaultLayerRecord('0'))
    }

    if (!this.tables.linetypeTable.has(ByBlock)) {
      this.tables.linetypeTable.add(
        new AcDbLinetypeTableRecord({
          name: ByBlock,
          standardFlag: 0,
          description: '',
          totalPatternLength: 0
        })
      )
    }
    if (!this.tables.linetypeTable.has(ByLayer)) {
      this.tables.linetypeTable.add(
        new AcDbLinetypeTableRecord({
          name: ByLayer,
          standardFlag: 0,
          description: '',
          totalPatternLength: 0
        })
      )
    }
    if (!this.tables.linetypeTable.has(DEFAULT_LINE_TYPE)) {
      this.tables.linetypeTable.add(
        new AcDbLinetypeTableRecord({
          name: DEFAULT_LINE_TYPE,
          standardFlag: 0,
          description: 'Solid line',
          totalPatternLength: 0
        })
      )
    }

    this.ensureTextStyleDefaults()

    if (!this.tables.dimStyleTable.has(DEFAULT_TEXT_STYLE)) {
      this.tables.dimStyleTable.add(
        new AcDbDimStyleTableRecord({
          name: DEFAULT_TEXT_STYLE,
          dimtxsty: DEFAULT_TEXT_STYLE
        })
      )
    }

    this.ensureActiveVport()

    this.ensureMLineStyle(this._cmlstyle || DEFAULT_MLINE_STYLE)
    this.ensureMLeaderStyle(this._cmleaderstyle || DEFAULT_MLEADER_STYLE)

    const modelSpace = this.tables.blockTable.modelSpace
    const modelLayout = this.objects.layout.getAt('Model')
    if (!modelLayout) {
      const layout = new AcDbLayout()
      layout.layoutName = 'Model'
      layout.tabOrder = 0
      layout.blockTableRecordId = modelSpace.objectId
      layout.limits.min.copy({ x: 0, y: 0 })
      layout.limits.max.copy({ x: 1000000, y: 1000000 })
      layout.extents.min.copy({ x: 0, y: 0, z: 0 })
      layout.extents.max.copy({ x: 1000000, y: 1000000, z: 0 })
      this.objects.layout.setAt(layout.layoutName, layout)
      modelSpace.layoutId = layout.objectId
    } else {
      // Converters can leave Model.blockTableRecordId on a stale handle while
      // *Model_Space (and entity ownerIds) use a different id. Relink so open
      // framing / layout tabs activate the space that actually has geometry.
      if (modelLayout.blockTableRecordId !== modelSpace.objectId) {
        modelLayout.blockTableRecordId = modelSpace.objectId
      }
      if (modelSpace.layoutId !== modelLayout.objectId) {
        modelSpace.layoutId = modelLayout.objectId
      }
    }
    this.ensureDefaultPaperSpaceLayout()
    if (!this.tables.appIdTable.has(ACAD_APPID)) {
      this.tables.appIdTable.add(new AcDbRegAppTableRecord(ACAD_APPID))
    }
    if (!this.tables.appIdTable.has(MLIGHTCAD_APPID)) {
      this.tables.appIdTable.add(new AcDbRegAppTableRecord(MLIGHTCAD_APPID))
    }
  }

  /**
   * Ensures a `*Paper_Space` block record and `Layout1` exist.
   *
   * AutoCAD rejects / repairs drawings that only have model space.
   */
  private ensureDefaultPaperSpaceLayout() {
    for (const btr of this.tables.blockTable.newIterator()) {
      if (btr.isPaperSapce) {
        return
      }
    }

    const paperSpace = new AcDbBlockTableRecord()
    paperSpace.name = AcDbBlockTableRecord.PAPER_SPACE_NAME_PREFIX
    this.tables.blockTable.add(paperSpace)

    const layoutName = this.objects.layout.getAt('Layout1')
      ? `Layout${this.objects.layout.maxTabOrder + 1}`
      : 'Layout1'
    const layout = new AcDbLayout()
    layout.layoutName = layoutName
    layout.tabOrder = Math.max(1, this.objects.layout.maxTabOrder + 1)
    layout.blockTableRecordId = paperSpace.objectId
    // Avoid 420 in extents so dialect tests can assert absence of true-color
    // group code 420 without false positives from paper size.
    layout.limits.min.copy({ x: 0, y: 0 })
    layout.limits.max.copy({ x: 12, y: 9 })
    layout.extents.min.copy({ x: 0, y: 0, z: 0 })
    layout.extents.max.copy({ x: 12, y: 9, z: 0 })
    this.objects.layout.setAt(layout.layoutName, layout)
    paperSpace.layoutId = layout.objectId
  }

  /**
   * Ensures one MLINE style exists for the provided style name.
   */
  private ensureMLineStyle(styleName: string) {
    const dictionary = this.objects.mlineStyle
    const normalizedName = styleName.trim()
    if (!normalizedName) return

    if (dictionary.getAt(normalizedName)) {
      return
    }

    for (const [name, style] of dictionary.entries()) {
      // LibreDWG / incomplete dictionaries can yield entries whose key or
      // `styleName` is missing — skip those instead of throwing mid-open.
      if (
        name?.toUpperCase() === normalizedName.toUpperCase() ||
        style.styleName?.toUpperCase() === normalizedName.toUpperCase()
      ) {
        return
      }
    }

    const style = new AcDbMlineStyle()
    style.styleName = normalizedName
    style.elements = [
      {
        offset: 0.5,
        color: new AcCmColor().setByLayer(),
        lineType: ByLayer
      },
      {
        offset: -0.5,
        color: new AcCmColor().setByLayer(),
        lineType: ByLayer
      }
    ]
    dictionary.setAt(normalizedName, style)
  }

  /**
   * Ensures one MLEADER style exists for the provided style name.
   */
  private ensureMLeaderStyle(styleName: string) {
    const dictionary = this.objects.mleaderStyle
    const normalizedName = styleName.trim()
    if (!normalizedName) return

    if (dictionary.getAt(normalizedName)) {
      return
    }

    for (const [name] of dictionary.entries()) {
      if (name?.toUpperCase() === normalizedName.toUpperCase()) {
        return
      }
    }

    const style = new AcDbMLeaderStyle()
    // Match AutoCAD "Standard" defaults observed in exported DXF.
    style.unknown1 = 2
    style.maxLeaderSegmentsPoints = 2
    style.leaderLineColor = new AcCmColor().setByBlock()
    style.textColor = new AcCmColor().setByBlock()
    style.blockColor = new AcCmColor().setByBlock()
    style.alignSpace = 4
    style.breakSize = 3.75
    style.enableBlockRotation = true
    style.unknown2 = false
    const byBlockLinetype = this.tables.linetypeTable.getAt(ByBlock)
    style.leaderLineTypeId = byBlockLinetype?.objectId
    const standardTextStyle =
      this.tables.textStyleTable.getAt(DEFAULT_TEXT_STYLE)
    style.textStyleId = standardTextStyle?.objectId
    dictionary.setAt(normalizedName, style)
  }

  /**
   * Writes the HEADER section for the DXF export.
   *
   * @param filer - DXF output writer.
   */
  private writeDxfHeaderSection(filer: AcDbDxfFiler) {
    filer.startSection('HEADER')
    filer.writeString(9, '$ACADVER')
    filer.writeString(1, filer.version?.name ?? this.version.name)
    // Placeholder — patched by {@link AcDbDxfFiler.finalizeHandseed} after
    // every handle (including BLOCK/ENDBLK) has been assigned.
    filer.writeHandseedPlaceholder()
    filer.writeString(9, '$DWGCODEPAGE')
    if (filer.capabilities.supportsUtf8CodePage) {
      filer.writeString(3, 'UTF-8')
    } else {
      // Pre-R2007: declare a legacy code page. Non-ASCII text is written as
      // `\U+nnnn` escapes (see AcDbDxfFiler) so the ASCII payload matches.
      const name = this._dwgCodePage
      const legacy = name && !/^utf-?8$/i.test(name) ? name : 'ANSI_1252'
      filer.writeString(3, legacy)
    }
    filer.writeString(9, '$INSUNITS')
    filer.writeInt16(70, this.insunits)
    filer.writeString(9, '$LUNITS')
    filer.writeInt16(70, this.lunits)
    filer.writeString(9, '$LUPREC')
    filer.writeInt16(70, this.luprec)
    filer.writeString(9, '$UNITMODE')
    filer.writeInt16(70, this.unitmode)
    filer.writeString(9, '$MEASUREMENT')
    filer.writeInt16(70, this.measurement)
    filer.writeString(9, '$LTSCALE')
    filer.writeDouble(40, this.ltscale)
    if (filer.capabilities.supportsLineWeight) {
      // DXF Reference: $LWDISPLAY is group code 290 (boolean), not 70.
      filer.writeString(9, '$LWDISPLAY')
      filer.writeBoolean(290, this.lwdisplay)
    }
    filer.writeString(9, '$CELTSCALE')
    filer.writeDouble(40, this.celtscale)
    if (filer.capabilities.supportsLineWeight) {
      filer.writeString(9, '$CELWEIGHT')
      filer.writeLineWeight(370, this.celweight)
    }
    filer.writeString(9, '$CECOLOR')
    filer.writeCmColor(this.cecolor)
    filer.writeString(9, '$TILEMODE')
    filer.writeInt16(70, this.tilemode)
    filer.writeString(9, '$PSLTSCALE')
    filer.writeInt16(70, this.psltscale ? 1 : 0)
    filer.writeString(9, '$CLAYER')
    filer.writeString(8, this.clayer)
    filer.writeString(9, '$CELTYPE')
    filer.writeString(6, this.celtype)
    if (
      filer.capabilities.supportsTransparency &&
      !this.cetransparency.isInvalid
    ) {
      filer.writeString(9, '$CETRANSPARENCY')
      filer.writeTransparency(this.cetransparency)
    }
    filer.writeString(9, '$CMLSTYLE')
    filer.writeString(2, this.cmlstyle)
    filer.writeString(9, '$CMLSCALE')
    filer.writeDouble(40, this.cmlscale)
    if (filer.capabilities.supportsMLeader) {
      filer.writeString(9, '$CMLEADERSTYLE')
      filer.writeString(2, this.cmleaderstyle)
    }
    if (filer.capabilities.supportsHatchHeaderVars) {
      if (this.hpcolor.colorMethod !== AcCmColorMethod.None) {
        filer.writeString(9, '$HPCOLOR')
        // Color header vars use ACI group 62 (and 420 when supported), not 2.
        filer.writeCmColor(this.hpcolor)
      }
      if (this.hpbackgroundcolor.colorMethod !== AcCmColorMethod.None) {
        filer.writeString(9, '$HPBACKGROUNDCOLOR')
        filer.writeCmColor(this.hpbackgroundcolor)
      }
      // "." means "use current layer" in AutoCAD; omit when unset/placeholder
      // so R2000-era readers are not handed a non-layer name.
      if (this.hplayer && this.hplayer !== '.') {
        filer.writeString(9, '$HPLAYER')
        filer.writeString(8, this.hplayer)
      }
      if (
        filer.capabilities.supportsTransparency &&
        !this.hptransparency.isInvalid
      ) {
        filer.writeString(9, '$HPTRANSPARENCY')
        filer.writeTransparency(this.hptransparency)
      }
    }
    filer.writeString(9, '$TEXTSTYLE')
    filer.writeString(7, this.textstyle)
    filer.writeString(9, '$DIMSTYLE')
    filer.writeString(2, this.dimstyle)
    filer.writeString(9, '$ANGBASE')
    filer.writeAngle(50, this.angbase)
    filer.writeString(9, '$ANGDIR')
    filer.writeInt16(70, this.angdir)
    filer.writeString(9, '$AUNITS')
    filer.writeInt16(70, this.aunits)
    filer.writeString(9, '$AUPREC')
    filer.writeInt16(70, this.auprec)
    this.writeDxfExtentsHeader(filer)
    filer.writeString(9, '$PDMODE')
    filer.writeInt32(70, this.pdmode)
    filer.writeString(9, '$PDSIZE')
    filer.writeDouble(40, this.pdsize)
    if (filer.capabilities.supportsSubclassMarkers) {
      filer.writeString(9, '$SORTENTS')
      filer.writeInt8(280, this.sortents)
    }
    filer.writeString(9, '$OSMODE')
    filer.writeInt32(70, this.osmode)
    filer.writeString(9, '$ORTHOMODE')
    filer.writeInt16(70, this.orthomode)
    filer.writeString(9, '$MIRRTEXT')
    filer.writeInt16(70, this.mirrtext)
    filer.writeString(9, '$NORTHDIRECTION')
    filer.writeDouble(40, this.northdirection)
    filer.writeString(9, '$FILLETRAD')
    filer.writeDouble(40, this.filletrad)
    filer.writeString(9, '$CHAMFERA')
    filer.writeDouble(40, this.chamfera)
    filer.writeString(9, '$CHAMFERB')
    filer.writeDouble(40, this.chamferb)
    filer.writeString(9, '$CHAMFERC')
    filer.writeDouble(40, this.chamferc)
    filer.writeString(9, '$CHAMFERD')
    filer.writeDouble(40, this.chamferd)
    // $UCSBASE was introduced in AutoCAD 2000 (AC1015).
    // Empty for World. AutoCAD writes the empty value too, and ezdxf does not open
    // a DXF file with a header variable that has no value.
    const headerVersion = (filer.version ?? this.version).value
    if (headerVersion >= new AcDbDwgVersion('AC1015').value) {
      filer.writeString(9, '$UCSBASE')
      filer.writeRawPairs([{ code: 2, value: this.ucsbase }])
    }
    // $UCSFOLLOW / $UCSICON mirror VPORT *Active (ObjectARX), not db fields.
    {
      const active = this.tables.viewportTable.getActiveVport()
      filer.writeString(9, '$UCSFOLLOW')
      filer.writeInt16(70, active?.ucsFollowMode ? 1 : 0)
      filer.writeString(9, '$UCSICON')
      filer.writeInt16(
        70,
        active?.getUcsIconSysVar() ?? ACDB_UCSICON_DEFAULT
      )
    }
    // Empty for World or an unnamed UCS, and written like $UCSBASE.
    filer.writeString(9, '$UCSNAME')
    filer.writeRawPairs([{ code: 2, value: this.ucsname }])
    filer.writeString(9, '$UCSORG')
    filer.writePoint3d(10, this.ucsorg)
    filer.writeString(9, '$UCSXDIR')
    filer.writePoint3d(10, this.ucsxdir)
    filer.writeString(9, '$UCSYDIR')
    filer.writePoint3d(10, this.ucsydir)
    this.writeDxfHeaderExtras(filer)
    filer.endSection()
  }

  /**
   * Re-emits HEADER variables preserved verbatim from the source DXF.
   *
   * Skipped when exporting to an older version than the source, since newer
   * variables (and their value encodings) may be invalid there.
   */
  private writeDxfHeaderExtras(filer: AcDbDxfFiler) {
    const target = filer.version?.value ?? this.version.value
    if (target < this._dxfHeaderExtrasVersion) return
    for (const { name, pairs } of this._dxfHeaderExtras) {
      if (DXF_HEADER_NATIVE_VARS.has(name)) continue
      filer.writeString(9, name)
      filer.writeRawPairs(pairs)
    }
  }

  /**
   * Writes `$EXTMIN` / `$EXTMAX`. Empty drawings use AutoCAD's 1e20 / -1e20
   * convention; otherwise extents are taken from the database box, refreshed
   * from model-space geometry when still empty.
   */
  private writeDxfExtentsHeader(filer: AcDbDxfFiler) {
    if (this._extents.isEmpty()) {
      this.refreshExtentsFromModelSpace()
    }
    if (this._extents.isEmpty()) {
      filer.writeString(9, '$EXTMIN')
      filer.writePoint3d(10, { x: 1e20, y: 1e20, z: 1e20 })
      filer.writeString(9, '$EXTMAX')
      filer.writePoint3d(10, { x: -1e20, y: -1e20, z: -1e20 })
      return
    }
    filer.writeString(9, '$EXTMIN')
    filer.writePoint3d(10, this.extmin)
    filer.writeString(9, '$EXTMAX')
    filer.writePoint3d(10, this.extmax)
  }

  /** Expands {@link _extents} from model-space entity geometry when possible. */
  private refreshExtentsFromModelSpace() {
    for (const entity of this.tables.blockTable.modelSpace.newIterator()) {
      try {
        const box = entity.geometricExtents
        if (box && !box.isEmpty()) {
          this._extents.union(box)
        }
      } catch {
        // Some entities may not yet have computable extents; skip them.
      }
    }
  }

  /**
   * Writes the CLASSES section for the DXF export.
   *
   * Required for proxy entities whose group code **91** indexes into this
   * section. Skipped when no classes were loaded from the source drawing.
   *
   * @param filer - DXF output writer.
   */
  private writeDxfClassesSection(
    filer: AcDbDxfFiler,
    objectsPlan?: AcDbDxfObjectsPlan
  ) {
    if (!filer.capabilities.supportsClassesSection) return
    const classes = [...this._classes, ...this.missingDxfClasses(objectsPlan)]
    if (classes.length === 0) return

    filer.startSection('CLASSES')
    for (const dxfClass of classes) {
      filer.writeStart('CLASS')
      filer.writeString(1, dxfClass.name)
      filer.writeString(2, dxfClass.cppClassName)
      filer.writeString(3, dxfClass.appName)
      filer.writeInt32(90, dxfClass.proxyFlag)
      filer.writeInt32(91, dxfClass.instanceCount)
      filer.writeInt8(280, dxfClass.wasProxy ? 1 : 0)
      filer.writeInt8(281, dxfClass.isEntity ? 1 : 0)
    }
    filer.endSection()
  }

  /**
   * CLASS entries AutoCAD requires for natively created custom objects that
   * the drawing does not declare yet (e.g. associative-array records of a
   * new drawing).
   */
  private missingDxfClasses(objectsPlan?: AcDbDxfObjectsPlan): AcDbClass[] {
    if (!objectsPlan) return []
    const declared = new Set(
      this._classes.map(c => (c.name ?? '').toUpperCase())
    )
    const counts = new Map<string, number>()
    for (const { type } of objectsPlan.records) {
      const name = type.toUpperCase()
      if (!ACDB_OBJECTDBX_CLASSES[name] || declared.has(name)) continue
      counts.set(name, (counts.get(name) ?? 0) + 1)
    }
    return [...counts].map(([name, instanceCount]) => ({
      name,
      cppClassName: ACDB_OBJECTDBX_CLASSES[name],
      appName: 'ObjectDBX Classes',
      proxyFlag: 1025,
      instanceCount,
      wasProxy: false,
      isEntity: false
    }))
  }

  /**
   * Writes the TABLES section for the DXF export.
   *
   * @param filer - DXF output writer.
   * @param version - Target DXF/DWG version, used for conditional tables.
   */
  private writeDxfTablesSection(filer: AcDbDxfFiler, version: AcDbDwgVersion) {
    filer.startSection('TABLES')
    this.writeDxfTable(
      filer,
      'VPORT',
      this.tables.viewportTable,
      this.tables.viewportTable.newIterator(),
      'VPORT'
    )
    this.writeDxfTable(
      filer,
      'VIEW',
      this.tables.viewTable,
      this.tables.viewTable.newIterator(),
      'VIEW'
    )
    this.writeDxfTable(
      filer,
      'UCS',
      this.tables.ucsTable,
      this.tables.ucsTable.newIterator(),
      'UCS'
    )
    this.writeDxfTable(
      filer,
      'LTYPE',
      this.tables.linetypeTable,
      this.tables.linetypeTable.newIterator(),
      'LTYPE'
    )
    this.writeDxfTable(
      filer,
      'LAYER',
      this.tables.layerTable,
      this.tables.layerTable.newIterator(),
      'LAYER'
    )
    this.writeDxfTable(
      filer,
      'STYLE',
      this.tables.textStyleTable,
      this.tables.textStyleTable.newIterator(true),
      'STYLE'
    )
    this.writeDxfTable(
      filer,
      'APPID',
      this.tables.appIdTable,
      this.tables.appIdTable.newIterator(),
      'APPID'
    )
    this.writeDxfTable(
      filer,
      'DIMSTYLE',
      this.tables.dimStyleTable,
      this.tables.dimStyleTable.newIterator(),
      'DIMSTYLE'
    )
    if (version.capabilities.supportsBlockRecordTable) {
      this.writeDxfTable(
        filer,
        'BLOCK_RECORD',
        this.tables.blockTable,
        this.tables.blockTable.newIterator(),
        'BLOCK_RECORD'
      )
    }
    filer.endSection()
  }

  /**
   * Writes the BLOCKS section for the DXF export.
   *
   * @param filer - DXF output writer.
   */
  private writeDxfBlocksSection(filer: AcDbDxfFiler) {
    filer.startSection('BLOCKS')
    for (const btr of this.tables.blockTable.newIterator()) {
      btr.dxfOutBlockBegin(filer)

      if (!btr.isModelSapce && !btr.isPaperSapce) {
        for (const entity of btr.newIterator()) {
          this.writeDxfEntity(filer, entity)
        }
      }

      btr.dxfOutBlockEnd(filer)
    }
    filer.endSection()
  }

  /**
   * Writes the ENTITIES section for the DXF export.
   *
   * @param filer - DXF output writer.
   */
  private writeDxfEntitiesSection(filer: AcDbDxfFiler) {
    filer.startSection('ENTITIES')
    for (const btr of this.tables.blockTable.newIterator()) {
      if (!btr.isModelSapce && !btr.isPaperSapce) continue
      for (const entity of btr.newIterator()) {
        this.writeDxfEntity(filer, entity)
      }
    }
    filer.endSection()
  }

  /**
   * Decides which OBJECTS-section records a DXF export writes.
   *
   * Like ezdxf / ODA, every record reachable from the named object dictionary
   * and from extension dictionaries (of tables, table records, entities and
   * objects) is written, including records preserved verbatim
   * ({@link AcDbUnknownObject}, context data). Only records that are actually
   * written are listed in their dictionaries, so the output never carries
   * dangling 350/360 handles.
   *
   * Must run before any section is written: {@link AcDbObject} consults the
   * resulting handle set when it emits extension-dictionary pointers.
   */
  private planDxfObjectsSection(filer: AcDbDxfFiler): AcDbDxfObjectsPlan {
    const rootDict = this.objects.dictionary
    rootDict.ownerId = '0'

    const ensureRootEntry = (key: string, dict: AcDbDictionary) => {
      if (rootDict.getAt(key) !== dict) {
        rootDict.setAt(key, dict)
      }
    }
    const dropRootEntry = (key: string) => {
      if (rootDict.getAt(key)) {
        rootDict.remove(key)
      }
    }

    ensureRootEntry('ACAD_LAYOUT', this.objects.layout)
    // AutoCAD always expects an ACAD_GROUP dictionary (may be empty).
    ensureRootEntry('ACAD_GROUP', this.objects.group)
    let hasRootSortents = false
    const sortentsDictId = this.objects.sortentsTable.objectId
      .trim()
      .toUpperCase()
    for (const [, sortents] of this.objects.sortentsTable.entries()) {
      const ownerId = (sortents.getAttrWithoutException('ownerId') ?? '')
        .trim()
        .toUpperCase()
      if (!ownerId || ownerId === sortentsDictId) {
        hasRootSortents = true
        break
      }
    }
    if (hasRootSortents) {
      ensureRootEntry('ACAD_SORTENTS', this.objects.sortentsTable)
    } else {
      dropRootEntry('ACAD_SORTENTS')
    }
    const hasMLeaderStyles = this.objects.mleaderStyle.numEntries > 0
    const writeMLeader = filer.capabilities.supportsMLeader && hasMLeaderStyles
    // When the target DXF version cannot carry MLEADERSTYLE, omit it from
    // this export only — do not permanently strip it from the live root dict.
    const restoreMLeaderRoot =
      !writeMLeader &&
      rootDict.getAt('ACAD_MLEADERSTYLE') === this.objects.mleaderStyle
    if (writeMLeader) {
      ensureRootEntry('ACAD_MLEADERSTYLE', this.objects.mleaderStyle)
    } else {
      dropRootEntry('ACAD_MLEADERSTYLE')
    }
    if (this.objects.mlineStyle.numEntries > 0) {
      ensureRootEntry('ACAD_MLINESTYLE', this.objects.mlineStyle)
    } else {
      dropRootEntry('ACAD_MLINESTYLE')
    }
    if (this.objects.visualStyle.numEntries > 0) {
      ensureRootEntry('ACAD_VISUALSTYLE', this.objects.visualStyle)
    } else {
      dropRootEntry('ACAD_VISUALSTYLE')
    }
    if (this.objects.imageDefinition.numEntries > 0) {
      ensureRootEntry('ISM_RASTER_IMAGE_DICT', this.objects.imageDefinition)
    } else {
      dropRootEntry('ISM_RASTER_IMAGE_DICT')
    }

    const norm = (id?: string) => (id ?? '').trim().toUpperCase()
    const classNames = new Set(
      this._classes.map(item => (item.name ?? '').toUpperCase())
    )
    const records = new Map<string, { object: AcDbObject; type: string }>()
    // Records replaced by freshly generated ones (Layer Manager filter tree):
    // neither written nor collected into MLIGHT_XRECORD.
    const superseded = new Set<string>()
    const xrecordContainer = this.objects.xrecord
    const queue: AcDbObject[] = []

    const visit = (object: AcDbObject | undefined) => {
      if (!object || object === xrecordContainer) return
      const key = norm(object.objectId)
      if (!key || records.has(key) || superseded.has(key)) return
      const type = acdbDxfObjectRecordName(object, classNames)
      if (!type) return
      records.set(key, { object, type })
      queue.push(object)
    }
    const visitExtensionDictionary = (owner: AcDbObject) => {
      const id = owner.extensionDictionary
      if (id) visit(this.getObjectById(id))
    }
    let next = 0
    const drain = () => {
      while (next < queue.length) {
        const object = queue[next++]
        visitExtensionDictionary(object)
        for (const id of object.getHardOwnedObjectIds()) {
          visit(this.getObjectById(id))
        }
        if (object instanceof AcDbDictionary) {
          for (const [, entry] of object.entries()) visit(entry)
          if (object.defaultId) visit(this.getObjectById(object.defaultId))
        }
      }
    }
    const markSuperseded = (object: AcDbObject | undefined) => {
      if (!object) return
      const key = norm(object.objectId)
      if (!key || superseded.has(key)) return
      superseded.add(key)
      if (object.extensionDictionary) {
        markSuperseded(this.getObjectById(object.extensionDictionary))
      }
      if (object instanceof AcDbDictionary) {
        for (const [, entry] of object.entries()) markSuperseded(entry)
      }
    }

    // The named object dictionary must be the first record of OBJECTS.
    visit(rootDict)
    drain()

    // The Layer Manager filter tree is regenerated by
    // writeAcLyLayerFilterObjects, which also writes the layer table's
    // extension dictionary. Keep its other entries.
    const layerTable = this.tables.layerTable
    const writesLayerFilters =
      this._layerFilters.root.getNestedFilters().length > 0
    if (writesLayerFilters && layerTable.extensionDictionary) {
      const layerExtId = layerTable.extensionDictionary
      const layerExt = this.getObjectById(layerExtId)
      superseded.add(norm(layerExtId))
      if (layerExt instanceof AcDbDictionary) {
        for (const [key, entry] of layerExt.entries()) {
          if (key === ACLY_DICTIONARY_NAME || key === ACAD_LAYERFILTERS_NAME) {
            markSuperseded(entry)
          } else {
            visit(entry)
          }
        }
      }
    }

    for (const table of Object.values(this.tables) as AcDbSymbolTable[]) {
      visitExtensionDictionary(table)
      for (const record of table.newIterator() as Iterable<AcDbObject>) {
        visitExtensionDictionary(record)
      }
    }
    for (const btr of this.tables.blockTable.newIterator()) {
      for (const entity of btr.newIterator()) {
        visitExtensionDictionary(entity)
        const attributes = (
          entity as { attributeIterator?: () => Iterable<AcDbObject> }
        ).attributeIterator?.()
        if (attributes) {
          for (const attribute of attributes) {
            visitExtensionDictionary(attribute)
          }
        }
      }
    }
    drain()

    // Index objects are not dictionary entries; written as before.
    for (const [, layerFilter] of this.objects.layerFilter.entries()) {
      visit(layerFilter)
    }
    for (const [, layerIndex] of this.objects.layerIndex.entries()) {
      visit(layerIndex)
    }
    for (const [, spatialFilter] of this.objects.spatialFilter.entries()) {
      visit(spatialFilter)
    }
    // Preserved records owned by an entity or object rather than a
    // dictionary (e.g. IMAGEDEF_REACTOR, associative-framework records) —
    // kept while their owner exists. Repeated until stable so a record that
    // precedes its owner in the file is still kept.
    for (let before = -1; before !== records.size; ) {
      before = records.size
      for (const object of this._dxfUnknownObjects) {
        const owner = this.getObjectById(object.ownerId)
        // Kept while the owner is exported; a removed dictionary entry is not.
        if (
          owner instanceof AcDbEntity ||
          (owner &&
            !(owner instanceof AcDbDictionary) &&
            records.has(norm(owner.objectId)))
        ) {
          visit(object)
        }
      }
      drain()
    }

    // XRecords not owned by any written dictionary go to MLIGHT_XRECORD.
    const looseXrecords: AcDbXrecord[] = []
    for (const [, xrecord] of xrecordContainer.entries()) {
      const key = norm(xrecord.objectId)
      if (!key || records.has(key) || superseded.has(key)) continue
      looseXrecords.push(xrecord)
    }
    if (looseXrecords.length > 0) {
      ensureRootEntry('MLIGHT_XRECORD', xrecordContainer)
    } else {
      dropRootEntry('MLIGHT_XRECORD')
    }

    const writtenObjectIds = new Set(records.keys())
    if (looseXrecords.length > 0) {
      writtenObjectIds.add(norm(xrecordContainer.objectId))
      for (const xrecord of looseXrecords) {
        writtenObjectIds.add(norm(xrecord.objectId))
      }
    }
    if (writesLayerFilters && layerTable.extensionDictionary) {
      writtenObjectIds.add(norm(layerTable.extensionDictionary))
    }

    return {
      records: [...records.values()],
      looseXrecords,
      writtenObjectIds,
      restoreMLeaderRoot
    }
  }

  /**
   * Registers an APPID record for every application whose XData is about to
   * be written. AutoCAD rejects a DXF whose XData names an unregistered
   * application (ezdxf's auditor adds the missing records the same way).
   */
  private ensureXDataAppIds(
    plan: AcDbDxfObjectsPlan | undefined,
    supportsTransparency: boolean
  ) {
    const appIdTable = this.tables.appIdTable
    const register = (object: AcDbObject) => {
      for (const appId of object.xDataAppIds()) {
        if (appId && !appIdTable.has(appId)) {
          appIdTable.add(new AcDbRegAppTableRecord(appId))
        }
      }
    }
    for (const table of Object.values(this.tables) as AcDbSymbolTable[]) {
      for (const record of table.newIterator() as Iterable<AcDbObject>) {
        register(record)
      }
    }
    if (supportsTransparency && !appIdTable.has('AcCmTransparency')) {
      for (const layer of this.tables.layerTable.newIterator()) {
        if (layer.transparency?.isByAlpha || layer.transparency?.isByBlock) {
          appIdTable.add(new AcDbRegAppTableRecord('AcCmTransparency'))
          break
        }
      }
    }
    for (const btr of this.tables.blockTable.newIterator()) {
      for (const entity of btr.newIterator()) {
        register(entity)
        const attributes = (
          entity as { attributeIterator?: () => Iterable<AcDbObject> }
        ).attributeIterator?.()
        if (attributes) {
          for (const attribute of attributes) register(attribute)
        }
      }
    }
    if (plan) {
      for (const { object } of plan.records) register(object)
      for (const xrecord of plan.looseXrecords) register(xrecord)
    }
  }

  /**
   * Writes the OBJECTS section for the DXF export.
   *
   * @param filer - DXF output writer.
   * @param plan - Records chosen by {@link planDxfObjectsSection}.
   */
  private writeDxfObjectsSection(
    filer: AcDbDxfFiler,
    plan: AcDbDxfObjectsPlan | undefined
  ) {
    if (!plan) return
    filer.startSection('OBJECTS')
    const isWritten = (object: AcDbObject) =>
      plan.writtenObjectIds.has((object.objectId ?? '').trim().toUpperCase())

    for (const { object, type } of plan.records) {
      if (object instanceof AcDbDictionary) {
        filer.writeStart(type)
        object.dxfOutFiltered(filer, isWritten)
        continue
      }
      if (object instanceof AcDbGroup && !object.name) {
        // Keep the group name in sync with its ACAD_GROUP key.
        for (const [key, group] of this.objects.group.entries()) {
          if (group === object) object.name = key
        }
      }
      filer.writeStart(type)
      object.dxfOut(filer, true)
    }

    if (plan.looseXrecords.length > 0) {
      const container = this.objects.xrecord
      container.ownerId = this.objects.dictionary.objectId
      filer.writeStart('DICTIONARY')
      container.dxfOutFiltered(filer, isWritten)
      for (const xrecord of plan.looseXrecords) {
        xrecord.ownerId = container.objectId
        filer.writeStart('XRECORD')
        xrecord.dxfOut(filer, true)
      }
    }

    this.writeAcLyLayerFilterObjects(filer)
    filer.endSection()

    if (plan.restoreMLeaderRoot) {
      this.objects.dictionary.setAt(
        'ACAD_MLEADERSTYLE',
        this.objects.mleaderStyle
      )
    }
  }

  /**
   * Writes Layer Manager filter tree objects (`ACAD_LAYERFILTERS` /
   * `ACLYDICTIONARY` + XRecords) into the OBJECTS section and attaches an
   * extension dictionary to the Layer Table.
   *
   * @param filer - DXF output writer.
   */
  private writeAcLyLayerFilterObjects(filer: AcDbDxfFiler) {
    const serialized = acdbSerializeLayerFilterTree(this._layerFilters)
    if (serialized.nodes.length === 0) {
      return
    }

    type BuiltDict = {
      handle: string
      ownerId: string
      entries: { name: string; id: string }[]
    }
    type BuiltXRec = {
      handle: string
      ownerId: string
      extensionDictionaryId?: string
      data: AcDbSerializedFilterNode['data']
    }

    const dicts: BuiltDict[] = []
    const xrecs: BuiltXRec[] = []
    const layerTable = this.tables.layerTable
    const layerExtHandle =
      layerTable.extensionDictionary ?? this.generateHandle()
    layerTable.extensionDictionary = layerExtHandle

    const aclyHandle = this.generateHandle()
    const acadHandle = this.generateHandle()
    const rootAclyEntries: { name: string; id: string }[] = []
    const rootAcadEntries: { name: string; id: string }[] = []

    const emit = (
      node: AcDbSerializedFilterNode,
      parentAclyHandle: string,
      addToLegacy: boolean
    ): string => {
      const xHandle = this.generateHandle()
      let extensionDictionaryId: string | undefined
      if (node.children.length > 0) {
        const extHandle = this.generateHandle()
        const childAclyHandle = this.generateHandle()
        const childEntries: { name: string; id: string }[] = []
        for (const child of node.children) {
          childEntries.push({
            name: child.key,
            id: emit(child, childAclyHandle, false)
          })
        }
        dicts.push({
          handle: extHandle,
          ownerId: xHandle,
          entries: [{ name: ACLY_DICTIONARY_NAME, id: childAclyHandle }]
        })
        dicts.push({
          handle: childAclyHandle,
          ownerId: extHandle,
          entries: childEntries
        })
        extensionDictionaryId = extHandle
      }

      xrecs.push({
        handle: xHandle,
        ownerId: parentAclyHandle,
        extensionDictionaryId,
        data: node.data
      })
      if (addToLegacy) {
        rootAcadEntries.push({ name: node.key, id: xHandle })
      }
      return xHandle
    }

    for (const node of serialized.nodes) {
      rootAclyEntries.push({
        name: node.key,
        id: emit(node, aclyHandle, true)
      })
    }

    const layerExtEntries = new Map<string, string>()
    const existingLayerExt = this.getObjectById(layerExtHandle)
    if (existingLayerExt instanceof AcDbDictionary) {
      for (const [key, value] of existingLayerExt.entries()) {
        layerExtEntries.set(key, value.objectId)
      }
    }
    layerExtEntries.set(ACLY_DICTIONARY_NAME, aclyHandle)
    layerExtEntries.set(ACAD_LAYERFILTERS_NAME, acadHandle)

    dicts.unshift(
      {
        handle: layerExtHandle,
        ownerId: layerTable.objectId,
        entries: Array.from(layerExtEntries, ([name, id]) => ({ name, id }))
      },
      {
        handle: aclyHandle,
        ownerId: layerExtHandle,
        entries: rootAclyEntries
      },
      {
        handle: acadHandle,
        ownerId: layerExtHandle,
        entries: rootAcadEntries
      }
    )

    // Generated here, after planning: register them so the extension
    // dictionary pointers of the filter XRecords are written.
    for (const dict of dicts) filer.markObjectIdWritten(dict.handle)
    for (const item of xrecs) filer.markObjectIdWritten(item.handle)

    for (const dict of dicts) {
      filer.writeStart('DICTIONARY')
      filer.writeHandle(5, dict.handle)
      filer.writeObjectId(330, dict.ownerId)
      filer.writeSubclassMarker('AcDbDictionary')
      filer.writeInt16(280, 1)
      filer.writeInt16(281, 1)
      for (const entry of dict.entries) {
        filer.writeString(3, entry.name)
        filer.writeObjectId(350, entry.id)
      }
    }

    for (const item of xrecs) {
      const xrecord = new AcDbXrecord()
      xrecord.objectId = item.handle
      xrecord.ownerId = item.ownerId
      if (item.extensionDictionaryId) {
        xrecord.extensionDictionary = item.extensionDictionaryId
      }
      xrecord.data = acdbLayerGroupsToResultBuffer(item.data)
      filer.writeStart('XRECORD')
      xrecord.dxfOut(filer)
    }
  }

  /**
   * Writes a single TABLE and its records into the TABLES section.
   *
   * @param filer - DXF output writer.
   * @param tableName - DXF table name (e.g. LAYER, LTYPE).
   * @param table - The symbol table instance.
   * @param records - Records to serialize.
   * @param recordType - DXF record type name for each table record.
   */
  private writeDxfTable<
    TRecord extends AcDbObject,
    TTable extends AcDbSymbolTable
  >(
    filer: AcDbDxfFiler,
    tableName: string,
    table: TTable,
    records: Iterable<TRecord>,
    recordType: string
  ) {
    const items = [...records]
    filer.startTable(tableName)
    table.dxfOut(filer)
    for (const record of items) {
      if (
        recordType === 'BLOCK_RECORD' &&
        record instanceof AcDbBlockTableRecord
      ) {
        record.dxfOutBlockRecord(filer)
        continue
      }

      filer.writeStart(recordType)
      record.dxfOut(filer, true)
    }
    filer.endTable()
  }

  /**
   * Writes a single entity record into the DXF stream.
   *
   * The entity is responsible for emitting any additional records (such as
   * VERTEX/SEQEND for polylines or ATTRIB/SEQEND for block references) inside
   * its own `dxfOut` override.
   *
   * @param filer - DXF output writer.
   * @param entity - Entity to serialize.
   */
  private writeDxfEntity(filer: AcDbDxfFiler, entity: AcDbEntity) {
    // Preserved tags only fit the layout they were read in: R13+ tags (with
    // subclass markers) cannot go to R12 and vice versa; ezdxf drops such
    // entities as well.
    if (
      entity instanceof AcDbUnknownEntity &&
      entity.hasSubclassData !== filer.capabilities.supportsSubclassMarkers
    ) {
      return
    }
    if (
      entity instanceof AcDbPolyline &&
      !filer.capabilities.supportsLwPolyline
    ) {
      filer.writeStart('POLYLINE')
      entity.dxfOutAs2dPolyline(filer, true)
      return
    }
    filer.writeStart(entity.dxfTypeName)
    entity.dxfOut(filer, true)
  }

  /**
   * Writes THUMBNAILIMAGE when preview bytes are present and export requested.
   */
  private writeDxfThumbnailImageSection(
    filer: AcDbDxfFiler,
    saveThumbnailImage = false
  ) {
    const bytes = this._thumbnailImage
    if (!saveThumbnailImage || !bytes || bytes.length === 0) {
      return
    }
    if (!filer.capabilities.supportsObjectsSection) {
      // Thumbnail section is post-R12; skip for AC1009.
      return
    }
    const chunkSize = 127
    filer.startSection('THUMBNAILIMAGE')
    filer.writeInt32(90, bytes.length)
    for (let offset = 0; offset < bytes.length; offset += chunkSize) {
      const chunk = bytes.subarray(offset, offset + chunkSize)
      filer.writeGroup(310, chunk)
    }
    filer.endSection()
  }

  private writeDxfAcdsDataSection(filer: AcDbDxfFiler) {
    const records = filer.acisDataRecords
    if (!records?.length) return
    filer.startSection('ACDSDATA')
    filer.writeInt16(70, 2)
    filer.writeInt16(71, 2)
    const schema = (index: number, name: string) => {
      filer.writeStart('ACDSSCHEMA')
      filer.writeInt32(90, index)
      filer.writeString(1, name)
    }
    const property = (name: string, type: number, flags: number) => {
      filer.writeString(2, name)
      filer.writeInt8(280, type)
      filer.writeInt32(91, flags)
    }
    for (const [index, name, dataName] of [
      [0, 'AcDb_Thumbnail_Schema', 'Thumbnail_Data'],
      [1, 'AcDb3DSolid_ASM_Data', 'ASM_Data']
    ] as const) {
      schema(index, name)
      property('AcDbDs::ID', 10, 8)
      property(dataName, 15, 0)
      for (const [attributeIndex, attribute] of [
        [2, 'AcDbDs::TreatedAsObjectData'],
        [3, 'AcDbDs::Legacy']
      ] as const) {
        filer.writeString(101, 'ACDSRECORD')
        filer.writeInt32(95, index)
        filer.writeInt32(90, attributeIndex)
        filer.writeString(2, attribute)
        filer.writeInt8(280, 1)
        filer.writeInt16(291, 1)
      }
      for (const [attributeIndex, attribute, type, valueCode] of [
        [4, 'AcDs:Indexable', 1, 291],
        [5, 'AcDbDs::HandleAttribute', 7, 282]
      ] as const) {
        filer.writeString(101, 'ACDSRECORD')
        filer.writeString(1, 'AcDbDs::ID')
        filer.writeInt32(90, attributeIndex)
        filer.writeString(2, attribute)
        filer.writeInt8(280, type)
        filer.writeInt16(valueCode, 1)
      }
    }
    for (const [index, name, attribute, type, flags] of [
      [
        2,
        'AcDbDs::TreatedAsObjectDataSchema',
        'AcDbDs::TreatedAsObjectData',
        1,
        0
      ],
      [3, 'AcDbDs::LegacySchema', 'AcDbDs::Legacy', 1, 0],
      [4, 'AcDbDs::IndexedPropertySchema', 'AcDs:Indexable', 1, 0],
      [5, 'AcDbDs::HandleAttributeSchema', 'AcDbDs::HandleAttribute', 7, 1]
    ] as const) {
      schema(index, name)
      property(attribute, type, flags)
      if (index === 5) filer.writeInt8(284, 1)
    }
    for (const { ownerId, bytes } of records) {
      filer.writeStart('ACDSRECORD')
      filer.writeInt32(90, 1)
      filer.writeString(2, 'AcDbDs::ID')
      filer.writeInt8(280, 10)
      filer.writeHandle(320, ownerId)
      filer.writeString(2, 'ASM_Data')
      filer.writeInt8(280, 15)
      filer.writeInt32(94, bytes.length)
      for (let offset = 0; offset < bytes.length; offset += 127) {
        const chunk = bytes.subarray(offset, offset + 127)
        filer.writeGroup(
          310,
          filer.isBinaryDxf ? chunk : acdbBytesToHexString(chunk)
        )
      }
    }
    filer.endSection()
  }

  /**
   * Clears all data from the database.
   *
   * This method removes all entities, tables, and objects from the database,
   * effectively resetting it to an empty state.
   *
   * @example
   * ```typescript
   * database.clear();
   * ```
   */
  private clear() {
    this.transactionManager.clearUndoStack()
    // Clear all tables and dictionaries
    this._classes = []
    this.clearDxfHeaderExtras()
    this._dxfUnknownObjects = []
    this._tables.blockTable.removeAll()
    this._tables.dimStyleTable.removeAll()
    this._tables.linetypeTable.removeAll()
    this._tables.textStyleTable.removeAll()
    this._tables.ucsTable.removeAll()
    this._tables.viewTable.removeAll()
    this._tables.layerTable.removeAll()
    this._tables.viewportTable.removeAll()
    this._tables.appIdTable.removeAll()
    this._objects.layout.removeAll()
    this._objects.group.removeAll()
    this._objects.imageDefinition.removeAll()
    this._objects.layerFilter.removeAll()
    this._objects.layerIndex.removeAll()
    this._objects.spatialFilter.removeAll()
    this._objects.mleaderStyle.removeAll()
    this._objects.mlineStyle.removeAll()
    this._objects.visualStyle.removeAll()
    this._objects.objectContextData.removeAll()
    this._objects.scale.removeAll()
    this._objects.dictionaryVar.removeAll()
    this._objects.xrecord.removeAll()
    this._objects.sortentsTable.removeAll()
    this._sortents = ACDB_SORTENTS_DEFAULT
    this._cannoscale = '1:1'
    this._dimStyleAnnotationScales.clear()
    this._annoallvisible = true
    this._layerFilters = new AcLyLayerFilterTree()
    this._currentSpace = undefined
    this._extents.makeEmpty()
    this.hatchAssociationIndex.rebuildIndex()
    this.registerBootstrapHandles()
  }

  /**
   * Finds a layout by name, matching AutoCAD's case-insensitive CTAB lookup.
   */
  private findLayoutNamed(name: string): AcDbLayout | undefined {
    const exact = this.objects.layout.getAt(name)
    if (exact) {
      return exact
    }
    const needle = name.trim().toUpperCase()
    if (!needle) {
      return undefined
    }
    for (const [, layout] of this.objects.layout.entries()) {
      if (layout.layoutName.toUpperCase() === needle) {
        return layout
      }
    }
    return undefined
  }

  /**
   * Updates a sysvar value and dispatches the change event only when the value changed.
   */
  private updateSysVar<T>(
    sysVarName: string,
    currentValue: T,
    nextValue: T,
    setter: (nextValue: T) => void
  ) {
    AcDbSysVarManager.instance().applyVarMutation(
      sysVarName,
      currentValue,
      nextValue,
      this,
      () => setter(nextValue)
    )
  }

  /**
   * Normalizes special linetype aliases to the internal canonical names.
   */
  private normalizeLinetypeName(value: string) {
    const normalizedValue = value.trim()
    if (normalizedValue.toUpperCase() === 'BYLAYER') {
      return ByLayer
    }
    if (normalizedValue.toUpperCase() === 'BYBLOCK') {
      return ByBlock
    }
    return normalizedValue
  }

  /**
   * Triggers a system variable changed event with old/new values.
   */
  private triggerSysVarChangedEvent(
    sysVarName: string,
    oldValue: unknown,
    newValue: unknown
  ) {
    const manager = AcDbSysVarManager.instance()
    const name = sysVarName.toLowerCase()
    const descriptor = manager.getDescriptor(name)
    if (descriptor == null) {
      return
    }

    manager.events.sysVarChanged.dispatch({
      database: this,
      name,
      oldVal: oldValue as AcDbSysVarType,
      newVal: newValue as AcDbSysVarType
    })
  }

  /**
   * Extracts the file name from a URI.
   *
   * @param uri - The URI to extract the file name from
   * @returns The extracted file name, or empty string if extraction fails
   * @private
   */
  private getFileNameFromUri(uri: string): string {
    try {
      // Create a new URL object
      const url = new URL(uri)
      // Get the pathname from the URL
      const pathParts = url.pathname.split('/')
      // Return the last part of the pathname as the file name
      return pathParts[pathParts.length - 1] || ''
    } catch (error) {
      console.error('Invalid URI:', error)
      return ''
    }
  }
}
/* eslint-enable simple-import-sort/imports */
