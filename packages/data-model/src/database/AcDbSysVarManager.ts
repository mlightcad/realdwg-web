import {
  AcCmColor,
  AcCmColorMethod,
  AcCmEventManager,
  AcCmTransparency
} from '@mlightcad/common'
import { AcGePointLike } from '@mlightcad/geometry-engine'
import { AcGiLineWeight } from '@mlightcad/graphic-interface'

import { AcDbAngleUnits } from '../misc/AcDbAngleUnits.js'
import {
  ACDB_CHAMMODE_DEFAULT,
  ACDB_CHAMMODE_MAX,
  ACDB_CHAMMODE_MIN,
  ACDB_COMMANDPREVIEW_DEFAULT,
  ACDB_COMMANDPREVIEW_MAX,
  ACDB_COMMANDPREVIEW_MIN,
  ACDB_COMPAREHATCH_DEFAULT,
  ACDB_COMPAREHATCH_MAX,
  ACDB_COMPAREHATCH_MIN,
  ACDB_COMPAREPROPS_DEFAULT,
  ACDB_COMPAREPROPS_MAX,
  ACDB_COMPAREPROPS_MIN,
  ACDB_COMPARERCMARGIN_DEFAULT,
  ACDB_COMPARERCMARGIN_MAX,
  ACDB_COMPARERCMARGIN_MIN,
  ACDB_COMPARETEXT_DEFAULT,
  ACDB_COMPARETEXT_MAX,
  ACDB_COMPARETEXT_MIN,
  ACDB_COMPARETOLERANCE_DEFAULT,
  ACDB_COMPARETOLERANCE_MAX,
  ACDB_COMPARETOLERANCE_MIN,
  ACDB_CURSORSIZE_DEFAULT,
  ACDB_CURSORSIZE_MAX,
  ACDB_CURSORSIZE_MIN,
  ACDB_FILLETPOLYARC_DEFAULT,
  ACDB_FILLETPOLYARC_MAX,
  ACDB_FILLETPOLYARC_MIN,
  ACDB_GRIPCOLOR_DEFAULT,
  ACDB_GRIPCOLOR_MAX,
  ACDB_GRIPCOLOR_MIN,
  ACDB_GRIPHOT_DEFAULT,
  ACDB_GRIPHOT_MAX,
  ACDB_GRIPHOT_MIN,
  ACDB_GRIPSIZE_DEFAULT,
  ACDB_GRIPSIZE_MAX,
  ACDB_GRIPSIZE_MIN,
  ACDB_HPDRAWORDER_DEFAULT,
  ACDB_HPDRAWORDER_MAX,
  ACDB_HPDRAWORDER_MIN,
  ACDB_HPISLANDDETECTIONMODE_DEFAULT,
  ACDB_HPISLANDDETECTIONMODE_MAX,
  ACDB_HPISLANDDETECTIONMODE_MIN,
  ACDB_HPORIGINMODE_DEFAULT,
  ACDB_HPORIGINMODE_MAX,
  ACDB_HPORIGINMODE_MIN,
  ACDB_HPQUICKPREVIEW_DEFAULT,
  ACDB_HPQUICKPREVIEW_MAX,
  ACDB_HPQUICKPREVIEW_MIN,
  ACDB_HPQUICKPREVTIMEOUT_DEFAULT,
  ACDB_HPQUICKPREVTIMEOUT_MAX,
  ACDB_HPQUICKPREVTIMEOUT_MIN,
  ACDB_LAYOUTTAB_DEFAULT,
  ACDB_LAYOUTTAB_MAX,
  ACDB_LAYOUTTAB_MIN,
  ACDB_MIRRTEXT_DEFAULT,
  ACDB_MIRRTEXT_MAX,
  ACDB_MIRRTEXT_MIN,
  ACDB_PICKBOX_DEFAULT,
  ACDB_PICKBOX_MAX,
  ACDB_PICKBOX_MIN,
  ACDB_PLOTOFFSET_DEFAULT,
  ACDB_PLOTOFFSET_MAX,
  ACDB_PLOTOFFSET_MIN,
  ACDB_PROJMODE_DEFAULT,
  ACDB_PROJMODE_MAX,
  ACDB_PROJMODE_MIN,
  ACDB_RIBBONSTATE_DEFAULT,
  ACDB_ROLLOVERTIPS_DEFAULT,
  ACDB_ROLLOVERTIPS_MAX,
  ACDB_ROLLOVERTIPS_MIN,
  ACDB_SELECTIONEFFECT_DEFAULT,
  ACDB_SELECTIONEFFECT_MAX,
  ACDB_SELECTIONEFFECT_MIN,
  ACDB_SELECTIONEFFECTCOLOR_DEFAULT,
  ACDB_SELECTIONEFFECTCOLOR_MAX,
  ACDB_SELECTIONEFFECTCOLOR_MIN,
  ACDB_SORTENTS_DEFAULT,
  ACDB_SORTENTS_MAX,
  ACDB_SORTENTS_MIN,
  ACDB_STATUSBAR_DEFAULT,
  ACDB_STATUSBAR_MAX,
  ACDB_STATUSBAR_MIN,
  ACDB_TRIMMODE_DEFAULT,
  ACDB_TRIMMODE_MAX,
  ACDB_TRIMMODE_MIN,
  ACDB_UCSAXISANG_DEFAULT,
  ACDB_UCSFOLLOW_DEFAULT,
  ACDB_UCSFOLLOW_MAX,
  ACDB_UCSFOLLOW_MIN,
  ACDB_UCSICON_DEFAULT,
  ACDB_UCSICON_MAX,
  ACDB_UCSICON_MIN,
  ACDB_UCSSELECTMODE_DEFAULT,
  ACDB_UCSSELECTMODE_MAX,
  ACDB_UCSSELECTMODE_MIN,
  ACDB_UCSVIEW_DEFAULT,
  ACDB_UCSVIEW_MAX,
  ACDB_UCSVIEW_MIN,
  ACDB_UCSVP_DEFAULT,
  ACDB_UCSVP_MAX,
  ACDB_UCSVP_MIN,
  ACDB_WORLDUCS_DEFAULT,
  acdbCoerceIntegerSysVar,
  acdbCoerceUcsAxisAngSysVar,
  ByLayer,
  DEFAULT_HATCH_PATTERN_METRIC,
  DEFAULT_MLEADER_STYLE,
  DEFAULT_MLINE_STYLE,
  DEFAULT_TEXT_STYLE
} from '../misc/AcDbConstants.js'
import { AcDbLinearUnits } from '../misc/AcDbLinearUnits.js'
import { AcDbUnitsValue } from '../misc/AcDbUnitsValue.js'
import type { AcDbDatabase } from './AcDbDatabase.js'
import { AcDbSystemVariables } from './AcDbSystemVariables.js'

/**
 * Best-effort default for {@link AcDbSystemVariables.LOGINNAME}.
 * Prefers common OS environment variables when running under Node.
 */
function detectDefaultLoginName(): string {
  try {
    const env =
      typeof process !== 'undefined' && process.env ? process.env : undefined
    if (!env) return ''
    const name = env.USERNAME || env.USER || env.LOGNAME || ''
    return typeof name === 'string' ? name.trim() : ''
  } catch {
    return ''
  }
}

/**
 * Supported AutoCAD system variable data type name.
 */
export type AcDbSysVarTypeName =
  | 'string'
  | 'color'
  | 'number'
  | 'boolean'
  | 'point'
  | 'transparency'
  | 'unknown'

/**
 * Supported AutoCAD system variable data type name.
 */
export type AcDbSysVarType =
  | string
  | number
  | boolean
  | AcGePointLike
  | AcCmColor
  | AcCmTransparency

/**
 * Definition for a system variable in our registry.
 */
export interface AcDbSysVarDescriptor {
  /** System variable name, e.g., "CLAYER" */
  name: string

  /** Expected variable type */
  type: AcDbSysVarTypeName

  /** The flag to indicate whether it is one database-resident variable. */
  isDbVar: boolean

  /** Optional description (documentation) */
  description?: string

  /** Optional default value */
  defaultValue?: AcDbSysVarType

  /** When true, the variable cannot be changed via setVar. */
  readOnly?: boolean
}

/**
 * Event arguments for system variable related events.
 */
export interface AcDbSysVarEventArgs {
  /** The database that triggered the event */
  database: AcDbDatabase
  /** The system variable name */
  name: string
  /** The new value of system variable */
  newVal: AcDbSysVarType
  /** The old value of system variable */
  oldVal?: AcDbSysVarType
}

/**
 * Main manager responsible for:
 * - registry of known system variables
 * - caching values
 * - invoking backend getVar/setVar
 * - dispatching sysvar change events
 */
export class AcDbSysVarManager {
  private static _instance: AcDbSysVarManager | null = null

  /** Singleton accessor */
  public static instance(): AcDbSysVarManager {
    if (!this._instance) this._instance = new AcDbSysVarManager()
    return this._instance
  }

  /** Registered system variable metadata */
  private registry = new Map<string, AcDbSysVarDescriptor>()

  /** Cached current values for non-database-resident variables. */
  private cache = new Map<string, unknown>()

  /** System variable related events */
  public readonly events = {
    /**
     * Fired after a system variable is changed directly through the SETVAR command or
     * by entering the variable name at the command line.
     */
    sysVarChanged: new AcCmEventManager<AcDbSysVarEventArgs>()
  }

  /** Registers all known system variables in alphabetical order by name. */
  private constructor() {
    this.registerVar({
      name: AcDbSystemVariables.ANNOALLVISIBLE,
      type: 'boolean',
      isDbVar: true,
      defaultValue: true
    })
    /**
     * Base angle for zero direction (**ANGBASE**), in radians.
     */
    this.registerVar({
      name: AcDbSystemVariables.ANGBASE,
      type: 'number',
      isDbVar: true,
      defaultValue: 0
    })
    /**
     * Direction of positive angles (**ANGDIR**).
     * - `0`: Counterclockwise
     * - `1`: Clockwise
     */
    this.registerVar({
      name: AcDbSystemVariables.ANGDIR,
      type: 'number',
      isDbVar: true,
      defaultValue: 0
    })
    /**
     * Sets the angular unit display format for angles (not the geometric angle itself).
     * Integer codes match AutoCAD and {@link AcDbAngleUnits}:
     * - `0`: Decimal degrees
     * - `1`: Degrees/minutes/seconds
     * - `2`: Gradians
     * - `3`: Radians
     * - `4`: Surveyor's units
     *
     * @see https://help.autodesk.com/view/ACD/2027/ENU/?caas=caas/documentation/ACD/2014/ENU/files/GUID-C7C0F6A5-7982-43DB-97F9-5B9B0044E9FA-htm.html
     */
    this.registerVar({
      name: AcDbSystemVariables.AUNITS,
      type: 'number',
      isDbVar: true,
      defaultValue: AcDbAngleUnits.DecimalDegrees
    })
    /**
     * Sets the display precision for angles (number of decimal places or equivalent), used together
     * with {@link AcDbDatabase.aunits | AUNITS}. Typical range in AutoCAD is **0??**; initial value **0**.
     *
     * @see https://help.autodesk.com/view/ACD/2025/ENU/?guid=GUID-EE1ED20C-1096-4299-820F-83F1BC9B96F3
     */
    this.registerVar({
      name: AcDbSystemVariables.AUPREC,
      type: 'number',
      isDbVar: true,
      defaultValue: 0
    })
    this.registerVar({
      name: AcDbSystemVariables.CANNOSCALE,
      type: 'string',
      isDbVar: true,
      defaultValue: '1:1'
    })
    this.registerVar({
      name: AcDbSystemVariables.CECOLOR,
      type: 'color',
      isDbVar: true,
      defaultValue: new AcCmColor(AcCmColorMethod.ByLayer)
    })
    this.registerVar({
      name: AcDbSystemVariables.CELTSCALE,
      type: 'number',
      isDbVar: true,
      defaultValue: -1
    })
    this.registerVar({
      name: AcDbSystemVariables.CELTYPE,
      type: 'string',
      isDbVar: true,
      defaultValue: ByLayer
    })
    this.registerVar({
      name: AcDbSystemVariables.CELWEIGHT,
      type: 'number',
      isDbVar: true,
      defaultValue: AcGiLineWeight.ByLayer
    })
    this.registerVar({
      name: AcDbSystemVariables.CETRANSPARENCY,
      type: 'transparency',
      isDbVar: true,
      defaultValue: new AcCmTransparency()
    })
    /**
     * First chamfer distance when CHAMMODE is 0. Saved in the drawing.
     */
    this.registerVar({
      name: AcDbSystemVariables.CHAMFERA,
      type: 'number',
      isDbVar: true,
      defaultValue: 0
    })
    /**
     * Second chamfer distance when CHAMMODE is 0. Saved in the drawing.
     */
    this.registerVar({
      name: AcDbSystemVariables.CHAMFERB,
      type: 'number',
      isDbVar: true,
      defaultValue: 0
    })
    /**
     * Chamfer length when CHAMMODE is 1. Saved in the drawing.
     */
    this.registerVar({
      name: AcDbSystemVariables.CHAMFERC,
      type: 'number',
      isDbVar: true,
      defaultValue: 0
    })
    /**
     * Chamfer angle in degrees when CHAMMODE is 1. Saved in the drawing.
     */
    this.registerVar({
      name: AcDbSystemVariables.CHAMFERD,
      type: 'number',
      isDbVar: true,
      defaultValue: 0
    })
    /**
     * CHAMFER input method: 0 = two distances, 1 = length + angle. Not saved.
     */
    this.registerVar({
      name: AcDbSystemVariables.CHAMMODE,
      type: 'number',
      isDbVar: false,
      defaultValue: ACDB_CHAMMODE_DEFAULT
    })
    this.registerVar({
      name: AcDbSystemVariables.CLAYER,
      type: 'string',
      isDbVar: true,
      defaultValue: '0'
    })
    /**
     * Sets the name of the current multileader style.
     */
    this.registerVar({
      name: AcDbSystemVariables.CMLEADERSTYLE,
      type: 'string',
      isDbVar: true,
      defaultValue: DEFAULT_MLEADER_STYLE
    })
    /**
     * Controls the overall width of a multiline.
     */
    this.registerVar({
      name: AcDbSystemVariables.CMLSCALE,
      type: 'number',
      isDbVar: true,
      defaultValue: 1
    })
    /**
     * Sets the multiline style that governs the appearance of the multiline.
     */
    this.registerVar({
      name: AcDbSystemVariables.CMLSTYLE,
      type: 'string',
      isDbVar: true,
      defaultValue: DEFAULT_MLINE_STYLE
    })
    /**
     * Color theme of UI elements
     * - 0:	Dark theme
     * - 1:	Light theme
     */
    this.registerVar({
      name: AcDbSystemVariables.COLORTHEME,
      type: 'number',
      isDbVar: false,
      defaultValue: 0
    })
    /**
     * Controls command-result preview (FILLET/CHAMFER second-object hover,
     * and AutoCAD's TRIM/EXTEND/BREAK/LENGTHEN/ERASE family).
     * Saved in the registry. AutoCAD initial value is 1.
     *
     * @see https://help.autodesk.com/cloudhelp/2025/ENU/AutoCAD-Core/files/GUID-2B245436-029A-4E14-92C2-0ED4F4F1362E.htm
     */
    this.registerVar({
      name: AcDbSystemVariables.COMMANDPREVIEW,
      type: 'number',
      isDbVar: false,
      defaultValue: ACDB_COMMANDPREVIEW_DEFAULT
    })
    /**
     * Controls whether hatch objects are included in drawing comparison.
     * - 0: Hatch objects are excluded (AutoCAD default)
     * - 1: Hatch objects are included
     *
     * Saved in the drawing.
     *
     * @see https://help.autodesk.com/view/ACD/2025/ENU/?guid=GUID-BBB5E4A0-B607-4898-9A6B-A65C51551EE5
     */
    this.registerVar({
      name: AcDbSystemVariables.COMPAREHATCH,
      type: 'number',
      isDbVar: true,
      defaultValue: ACDB_COMPAREHATCH_DEFAULT
    })
    /**
     * Controls whether a change in an object's non-geometric property is
     * identified as a change between two drawing revisions (bitcode sum):
     * - 0: Property changes are not included (AutoCAD default)
     * - 1: Color
     * - 2: Layer
     * - 4: Linetype
     * - 8: Linetype scale
     * - 16: Lineweight
     * - 32: Transparency
     * - 64: Thickness
     *
     * Saved in the registry (not in the drawing).
     *
     * @see https://help.autodesk.com/view/ACD/2025/ENU/?guid=GUID-FC52193A-3801-42D1-B5C3-873B192B36B2
     */
    this.registerVar({
      name: AcDbSystemVariables.COMPAREPROPS,
      type: 'number',
      isDbVar: false,
      defaultValue: ACDB_COMPAREPROPS_DEFAULT
    })
    /**
     * Offset distance between a change-set boundary and the revision cloud.
     * Valid range is **1–25**; higher values produce a larger cloud.
     * Saved in the drawing. AutoCAD initial value is **5**.
     *
     * @see https://help.autodesk.com/view/ACD/2025/ENU/?guid=GUID-7A230058-048B-4EE6-949D-105AF6AC8E73
     */
    this.registerVar({
      name: AcDbSystemVariables.COMPARERCMARGIN,
      type: 'number',
      isDbVar: true,
      defaultValue: ACDB_COMPARERCMARGIN_DEFAULT
    })
    /**
     * Controls whether text objects are included in drawing comparison.
     * - 0: Text objects are excluded
     * - 1: Text objects are included (AutoCAD default)
     *
     * Saved in the drawing.
     *
     * @see https://help.autodesk.com/view/ACD/2025/ENU/?guid=GUID-1BE58261-FA5F-4914-BAC6-C1DF7E3D1E9C
     */
    this.registerVar({
      name: AcDbSystemVariables.COMPARETEXT,
      type: 'number',
      isDbVar: true,
      defaultValue: ACDB_COMPARETEXT_DEFAULT
    })
    /**
     * Decimal-place tolerance used when comparing two drawings. Objects are
     * considered identical when they differ by at most this precision.
     * Valid range is **0–14**. Saved in the drawing. AutoCAD initial value is **6**.
     *
     * @see https://help.autodesk.com/view/ACD/2025/ENU/?guid=GUID-3131F7C8-7199-4EC5-9892-88C2D2A86F78
     */
    this.registerVar({
      name: AcDbSystemVariables.COMPARETOLERANCE,
      type: 'number',
      isDbVar: true,
      defaultValue: ACDB_COMPARETOLERANCE_DEFAULT
    })
    /**
     * Name of the current Model or layout tab. Setting CTAB activates that
     * tab (and updates TILEMODE). Saved in the drawing. AutoCAD initial
     * value is `"Model"`.
     *
     * @see https://help.autodesk.com/view/CIV3D/2017/ENU/?guid=GUID-20529853-0C88-4417-8D8C-9783E9789BBC
     */
    this.registerVar({
      name: AcDbSystemVariables.CTAB,
      type: 'string',
      isDbVar: true,
      defaultValue: 'Model'
    })
    /**
     * Size of the crosshair as a percentage of screen size.
     * Valid range is **1–100**. Saved in the registry. AutoCAD initial value is **5**.
     */
    this.registerVar({
      name: AcDbSystemVariables.CURSORSIZE,
      type: 'number',
      isDbVar: false,
      defaultValue: ACDB_CURSORSIZE_DEFAULT
    })
    /**
     * - 0: All Dynamic Input features, including dynamic prompts, off
     * - 1: Pointer input on
     * - 2: Dimensional input on
     * - 3: Both pointer input and dimensional input on
     */
    this.registerVar({
      name: AcDbSystemVariables.DYNMODE,
      type: 'number',
      isDbVar: false,
      defaultValue: 3
    })
    this.registerVar({
      name: AcDbSystemVariables.DYNPROMPT,
      type: 'boolean',
      isDbVar: false,
      defaultValue: true
    })
    /**
     * Stores the name of the current drawing, including its file extension.
     * Read-only; synchronized with the active {@link AcDbDatabase} (for example
     * {@link acdbHostApplicationServices | workingDatabase}).
     *
     * @see https://help.autodesk.com/view/ACD/2023/ENU/?caas=caas/documentation/ACD/2014/ENU/files/GUID-A89861EF-5F4F-46C6-A1DB-9D985A3858C9-htm.html
     */
    this.registerVar({
      name: AcDbSystemVariables.DWGNAME,
      type: 'string',
      isDbVar: true,
      readOnly: true,
      defaultValue: 'Drawing1.dwg'
    })
    /**
     * FILLET Polyline arc-segment policy. Saved in the registry.
     * - 0: Legacy — do not fillet arc segments
     * - 1: Fillet arc segments (AutoCAD default)
     *
     * @see https://help.autodesk.com/cloudhelp/2026/ENU/AutoCAD-Core/files/GUID-DD802826-BEE4-4B85-9B76-E9A3FBD02E24.htm
     */
    this.registerVar({
      name: AcDbSystemVariables.FILLETPOLYARC,
      type: 'number',
      isDbVar: false,
      defaultValue: ACDB_FILLETPOLYARC_DEFAULT
    })
    /**
     * Current 2D fillet radius. Saved in the drawing.
     *
     * @see https://help.autodesk.com/cloudhelp/2025/ENU/AutoCAD-LT/files/GUID-BA2DD5FF-B663-48DB-95A8-6DEAFCEDDBF5.htm
     */
    this.registerVar({
      name: AcDbSystemVariables.FILLETRAD,
      type: 'number',
      isDbVar: true,
      defaultValue: 0
    })
    /**
     * Controls the color of unselected grips as an ACI color index. Valid
     * range is **1??55**. Saved in the registry (not in the drawing).
     *
     * @see https://help.autodesk.com/view/ACD/2024/ENU/?guid=GUID-6D239124-BCB9-430F-91F8-7D7C4DC1A0A4
     */
    this.registerVar({
      name: AcDbSystemVariables.GRIPCOLOR,
      type: 'number',
      isDbVar: false,
      defaultValue: ACDB_GRIPCOLOR_DEFAULT
    })
    /**
     * Controls the color of selected (hot) grips as an ACI color index. Valid
     * range is **1??55**. Saved in the registry (not in the drawing).
     *
     * @see https://help.autodesk.com/view/ACD/2024/ENU/?guid=GUID-96ABB239-7C6F-431B-BB37-672123472EC8
     */
    this.registerVar({
      name: AcDbSystemVariables.GRIPHOT,
      type: 'number',
      isDbVar: false,
      defaultValue: ACDB_GRIPHOT_DEFAULT
    })
    /**
     * Suppresses the display of grips when the initial selection set includes
     * more than the specified number of objects. Valid range is **0??2767**;
     * `0` always displays grips. Saved in the registry (not in the drawing).
     *
     * @see https://help.autodesk.com/view/ACD/2022/ENU/?guid=GUID-705F3A42-4A2F-4B5C-A2A6-0CF8949B8ED5
     */
    this.registerVar({
      name: AcDbSystemVariables.GRIPOBJLIMIT,
      type: 'number',
      isDbVar: false,
      defaultValue: 100
    })
    /**
     * Controls the display of grips on selected objects.
     * - 0: Hides grips
     * - 1: Displays grips
     * - 2: Displays additional midpoint grips on polyline segments
     *
     * Saved in the registry (not in the drawing).
     *
     * @see https://help.autodesk.com/view/ACD/2024/ENU/?caas=caas/documentation/ACDLT/2014/ENU/files/GUID-97AD30F3-A1A3-4027-91B7-49008841A447-htm.html
     */
    this.registerVar({
      name: AcDbSystemVariables.GRIPS,
      type: 'number',
      isDbVar: false,
      defaultValue: 2
    })
    /**
     * Controls how grips are displayed when group selection is on and a group
     * member is selected (`GROUPDISPLAYMODE`):
     * - 0: grips on all objects in the selected group
     * - 1: single grip at the center of the grouped objects
     * - 2: bounding box around the grouped objects, plus a center grip
     *
     * Saved in the registry (not in the drawing). AutoCAD initial value is **2**.
     *
     * @see https://help.autodesk.com/view/ACD/2027/ENU/?guid=GUID-1EDF8F98-A769-415C-9FF3-B8C304369094
     */
    this.registerVar({
      name: AcDbSystemVariables.GROUPDISPLAYMODE,
      type: 'number',
      isDbVar: false,
      defaultValue: 2
    })
    /**
     * Sets the size of the grip box, in device-independent pixels. Valid range
     * is **1–255**. Saved in the registry (not in the drawing).
     *
     * @see https://help.autodesk.com/view/ACD/2024/ENU/?guid=GUID-5F355F5F-0DDE-49B4-B253-C6BA717BAF8B
     */
    this.registerVar({
      name: AcDbSystemVariables.GRIPSIZE,
      type: 'number',
      isDbVar: false,
      defaultValue: ACDB_GRIPSIZE_DEFAULT
    })
    /**
     * Sets the default angle, in radians, for new hatch patterns in this session.
     */
    this.registerVar({
      name: AcDbSystemVariables.HPANG,
      type: 'number',
      isDbVar: false,
      defaultValue: 0
    })
    /**
     * Controls whether newly created arrays are associative.
     * - 0: Not associative
     * - 1: Associative
     */
    this.registerVar({
      name: AcDbSystemVariables.ARRAYASSOCIATIVITY,
      type: 'number',
      isDbVar: false,
      defaultValue: 1
    })
    /**
     * Indicates whether the drawing is in ARRAYEDIT Source editing state.
     * Read-only through {@link setVar}; hosts use {@link setArrayEditState}.
     * - 0: Not editing array source
     * - 1: Array source edit state active
     */
    this.registerVar({
      name: AcDbSystemVariables.ARRAYEDITSTATE,
      type: 'number',
      isDbVar: false,
      readOnly: true,
      defaultValue: 0
    })
    /**
     * Default array type offered by ARRAY.
     * - 0: Rectangular
     * - 1: Path
     * - 2: Polar
     */
    this.registerVar({
      name: AcDbSystemVariables.ARRAYTYPE,
      type: 'number',
      isDbVar: false,
      defaultValue: 0
    })
    this.registerVar({
      name: AcDbSystemVariables.HPASSOC,
      type: 'number',
      isDbVar: false,
      defaultValue: 1
    })
    /**
     * Sets the default background color for new hatch patterns in the current drawing.
     * Use 'None' or '.' for no background color.
     */
    this.registerVar({
      name: AcDbSystemVariables.HPBACKGROUNDCOLOR,
      type: 'color',
      isDbVar: true,
      defaultValue: new AcCmColor(AcCmColorMethod.None)
    })
    /**
     * Sets the default color for new hatches in the current drawing.
     * Use '.' to use the current entity color.
     */
    this.registerVar({
      name: AcDbSystemVariables.HPCOLOR,
      type: 'color',
      isDbVar: true,
      defaultValue: new AcCmColor(AcCmColorMethod.ByLayer)
    })
    /**
     * Controls whether hatch patterns are doubled for user-defined patterns.
     * - 0: Off
     * - 1: On
     */
    this.registerVar({
      name: AcDbSystemVariables.HPDOUBLE,
      type: 'number',
      isDbVar: false,
      defaultValue: 0
    })
    /**
     * Controls how islands within new hatch boundaries are treated.
     * - 0: Normal
     * - 1: Outer
     * - 2: Ignore
     */
    this.registerVar({
      name: AcDbSystemVariables.HPISLANDDETECTION,
      type: 'number',
      isDbVar: false,
      defaultValue: 1
    })
    /**
     * Controls whether islands within new hatches are detected.
     * - 0: Off (no island detection)
     * - 1: On (recommended; use HPISLANDDETECTION)
     */
    this.registerVar({
      name: AcDbSystemVariables.HPISLANDDETECTIONMODE,
      type: 'number',
      isDbVar: false,
      defaultValue: ACDB_HPISLANDDETECTIONMODE_DEFAULT
    })
    /**
     * Default hatch pattern origin used when HPORIGINMODE is 0.
     */
    this.registerVar({
      name: AcDbSystemVariables.HPORIGIN,
      type: 'point',
      isDbVar: false,
      defaultValue: { x: 0, y: 0, z: 0 }
    })
    /**
     * Controls how the default hatch origin is determined.
     * - 0: Uses HPORIGIN
     * - 1: Bottom-left of hatch boundary extents
     * - 2: Bottom-right
     * - 3: Top-right
     * - 4: Top-left
     * - 5: Center
     */
    this.registerVar({
      name: AcDbSystemVariables.HPORIGINMODE,
      type: 'number',
      isDbVar: false,
      defaultValue: ACDB_HPORIGINMODE_DEFAULT
    })
    /**
     * Specifies a default layer for new hatches and fills in the current drawing.
     * Use '.' to use the current layer.
     */
    this.registerVar({
      name: AcDbSystemVariables.HPLAYER,
      type: 'string',
      isDbVar: true,
      defaultValue: '.'
    })
    /**
     * Controls the draw order of newly created hatches and fills (`HPDRAWORDER`):
     * - `0`: None
     * - `1`: Send to back of all other objects
     * - `2`: Bring to front of all other objects
     * - `3`: Send behind boundary objects (AutoCAD default)
     * - `4`: Bring in front of boundary objects
     */
    this.registerVar({
      name: AcDbSystemVariables.HPDRAWORDER,
      type: 'number',
      isDbVar: false,
      defaultValue: ACDB_HPDRAWORDER_DEFAULT
    })
    /**
     * Sets the default hatch pattern name in this session. AutoCAD uses ANSI31
     * for imperial drawings and ANGLE for metric drawings; this database defaults
     * to metric units.
     */
    this.registerVar({
      name: AcDbSystemVariables.HPNAME,
      type: 'string',
      isDbVar: false,
      defaultValue: DEFAULT_HATCH_PATTERN_METRIC
    })
    /**
     * Sets the default scale factor for new hatch patterns in this session.
     */
    this.registerVar({
      name: AcDbSystemVariables.HPSCALE,
      type: 'number',
      isDbVar: false,
      defaultValue: 1
    })
    /**
     * Controls whether one hatch object or separate hatch objects are created
     * when operating on several closed boundaries.
     * - 0: Single hatch object
     * - 1: Separate hatch objects
     */
    this.registerVar({
      name: AcDbSystemVariables.HPSEPARATE,
      type: 'number',
      isDbVar: false,
      defaultValue: 0
    })
    /**
     * Controls whether a hatch preview is displayed when specifying a hatch
     * area (hover during pick-points).
     * - 0: No preview
     * - 1: Quick preview
     *
     * @see https://help.autodesk.com/cloudhelp/2027/ENU/AutoCAD-Core/files/GUID-55E323D8-5BC3-407E-A57C-B18273325604.htm
     */
    this.registerVar({
      name: AcDbSystemVariables.HPQUICKPREVIEW,
      type: 'number',
      isDbVar: false,
      defaultValue: ACDB_HPQUICKPREVIEW_DEFAULT
    })
    /**
     * Maximum time in seconds for a hatch hover preview to generate before it
     * is cancelled. Valid range 1–300; default 2.
     *
     * @see https://help.autodesk.com/cloudhelp/2027/ENU/AutoCAD-Core/files/GUID-4AB77E71-3EA7-41E7-AE43-EFE547149D4C.htm
     */
    this.registerVar({
      name: AcDbSystemVariables.HPQUICKPREVTIMEOUT,
      type: 'number',
      isDbVar: false,
      defaultValue: ACDB_HPQUICKPREVTIMEOUT_DEFAULT
    })
    /**
     * Sets the default transparency for new hatches and fills in the current drawing.
     * Use '.' to use the current transparency.
     */
    this.registerVar({
      name: AcDbSystemVariables.HPTRANSPARENCY,
      type: 'transparency',
      isDbVar: true,
      defaultValue: new AcCmTransparency()
    })
    /**
     * Specifies a drawing-units value for automatic scaling of blocks, images, or xrefs
     * inserted or attached into this drawing. Integer codes match AutoCAD (0 = unitless,
     * 1 = inches, 4 = millimeters, etc.); see {@link AcDbUnitsValue}.
     *
     * @see https://help.autodesk.com/view/ACD/2025/ENU/?guid=GUID-A58A87BB-482B-4042-A00A-EEF55A2B4FD8
     */
    this.registerVar({
      name: AcDbSystemVariables.INSUNITS,
      type: 'number',
      isDbVar: true,
      defaultValue: AcDbUnitsValue.Millimeters
    })
    /**
     * Toggles visibility of the Model and layout tabs.
     * - 0: Model and layout tabs are hidden
     * - 1: Model and layout tabs are displayed (AutoCAD default)
     *
     * Saved in the registry (not in the drawing).
     *
     * @see https://help.autodesk.com/cloudhelp/2027/ENU/AutoCAD-Core/files/GUID-C340CB7C-F65B-4603-B8F6-9B1C6B5B5E2A.htm
     */
    this.registerVar({
      name: AcDbSystemVariables.LAYOUTTAB,
      type: 'number',
      isDbVar: false,
      defaultValue: ACDB_LAYOUTTAB_DEFAULT
    })
    /**
     * Displays the user's login name. Read-only through {@link setVar}; host
     * apps initialize it with {@link setLoginName}.
     *
     * @see https://help.autodesk.com/view/ACD/2026/ENU/?caas=caas/documentation/CIV3D/2014/ENU/filesACD/GUID-81446F4E-F6DC-442A-9889-EE777D3D49B9-htm.html
     */
    this.registerVar({
      name: AcDbSystemVariables.LOGINNAME,
      type: 'string',
      isDbVar: false,
      readOnly: true,
      defaultValue: detectDefaultLoginName()
    })
    /**
     * Sets the linear unit display format for coordinates and distances (not insertion scaling).
     * Integer codes match AutoCAD and {@link AcDbLinearUnits}:
     * - `1`: Scientific
     * - `2`: Decimal
     * - `3`: Engineering
     * - `4`: Architectural
     * - `5`: Fractional
     * - `6`: Windows desktop (processing units)
     *
     * @see https://help.autodesk.com/view/ACD/2025/ENU/?guid=GUID-D7C80D1F-B1C0-44A9-898E-B3100FF391CB
     */
    this.registerVar({
      name: AcDbSystemVariables.LUNITS,
      type: 'number',
      isDbVar: true,
      defaultValue: AcDbLinearUnits.Decimal
    })
    /**
     * Sets the display precision for linear distances (decimal places or equivalent), used together
     * with {@link AcDbDatabase.lunits | LUNITS}. Typical range in AutoCAD is **0–8**; common initial value **4**.
     *
     * @see https://help.autodesk.com/view/ACD/2027/ENU/?guid=GUID-5FFF39D6-EFC7-49F5-B56A-6023EB5C0DE7
     */
    this.registerVar({
      name: AcDbSystemVariables.LUPREC,
      type: 'number',
      isDbVar: true,
      defaultValue: 4
    })
    this.registerVar({
      name: AcDbSystemVariables.LWDISPLAY,
      type: 'boolean',
      isDbVar: true,
      defaultValue: false
    })
    /**
     * Legacy metric vs imperial flag (`0` English, `1` metric).
     */
    this.registerVar({
      name: AcDbSystemVariables.MEASUREMENT,
      type: 'number',
      isDbVar: true,
      defaultValue: 1
    })
    /**
     * Color used for measurement tool overlays (distance, area, arc).
     * Default: RGB(96, 165, 250)
     */
    this.registerVar({
      name: AcDbSystemVariables.MEASUREMENTCOLOR,
      type: 'color',
      isDbVar: false,
      defaultValue: (() => {
        const c = new AcCmColor(AcCmColorMethod.ByColor)
        c.setRGB(96, 165, 250)
        return c
      })()
    })
    /**
     * Controls TEXT/MTEXT mirroring under MIRROR (`0` readable, `1` mirrored).
     * AutoCAD default is `0`. Saved in the drawing.
     */
    this.registerVar({
      name: AcDbSystemVariables.MIRRTEXT,
      type: 'number',
      isDbVar: true,
      defaultValue: ACDB_MIRRTEXT_DEFAULT
    })
    /**
     * Background color of the model-space drawing area.
     * Default: RGB(0, 0, 0)
     */
    this.registerVar({
      name: AcDbSystemVariables.MODELBKCOLOR,
      type: 'color',
      isDbVar: false,
      defaultValue: (() => {
        const c = new AcCmColor(AcCmColorMethod.ByColor)
        c.setRGB(0, 0, 0)
        return c
      })()
    })
    /**
     * Angle between the WCS Y axis and grid north, in radians. Saved in the
     * drawing. AutoCAD initial value is `0.0`.
     *
     * @see https://help.autodesk.com/view/CIV3D/2017/ENU/?guid=GUID-ABD3783D-4D11-40B0-9499-4FC7F42E155D
     */
    this.registerVar({
      name: AcDbSystemVariables.NORTHDIRECTION,
      type: 'number',
      isDbVar: true,
      defaultValue: 0
    })
    /**
     * Running Object Snap (OSNAP) modes stored as a bitcode value.
     * Each snap type corresponds to a bit, and the values are added together.
     */
    this.registerVar({
      name: AcDbSystemVariables.OSMODE,
      type: 'number',
      isDbVar: true,
      defaultValue: 0
    })
    /**
     * Constrains cursor movement to the perpendicular (orthogonal locking).
     * - `0`: Turns off Ortho mode
     * - `1`: Turns on Ortho mode
     *
     * @see https://help.autodesk.com/view/ACD/2027/ENU/?caas=caas/documentation/ACD/2014/ENU/files/GUID-CF142B68-675B-452F-B3A8-7831DDB71BD0-htm.html
     */
    this.registerVar({
      name: AcDbSystemVariables.ORTHOMODE,
      type: 'number',
      isDbVar: true,
      defaultValue: 0
    })
    /**
     * Enables open-file performance profiling. When on, stage timings and
     * block-cache stats are printed to the console after the drawing finishes
     * converting. Not stored in the DWG (session/registry style).
     */
    this.registerVar({
      name: AcDbSystemVariables.OPENPROF,
      type: 'boolean',
      isDbVar: false,
      defaultValue: false
    })
    /**
     * Background color of the paper-space (layout) drawing area.
     * Default: RGB(255, 255, 255)
     */
    this.registerVar({
      name: AcDbSystemVariables.PAPERBKCOLOR,
      type: 'color',
      isDbVar: false,
      defaultValue: (() => {
        const c = new AcCmColor(AcCmColorMethod.ByColor)
        c.setRGB(255, 255, 255)
        return c
      })()
    })
    /**
     * Object selection target height in device-independent pixels
     * (`PICKBOX`). AutoCAD initial value is **3**; range **0–50**.
     *
     * @see https://help.autodesk.com/cloudhelp/2026/ENU/AutoCAD-Core/files/GUID-363698CF-C3DC-4770-81EF-CB09D86B3D3A.htm
     */
    this.registerVar({
      name: AcDbSystemVariables.PICKBOX,
      type: 'number',
      isDbVar: false,
      defaultValue: ACDB_PICKBOX_DEFAULT
    })
    /**
     * Controls group selection and associative hatch selection (`PICKSTYLE`):
     * - 0: no group selection or associative hatch selection
     * - 1: group selection
     * - 2: associative hatch selection
     * - 3: group selection and associative hatch selection
     *
     * Saved in the registry (not in the drawing). AutoCAD initial value is **1**.
     *
     * @see https://help.autodesk.com/view/ACD/2027/ENU/?guid=GUID-0F1D2321-E474-48AA-9179-98F17CCCA239
     */
    this.registerVar({
      name: AcDbSystemVariables.PICKSTYLE,
      type: 'number',
      isDbVar: false,
      defaultValue: 1
    })
    /**
     * Reference for the plot offset values a page setup shows and accepts:
     * - 0: Printable area (AutoCAD default)
     * - 1: Edge of the paper
     *
     * Saved in the registry (not in the drawing). The stored plot origin is
     * always relative to the printable area, so changing this variable does
     * not move existing layouts.
     *
     * @see https://help.autodesk.com/view/ACD/2027/ENU/?guid=GUID-6890E492-8774-4DFA-B808-9E179431E84B
     */
    this.registerVar({
      name: AcDbSystemVariables.PLOTOFFSET,
      type: 'number',
      isDbVar: false,
      defaultValue: ACDB_PLOTOFFSET_DEFAULT
    })
    /**
     * Stores additional angles for polar tracking and polar snap.
     * Up to 10 angles separated by semicolons (;). Unlike POLARANG, values are
     * absolute angles rather than increments. Only effective when POLARMODE bit 4 is on.
     *
     * @see https://help.autodesk.com/view/ACD/2027/ENU/?guid=GUID-73162BAB-C98D-4159-A653-E4C7D4CB38C3
     */
    this.registerVar({
      name: AcDbSystemVariables.POLARADDANG,
      type: 'string',
      isDbVar: false,
      defaultValue: ''
    })
    /**
     * Controls settings for polar and object snap tracking (bitcode sum):
     * - Bit 0: `0` = measure polar angles from current UCS; `1` = from selected objects
     * - Bit 2: `0` = track orthogonally only; `2` = use polar tracking in object snap tracking
     * - Bit 4: `0` = do not use additional polar angles; `4` = use POLARADDANG angles
     * - Bit 8: `0` = acquire tracking points automatically; `8` = press SHIFT to acquire
     *
     * @see https://help.autodesk.com/view/ACD/2027/ENU/?guid=GUID-D91628CC-9975-4DBF-8D02-10B23A6F3ED5
     */
    this.registerVar({
      name: AcDbSystemVariables.POLARMODE,
      type: 'number',
      isDbVar: false,
      defaultValue: 0
    })
    /**
     * Sets the polar angle increment for polar tracking alignment paths, in degrees.
     * Common values: 90, 45, 30, 22.5, 18, 15, 10, and 5.
     *
     * @see https://help.autodesk.com/view/ACD/2027/ENU/?guid=GUID-0CF67F9E-F953-43D6-9227-0D56E0E693ED
     */
    this.registerVar({
      name: AcDbSystemVariables.POLARANG,
      type: 'number',
      isDbVar: false,
      defaultValue: 90
    })
    /**
     * Projection mode for TRIM / EXTEND. Saved in the registry.
     * - 0: True 3D (no projection)
     * - 1: Project to UCS XY (AutoCAD default)
     * - 2: Project to current view
     *
     * @see https://help.autodesk.com/cloudhelp/2027/ENU/AutoCAD-Core/files/GUID-8735A062-2688-44A7-809A-9883761533F9.htm
     */
    this.registerVar({
      name: AcDbSystemVariables.PROJMODE,
      type: 'number',
      isDbVar: false,
      defaultValue: ACDB_PROJMODE_DEFAULT
    })
    /**
     * Indicates whether the ribbon palette is open or closed.
     * Read-only through {@link setVar}; hosts use {@link setRibbonState}.
     * - 0: Ribbon is closed
     * - 1: Ribbon is open (AutoCAD default)
     *
     * Not saved (session-scoped).
     *
     * @see https://help.autodesk.com/view/ACD/2024/ENU/?guid=GUID-61E4267F-6957-4A0D-A2B6-69FB0674331C
     */
    this.registerVar({
      name: AcDbSystemVariables.RIBBONSTATE,
      type: 'number',
      isDbVar: false,
      readOnly: true,
      defaultValue: ACDB_RIBBONSTATE_DEFAULT
    })
    /**
     * Controls the display of rollover tooltips when the cursor hovers over an object.
     * - 0: Object rollover tooltips are not displayed
     * - 1: Object rollover tooltips are displayed (AutoCAD default)
     *
     * Saved in the registry (not in the drawing).
     *
     * @see https://help.autodesk.com/view/CIV3D/2017/ENU/?guid=GUID-22E75D39-E601-41BD-935C-B359345DC47E
     */
    this.registerVar({
      name: AcDbSystemVariables.ROLLOVERTIPS,
      type: 'number',
      isDbVar: false,
      defaultValue: ACDB_ROLLOVERTIPS_DEFAULT
    })
    /**
     * Specifies the visual effect used when objects are selected.
     * - 0: Dashed lines
     * - 1: Glowing highlight when hardware acceleration is on (AutoCAD default)
     *
     * Saved in the registry (not in the drawing).
     *
     * @see https://help.autodesk.com/view/CIV3D/2017/ENU/?guid=GUID-E3D7841C-87EB-4F5C-86C7-213FF9469BA8
     */
    this.registerVar({
      name: AcDbSystemVariables.SELECTIONEFFECT,
      type: 'number',
      isDbVar: false,
      defaultValue: ACDB_SELECTIONEFFECT_DEFAULT
    })
    /**
     * Sets the color of the glowing highlighting effect on object selection.
     * - 0: AutoCAD built-in glow color (approximately ACI 164)
     * - 1–255: AutoCAD Color Index (ACI) colors
     *
     * Only applies when SELECTIONEFFECT is 1. Saved in the registry.
     *
     * @see https://help.autodesk.com/view/CIV3D/2017/ENU/?guid=GUID-CBB90ED0-9C2C-401A-B849-0EAD4E15DC7E
     */
    this.registerVar({
      name: AcDbSystemVariables.SELECTIONEFFECTCOLOR,
      type: 'number',
      isDbVar: false,
      defaultValue: ACDB_SELECTIONEFFECTCOLOR_DEFAULT
    })
    /**
     * Controls whether Default, Edit, and Command mode shortcut menus are available in the drawing area.
     * - 0: Disables all Default, Edit, and Command mode shortcut menus.
     * - 1: Enables Default mode shortcut menus.
     * - 2: Enables Edit mode shortcut menus.
     * - 4: Enables Command mode shortcut menus whenever a command is active.
     * - 8: Enables Command mode shortcut menus only when command options are currently available at the Command prompt.
     * - 16: Enables the display of a shortcut menu when the right button on the pointing device is held down long enough
     */
    this.registerVar({
      name: AcDbSystemVariables.SHORTCUTMENU,
      type: 'number',
      isDbVar: false,
      defaultValue: 0
    })
    /**
     * Controls object sorting methods (`$SORTENTS`, bitcode sum `0`–`127`).
     * Saved in the drawing header. AutoCAD default is `127`.
     */
    this.registerVar({
      name: AcDbSystemVariables.SORTENTS,
      type: 'number',
      isDbVar: true,
      defaultValue: ACDB_SORTENTS_DEFAULT
    })
    /**
     * Controls the display of the status bar.
     * - 0: Hides the status bar
     * - 1: Displays the status bar (AutoCAD default)
     *
     * Saved in the registry (not in the drawing).
     *
     * @see https://help.autodesk.com/view/ACD/2024/ENU/?guid=GUID-96BA1B54-760A-4B99-8D48-A87EC98BA2EF
     */
    this.registerVar({
      name: AcDbSystemVariables.STATUSBAR,
      type: 'number',
      isDbVar: false,
      defaultValue: ACDB_STATUSBAR_DEFAULT
    })
    this.registerVar({
      name: AcDbSystemVariables.TEXTSTYLE,
      type: 'string',
      isDbVar: true,
      defaultValue: DEFAULT_TEXT_STYLE
    })
    /**
     * Controls whether selected edges for chamfers and fillets are trimmed.
     * Saved in the registry. AutoCAD initial value is 1.
     * - 0: Leave selected edges intact
     * - 1: Trim to chamfer/fillet ends
     *
     * @see https://help.autodesk.com/view/ACD/2024/ENU/?guid=GUID-3D639DCE-5A01-4C07-899D-0595F8DDEBF7
     */
    this.registerVar({
      name: AcDbSystemVariables.TRIMMODE,
      type: 'number',
      isDbVar: false,
      defaultValue: ACDB_TRIMMODE_DEFAULT
    })
    /**
     * Controls model space vs paper space (**TILEMODE**).
     * - `0`: Paper space (named layout) active
     * - `1`: Model space active
     *
     * Integer, saved in the drawing header. AutoCAD initial value is `1`.
     *
     * @see https://help.autodesk.com/view/ACD/2027/ENU/?guid=GUID-02F55DD8-1EB1-493C-929D-A7CFDE55C348
     */
    this.registerVar({
      name: AcDbSystemVariables.TILEMODE,
      type: 'number',
      isDbVar: true,
      defaultValue: 1
    })
    /**
     * Default UCS axis-rotation angle in degrees. Saved in the registry.
     * Valid values: 5, 10, 15, 18, 22.5, 30, 45, 90, 180.
     *
     * @see https://help.autodesk.com/cloudhelp/2027/ENU/AutoCAD-Core/files/GUID-C370B5F1-9A62-4394-9973-939BD2071904.htm
     */
    this.registerVar({
      name: AcDbSystemVariables.UCSAXISANG,
      type: 'number',
      isDbVar: false,
      defaultValue: ACDB_UCSAXISANG_DEFAULT
    })
    /**
     * UCS name used as the base for orthographic UCS definitions.
     * Saved in the drawing. AutoCAD initial value is `""` (World).
     *
     * @see https://help.autodesk.com/cloudhelp/2027/ENU/AutoCAD-Core/files/GUID-1ACE78C5-459C-4BC1-85DA-18FC9C5FD572.htm
     */
    this.registerVar({
      name: AcDbSystemVariables.UCSBASE,
      type: 'string',
      isDbVar: true,
      defaultValue: ''
    })
    /**
     * When on, changing the UCS generates a plan view. Viewport-backed
     * (ObjectARX `AcDbViewportTableRecord::ucsFollowMode`); not an
     * `AcDbDatabase` field. SETVAR reads/writes VPORT `*Active`.
     *
     * @see https://help.autodesk.com/cloudhelp/2027/ENU/AutoCAD-Core/files/GUID-C07B8F08-8854-4A84-94A6-98C5B9A2522A.htm
     */
    this.registerVar({
      name: AcDbSystemVariables.UCSFOLLOW,
      type: 'number',
      isDbVar: false,
      defaultValue: ACDB_UCSFOLLOW_DEFAULT
    })
    /**
     * UCS icon visibility and placement. Viewport-backed (ObjectARX
     * `iconEnabled` / `iconAtOrigin` on the active VPORT). Values:
     * - 0: Off
     * - 1: On at lower-left
     * - 2: Origin placement when icon is on
     * - 3: On at origin when possible (AutoCAD default)
     *
     * @see https://help.autodesk.com/cloudhelp/2027/ENU/AutoCAD-Core/files/GUID-BCC7DA63-7F74-4F61-8605-E36A010FD33A.htm
     */
    this.registerVar({
      name: AcDbSystemVariables.UCSICON,
      type: 'number',
      isDbVar: false,
      defaultValue: ACDB_UCSICON_DEFAULT
    })
    /**
     * Current UCS name for the active viewport. Read-only; empty when unnamed.
     *
     * @see https://help.autodesk.com/cloudhelp/2027/ENU/AutoCAD-Core/files/GUID-7F43D2F1-8AE0-4089-80B1-26EA037B0709.htm
     */
    this.registerVar({
      name: AcDbSystemVariables.UCSNAME,
      type: 'string',
      isDbVar: true,
      readOnly: true,
      defaultValue: ''
    })
    /**
     * Current UCS origin in WCS. Read-only. Saved in the drawing.
     *
     * @see https://help.autodesk.com/cloudhelp/2027/ENU/AutoCAD-Core/files/GUID-E74F3E89-C887-44EE-9369-F0ED67607169.htm
     */
    this.registerVar({
      name: AcDbSystemVariables.UCSORG,
      type: 'point',
      isDbVar: true,
      readOnly: true,
      defaultValue: { x: 0, y: 0, z: 0 }
    })
    /**
     * Whether the UCS icon is grip-selectable. Saved in the registry.
     *
     * @see https://help.autodesk.com/cloudhelp/2027/ENU/AutoCAD-Core/files/GUID-5AEDA561-BE5F-42E0-9A49-0894CCFBE020.htm
     */
    this.registerVar({
      name: AcDbSystemVariables.UCSSELECTMODE,
      type: 'number',
      isDbVar: false,
      defaultValue: ACDB_UCSSELECTMODE_DEFAULT
    })
    /**
     * Whether the current UCS is stored with named views. Saved in the registry.
     *
     * @see https://help.autodesk.com/cloudhelp/2027/ENU/AutoCAD-Core/files/GUID-37336AF7-160A-4A87-9688-46DE8929975C.htm
     */
    this.registerVar({
      name: AcDbSystemVariables.UCSVIEW,
      type: 'number',
      isDbVar: false,
      defaultValue: ACDB_UCSVIEW_DEFAULT
    })
    /**
     * Whether this viewport locks / saves its own UCS. Viewport-backed
     * (ObjectARX `AcDbViewportTableRecord::ucsSavedWithViewport`); not an
     * `AcDbDatabase` field. SETVAR reads/writes VPORT `*Active`. Values:
     * - 0: Unlocked; UCS follows the current viewport
     * - 1: Locked; UCS stored with the viewport (AutoCAD default)
     *
     * @see https://help.autodesk.com/cloudhelp/2027/ENU/AutoCAD-Core/files/GUID-F71044DB-48DE-4D02-89E4-B1C2BC4C64A0.htm
     */
    this.registerVar({
      name: AcDbSystemVariables.UCSVP,
      type: 'number',
      isDbVar: false,
      defaultValue: ACDB_UCSVP_DEFAULT
    })
    /**
     * Current UCS X direction. Read-only. Saved in the drawing.
     *
     * @see https://help.autodesk.com/cloudhelp/2027/ENU/AutoCAD-Core/files/GUID-F2A48D4C-47E8-4147-8580-C604351A8D27.htm
     */
    this.registerVar({
      name: AcDbSystemVariables.UCSXDIR,
      type: 'point',
      isDbVar: true,
      readOnly: true,
      defaultValue: { x: 1, y: 0, z: 0 }
    })
    /**
     * Current UCS Y direction. Read-only. Saved in the drawing.
     *
     * @see https://help.autodesk.com/cloudhelp/2027/ENU/AutoCAD-Core/files/GUID-F2E99479-FC68-4460-BE1F-68383AC1BE98.htm
     */
    this.registerVar({
      name: AcDbSystemVariables.UCSYDIR,
      type: 'point',
      isDbVar: true,
      readOnly: true,
      defaultValue: { x: 0, y: 1, z: 0 }
    })
    /**
     * Feet-inch / fractional delimiter style used with **LUNITS** (`0` report, `1` input).
     */
    this.registerVar({
      name: AcDbSystemVariables.UNITMODE,
      type: 'number',
      isDbVar: true,
      defaultValue: 0
    })
    /**
     * Whether the current UCS matches the WCS. Read-only; not saved in the drawing.
     *
     * @see https://help.autodesk.com/cloudhelp/2027/ENU/AutoCAD-Core/files/GUID-2513B817-8652-49C9-87CE-9F44166F4453.htm
     */
    this.registerVar({
      name: AcDbSystemVariables.WORLDUCS,
      type: 'number',
      isDbVar: true,
      readOnly: true,
      defaultValue: ACDB_WORLDUCS_DEFAULT
    })
  }

  /**
   * Register one system variable metadata entry.
   */
  public registerVar(desc: AcDbSysVarDescriptor) {
    const name = this.normalizeName(desc.name)
    this.registry.set(name, {
      ...desc,
      name
    })
    if (!desc.isDbVar) {
      this.cache.set(name, desc.defaultValue)
    }
  }

  /**
   * Register many system variables.
   */
  public registerMany(vars: AcDbSysVarDescriptor[]) {
    vars.forEach(v => this.registerVar(v))
  }

  /**
   * Initializes the session {@link AcDbSystemVariables.LOGINNAME} value.
   *
   * {@link setVar} rejects writes because LOGINNAME is read-only for users;
   * host applications call this once at startup (for example after auth).
   *
   * @param value - Login / user display name.
   */
  public setLoginName(value: string): void {
    const name = this.normalizeName(AcDbSystemVariables.LOGINNAME)
    this.cache.set(name, value.trim())
  }

  /**
   * Sets {@link AcDbSystemVariables.ARRAYEDITSTATE} for ARRAYEDIT Source mode.
   *
   * {@link setVar} rejects writes because the variable is read-only for users;
   * ARRAYEDIT / ARRAYCLOSE call this when entering or leaving source editing.
   *
   * @param value - `0` = inactive, any non-zero → stored as `1`.
   */
  public setArrayEditState(value: number): void {
    const name = this.normalizeName(AcDbSystemVariables.ARRAYEDITSTATE)
    this.cache.set(name, value === 0 ? 0 : 1)
  }

  /**
   * Sets {@link AcDbSystemVariables.RIBBONSTATE} when the ribbon opens or closes.
   *
   * {@link setVar} rejects writes because the variable is read-only for users;
   * host UI calls this when showing or hiding the ribbon palette.
   *
   * @param value - `0` = closed, any non-zero → stored as `1` (open).
   */
  public setRibbonState(value: number): void {
    const name = this.normalizeName(AcDbSystemVariables.RIBBONSTATE)
    this.cache.set(name, value === 0 ? 0 : 1)
  }

  /**
   * Get system variable value.
   */
  public getVar(name: string, db: AcDbDatabase): AcDbSysVarType | undefined {
    name = this.normalizeName(name)
    const descriptor = this.getDescriptor(name)
    if (!descriptor) {
      throw new Error(`System variable ${name} not found!`)
    }

    const viewportUcs = this.getViewportBackedUcsVar(name, db)
    if (viewportUcs !== undefined) {
      return viewportUcs
    }

    if (descriptor.isDbVar) {
      return db[name.toLowerCase() as keyof AcDbDatabase] as AcDbSysVarType
    } else if (this.cache.has(name)) {
      return this.cache.get(name) as AcDbSysVarType
    }

    return undefined
  }

  /**
   * Get system variable default value.
   */
  public getDefaultValue(name: string): AcDbSysVarType | undefined {
    name = this.normalizeName(name)
    const descriptor = this.getDescriptor(name)
    if (!descriptor) {
      throw new Error(`System variable ${name} not found!`)
    }

    return descriptor.defaultValue
  }

  /**
   * Applies one system variable mutation with shared transaction and event rules.
   *
   * Database-backed variables should mutate through {@link AcDbDatabase} property
   * setters or {@link setVar}. Non-database variables mutate through the cache.
   *
   * @param name - System variable name (normalized internally)
   * @param oldVal - Value before mutation; recorded for undo when a transaction is active
   * @param newVal - Value after mutation; used for change detection and event dispatch
   * @param db - Database whose transaction manager governs recording and strict mode
   * @param mutate - Callback that performs the actual value write
   */
  public applyVarMutation<T>(
    name: string,
    oldVal: T,
    newVal: T,
    db: AcDbDatabase,
    mutate: () => void
  ): void {
    const normalizedName = this.normalizeName(name)
    if (
      !this.hasValueChanged(oldVal as AcDbSysVarType, newVal as AcDbSysVarType)
    ) {
      return
    }

    if (db.transactionManager.isRecording()) {
      db.transactionManager.recordSysvar(normalizedName, oldVal)
    } else if (
      db.transactionManager.strictMode &&
      !db.transactionManager.isApplyingUndoRedo()
    ) {
      throw new Error(
        `Cannot change system variable ${normalizedName} outside an active transaction.`
      )
    }

    mutate()

    if (
      !db.transactionManager.isApplyingUndoRedo() &&
      !db.transactionManager.isRecording()
    ) {
      this.events.sysVarChanged.dispatch({
        database: db,
        name: normalizedName,
        newVal: newVal as AcDbSysVarType,
        oldVal: oldVal as AcDbSysVarType
      })
    }
  }

  /**
   * Set system variable value.
   */
  public setVar(name: string, value: AcDbSysVarType, db: AcDbDatabase) {
    name = this.normalizeName(name)
    const descriptor = this.getDescriptor(name)
    if (descriptor) {
      if (descriptor.readOnly) {
        throw new Error(`System variable ${name} is read-only!`)
      }
      const oldVal = this.getVar(name, db)
      if (descriptor.type === 'transparency') {
        const tmp = this.parseTransparency(value)
        if (tmp == null || tmp.isInvalid) {
          throw new Error('Invalid transparency value!')
        }
        value = tmp
      } else if (
        descriptor.type !== 'string' &&
        (typeof value === 'string' || value instanceof String)
      ) {
        if (descriptor.type === 'number') {
          const num = Number(value)
          if (Number.isNaN(num)) {
            throw new Error('Invalid number input!')
          }
          value = num
        } else if (descriptor.type === 'boolean') {
          value = this.parseBoolean(value as string)
        } else if (descriptor.type === 'color') {
          const tmp = this.parseColorSysVar(name, value as string, db)
          if (tmp == null) {
            throw new Error('Invalid color value!')
          }
          value = tmp
        }
      } else if (descriptor.type === 'boolean') {
        // Status-bar toggles may write 0/1 numbers; normalize to boolean.
        value = !!value
      }
      if (name === AcDbSystemVariables.GRIPCOLOR.toLowerCase()) {
        const intVal = Math.trunc(value as number)
        if (
          !Number.isFinite(intVal) ||
          intVal < ACDB_GRIPCOLOR_MIN ||
          intVal > ACDB_GRIPCOLOR_MAX
        ) {
          throw new Error(
            `Invalid GRIPCOLOR value! Valid range is ${ACDB_GRIPCOLOR_MIN} to ${ACDB_GRIPCOLOR_MAX}.`
          )
        }
        value = intVal
      }
      if (name === AcDbSystemVariables.GRIPHOT.toLowerCase()) {
        const intVal = Math.trunc(value as number)
        if (
          !Number.isFinite(intVal) ||
          intVal < ACDB_GRIPHOT_MIN ||
          intVal > ACDB_GRIPHOT_MAX
        ) {
          throw new Error(
            `Invalid GRIPHOT value! Valid range is ${ACDB_GRIPHOT_MIN} to ${ACDB_GRIPHOT_MAX}.`
          )
        }
        value = intVal
      }
      if (name === AcDbSystemVariables.GRIPOBJLIMIT.toLowerCase()) {
        const intVal = Math.trunc(value as number)
        if (!Number.isFinite(intVal) || intVal < 0 || intVal > 32767) {
          throw new Error(
            'Invalid GRIPOBJLIMIT value! Valid range is 0 to 32767.'
          )
        }
        value = intVal
      }
      if (name === AcDbSystemVariables.GRIPS.toLowerCase()) {
        const intVal = Math.trunc(value as number)
        if (!Number.isFinite(intVal) || intVal < 0 || intVal > 2) {
          throw new Error('Invalid GRIPS value! Valid range is 0 to 2.')
        }
        value = intVal
      }
      if (name === AcDbSystemVariables.GROUPDISPLAYMODE.toLowerCase()) {
        const intVal = Math.trunc(value as number)
        if (!Number.isFinite(intVal) || intVal < 0 || intVal > 2) {
          throw new Error(
            'Invalid GROUPDISPLAYMODE value! Valid range is 0 to 2.'
          )
        }
        value = intVal
      }
      if (name === AcDbSystemVariables.PICKSTYLE.toLowerCase()) {
        const intVal = Math.trunc(value as number)
        if (!Number.isFinite(intVal) || intVal < 0 || intVal > 3) {
          throw new Error('Invalid PICKSTYLE value! Valid range is 0 to 3.')
        }
        value = intVal
      }
      if (name === AcDbSystemVariables.GRIPSIZE.toLowerCase()) {
        const intVal = Math.trunc(value as number)
        if (
          !Number.isFinite(intVal) ||
          intVal < ACDB_GRIPSIZE_MIN ||
          intVal > ACDB_GRIPSIZE_MAX
        ) {
          throw new Error(
            `Invalid GRIPSIZE value! Valid range is ${ACDB_GRIPSIZE_MIN} to ${ACDB_GRIPSIZE_MAX}.`
          )
        }
        value = intVal
      }
      if (name === AcDbSystemVariables.PICKBOX.toLowerCase()) {
        value = acdbCoerceIntegerSysVar(
          'PICKBOX',
          value,
          ACDB_PICKBOX_MIN,
          ACDB_PICKBOX_MAX
        )
      }
      if (name === AcDbSystemVariables.PLOTOFFSET.toLowerCase()) {
        value = acdbCoerceIntegerSysVar(
          'PLOTOFFSET',
          value,
          ACDB_PLOTOFFSET_MIN,
          ACDB_PLOTOFFSET_MAX
        )
      }
      if (name === AcDbSystemVariables.CURSORSIZE.toLowerCase()) {
        value = acdbCoerceIntegerSysVar(
          'CURSORSIZE',
          value,
          ACDB_CURSORSIZE_MIN,
          ACDB_CURSORSIZE_MAX
        )
      }
      if (name === AcDbSystemVariables.COMPAREHATCH.toLowerCase()) {
        value = acdbCoerceIntegerSysVar(
          'COMPAREHATCH',
          value,
          ACDB_COMPAREHATCH_MIN,
          ACDB_COMPAREHATCH_MAX
        )
      }
      if (name === AcDbSystemVariables.MIRRTEXT.toLowerCase()) {
        value = acdbCoerceIntegerSysVar(
          'MIRRTEXT',
          value,
          ACDB_MIRRTEXT_MIN,
          ACDB_MIRRTEXT_MAX
        )
      }
      if (name === AcDbSystemVariables.HPDRAWORDER.toLowerCase()) {
        value = acdbCoerceIntegerSysVar(
          'HPDRAWORDER',
          value,
          ACDB_HPDRAWORDER_MIN,
          ACDB_HPDRAWORDER_MAX
        )
      }
      if (name === AcDbSystemVariables.SORTENTS.toLowerCase()) {
        value = acdbCoerceIntegerSysVar(
          'SORTENTS',
          value,
          ACDB_SORTENTS_MIN,
          ACDB_SORTENTS_MAX
        )
      }
      if (name === AcDbSystemVariables.TRIMMODE.toLowerCase()) {
        value = acdbCoerceIntegerSysVar(
          'TRIMMODE',
          value,
          ACDB_TRIMMODE_MIN,
          ACDB_TRIMMODE_MAX
        )
      }
      if (name === AcDbSystemVariables.CHAMMODE.toLowerCase()) {
        value = acdbCoerceIntegerSysVar(
          'CHAMMODE',
          value,
          ACDB_CHAMMODE_MIN,
          ACDB_CHAMMODE_MAX
        )
      }
      if (name === AcDbSystemVariables.FILLETPOLYARC.toLowerCase()) {
        value = acdbCoerceIntegerSysVar(
          'FILLETPOLYARC',
          value,
          ACDB_FILLETPOLYARC_MIN,
          ACDB_FILLETPOLYARC_MAX
        )
      }
      if (name === AcDbSystemVariables.COMMANDPREVIEW.toLowerCase()) {
        value = acdbCoerceIntegerSysVar(
          'COMMANDPREVIEW',
          value,
          ACDB_COMMANDPREVIEW_MIN,
          ACDB_COMMANDPREVIEW_MAX
        )
      }
      if (name === AcDbSystemVariables.HPISLANDDETECTIONMODE.toLowerCase()) {
        value = acdbCoerceIntegerSysVar(
          'HPISLANDDETECTIONMODE',
          value,
          ACDB_HPISLANDDETECTIONMODE_MIN,
          ACDB_HPISLANDDETECTIONMODE_MAX
        )
      }
      if (name === AcDbSystemVariables.HPORIGINMODE.toLowerCase()) {
        value = acdbCoerceIntegerSysVar(
          'HPORIGINMODE',
          value,
          ACDB_HPORIGINMODE_MIN,
          ACDB_HPORIGINMODE_MAX
        )
      }
      if (name === AcDbSystemVariables.HPQUICKPREVIEW.toLowerCase()) {
        value = acdbCoerceIntegerSysVar(
          'HPQUICKPREVIEW',
          value,
          ACDB_HPQUICKPREVIEW_MIN,
          ACDB_HPQUICKPREVIEW_MAX
        )
      }
      if (name === AcDbSystemVariables.HPQUICKPREVTIMEOUT.toLowerCase()) {
        value = acdbCoerceIntegerSysVar(
          'HPQUICKPREVTIMEOUT',
          value,
          ACDB_HPQUICKPREVTIMEOUT_MIN,
          ACDB_HPQUICKPREVTIMEOUT_MAX
        )
      }
      if (name === AcDbSystemVariables.LAYOUTTAB.toLowerCase()) {
        value = acdbCoerceIntegerSysVar(
          'LAYOUTTAB',
          value,
          ACDB_LAYOUTTAB_MIN,
          ACDB_LAYOUTTAB_MAX
        )
      }
      if (name === AcDbSystemVariables.ROLLOVERTIPS.toLowerCase()) {
        value = acdbCoerceIntegerSysVar(
          'ROLLOVERTIPS',
          value,
          ACDB_ROLLOVERTIPS_MIN,
          ACDB_ROLLOVERTIPS_MAX
        )
      }
      if (name === AcDbSystemVariables.SELECTIONEFFECT.toLowerCase()) {
        value = acdbCoerceIntegerSysVar(
          'SELECTIONEFFECT',
          value,
          ACDB_SELECTIONEFFECT_MIN,
          ACDB_SELECTIONEFFECT_MAX
        )
      }
      if (name === AcDbSystemVariables.SELECTIONEFFECTCOLOR.toLowerCase()) {
        value = acdbCoerceIntegerSysVar(
          'SELECTIONEFFECTCOLOR',
          value,
          ACDB_SELECTIONEFFECTCOLOR_MIN,
          ACDB_SELECTIONEFFECTCOLOR_MAX
        )
      }
      if (name === AcDbSystemVariables.STATUSBAR.toLowerCase()) {
        value = acdbCoerceIntegerSysVar(
          'STATUSBAR',
          value,
          ACDB_STATUSBAR_MIN,
          ACDB_STATUSBAR_MAX
        )
      }
      if (name === AcDbSystemVariables.PROJMODE.toLowerCase()) {
        value = acdbCoerceIntegerSysVar(
          'PROJMODE',
          value,
          ACDB_PROJMODE_MIN,
          ACDB_PROJMODE_MAX
        )
      }
      if (name === AcDbSystemVariables.COMPAREPROPS.toLowerCase()) {
        value = acdbCoerceIntegerSysVar(
          'COMPAREPROPS',
          value,
          ACDB_COMPAREPROPS_MIN,
          ACDB_COMPAREPROPS_MAX
        )
      }
      if (name === AcDbSystemVariables.COMPARERCMARGIN.toLowerCase()) {
        value = acdbCoerceIntegerSysVar(
          'COMPARERCMARGIN',
          value,
          ACDB_COMPARERCMARGIN_MIN,
          ACDB_COMPARERCMARGIN_MAX
        )
      }
      if (name === AcDbSystemVariables.COMPARETEXT.toLowerCase()) {
        value = acdbCoerceIntegerSysVar(
          'COMPARETEXT',
          value,
          ACDB_COMPARETEXT_MIN,
          ACDB_COMPARETEXT_MAX
        )
      }
      if (name === AcDbSystemVariables.COMPARETOLERANCE.toLowerCase()) {
        value = acdbCoerceIntegerSysVar(
          'COMPARETOLERANCE',
          value,
          ACDB_COMPARETOLERANCE_MIN,
          ACDB_COMPARETOLERANCE_MAX
        )
      }
      if (name === AcDbSystemVariables.UCSAXISANG.toLowerCase()) {
        value = acdbCoerceUcsAxisAngSysVar(value)
      }
      if (name === AcDbSystemVariables.UCSFOLLOW.toLowerCase()) {
        value = acdbCoerceIntegerSysVar(
          'UCSFOLLOW',
          value,
          ACDB_UCSFOLLOW_MIN,
          ACDB_UCSFOLLOW_MAX
        )
      }
      if (name === AcDbSystemVariables.UCSICON.toLowerCase()) {
        value = acdbCoerceIntegerSysVar(
          'UCSICON',
          value,
          ACDB_UCSICON_MIN,
          ACDB_UCSICON_MAX
        )
      }
      if (name === AcDbSystemVariables.UCSSELECTMODE.toLowerCase()) {
        value = acdbCoerceIntegerSysVar(
          'UCSSELECTMODE',
          value,
          ACDB_UCSSELECTMODE_MIN,
          ACDB_UCSSELECTMODE_MAX
        )
      }
      if (name === AcDbSystemVariables.UCSVIEW.toLowerCase()) {
        value = acdbCoerceIntegerSysVar(
          'UCSVIEW',
          value,
          ACDB_UCSVIEW_MIN,
          ACDB_UCSVIEW_MAX
        )
      }
      if (name === AcDbSystemVariables.UCSVP.toLowerCase()) {
        value = acdbCoerceIntegerSysVar(
          'UCSVP',
          value,
          ACDB_UCSVP_MIN,
          ACDB_UCSVP_MAX
        )
      }
      if (this.isViewportBackedUcsVar(name)) {
        this.applyVarMutation(name, oldVal, value, db, () => {
          this.setViewportBackedUcsVar(name, value as number, db)
        })
      } else if (descriptor.isDbVar) {
        this.applyVarMutation(name, oldVal, value, db, () => {
          ;(db as unknown as Record<string, unknown>)[name.toLowerCase()] =
            value
        })
      } else {
        this.applyVarMutation(name, oldVal, value, db, () => {
          this.cache.set(name, value)
        })
      }
    } else {
      throw new Error(`System variable ${name} not found!`)
    }
  }

  private isViewportBackedUcsVar(normalizedName: string): boolean {
    return (
      normalizedName === AcDbSystemVariables.UCSFOLLOW.toLowerCase() ||
      normalizedName === AcDbSystemVariables.UCSICON.toLowerCase() ||
      normalizedName === AcDbSystemVariables.UCSVP.toLowerCase()
    )
  }

  /**
   * Reads **UCSFOLLOW** / **UCSICON** / **UCSVP** from VPORT `*Active`
   * (ObjectARX model). Returns `undefined` for other names so the normal
   * getVar path continues.
   */
  private getViewportBackedUcsVar(
    normalizedName: string,
    db: AcDbDatabase
  ): number | undefined {
    if (!this.isViewportBackedUcsVar(normalizedName)) return undefined
    const active = db.tables.viewportTable.getActiveVport()
    if (normalizedName === AcDbSystemVariables.UCSFOLLOW.toLowerCase()) {
      return active ? (active.ucsFollowMode ? 1 : 0) : ACDB_UCSFOLLOW_DEFAULT
    }
    if (normalizedName === AcDbSystemVariables.UCSVP.toLowerCase()) {
      return active
        ? active.ucsSavedWithViewport
          ? 1
          : 0
        : ACDB_UCSVP_DEFAULT
    }
    return active ? active.getUcsIconSysVar() : ACDB_UCSICON_DEFAULT
  }

  /**
   * Writes **UCSFOLLOW** / **UCSICON** / **UCSVP** onto VPORT `*Active`.
   */
  private setViewportBackedUcsVar(
    normalizedName: string,
    value: number,
    db: AcDbDatabase
  ): void {
    const active = db.ensureActiveVport()
    if (normalizedName === AcDbSystemVariables.UCSFOLLOW.toLowerCase()) {
      active.ucsFollowMode = value !== 0
      return
    }
    if (normalizedName === AcDbSystemVariables.UCSVP.toLowerCase()) {
      active.ucsSavedWithViewport = value !== 0
      return
    }
    active.setUcsIconSysVar(value)
  }

  /**
   * Get system variable metadata descriptor (if registered).
   */
  public getDescriptor(name: string): AcDbSysVarDescriptor | undefined {
    return this.registry.get(this.normalizeName(name))
  }

  /**
   * Get all registered system variable descriptors.
   */
  public getAllDescriptors(): AcDbSysVarDescriptor[] {
    return [...this.registry.values()]
  }

  /**
   * Parse one string as one boolean value with case-insensitive by ignoring extra spaces
   * - "true" / "false"
   * - "t" / "f"
   * - "1" / "0"
   * - "yes" / "no"
   * - "y" / "n"
   * @param value - One string
   * @returns - The parsed boolean value
   */
  private parseBoolean(value: string | null | undefined) {
    if (value == null) return false

    const v = String(value).trim().toLowerCase()

    const trueValues = new Set(['true', 't', '1', 'yes', 'y'])
    const falseValues = new Set(['false', 'f', '0', 'no', 'n'])

    if (trueValues.has(v)) return true
    if (falseValues.has(v)) return false

    return false
  }

  private parseColorSysVar(name: string, value: string, db: AcDbDatabase) {
    const normalized = value.trim().toLowerCase()
    if (
      name === AcDbSystemVariables.HPCOLOR.toLowerCase() &&
      (normalized === '.' || normalized === 'use current')
    ) {
      return db.cecolor.clone()
    }

    if (
      name === AcDbSystemVariables.HPBACKGROUNDCOLOR.toLowerCase() &&
      (normalized === '' || normalized === '.' || normalized === 'none')
    ) {
      return new AcCmColor(AcCmColorMethod.None)
    }

    return AcCmColor.fromString(value)
  }

  private parseTransparency(value: AcDbSysVarType) {
    if (value instanceof AcCmTransparency) {
      return value
    }
    if (typeof value === 'number') {
      return AcCmTransparency.deserialize(value)
    }
    if (typeof value !== 'string' && !(value instanceof String)) {
      return undefined
    }
    return AcCmTransparency.fromString(String(value))
  }

  /**
   * Check if sysvar value changed.
   */
  private hasValueChanged(
    oldValue: AcDbSysVarType | undefined,
    newValue: AcDbSysVarType | undefined
  ) {
    if (oldValue instanceof AcCmColor && newValue instanceof AcCmColor) {
      return !oldValue.equals(newValue)
    }

    if (
      oldValue instanceof AcCmTransparency &&
      newValue instanceof AcCmTransparency
    ) {
      return !oldValue.equals(newValue)
    }

    return !Object.is(oldValue, newValue)
  }

  /**
   * Normalize system variable name for internal storage and lookup.
   */
  private normalizeName(name: string): string {
    return name.toLowerCase()
  }
}
