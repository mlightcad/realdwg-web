/**
 * Supported application color themes exposed through UI-related system variables.
 *
 * - `light`: Light background and panel palette.
 * - `dark`: Dark background and panel palette.
 */
export type AcDbColorTheme = 'light' | 'dark'

/**
 * Canonical names of the system variables currently recognized by the database layer.
 *
 * The value of each field intentionally matches its key so callers can use this object as:
 * - a centralized source of truth for variable names
 * - a type-safe enum-like lookup table
 * - an iterable registry source via `Object.values(...)`
 */
export const AcDbSystemVariables = {
  /** Drawing version identifier, for example `AC1014`. */
  ACADVER: 'ACADVER',
  /**
   * When `true`/`1`, annotative objects that do not support the current
   * annotation scale remain visible (`ANNOALLVISIBLE`). AutoCAD initial value
   * is on.
   */
  ANNOALLVISIBLE: 'ANNOALLVISIBLE',
  /** Base angle, in radians, used as the zero direction for angular input/output. */
  ANGBASE: 'ANGBASE',
  /** Positive angle direction flag: `0` for counterclockwise, `1` for clockwise. */
  ANGDIR: 'ANGDIR',
  /** Angular unit display mode, such as decimal degrees or degrees/minutes/seconds. */
  AUNITS: 'AUNITS',
  /** Number of decimal places (or display precision) for angular values; used together with AUNITS. */
  AUPREC: 'AUPREC',
  /**
   * Current annotation scale name (`CANNOSCALE`), for example `"1:100"`.
   * Drives which per-scale representation annotative objects use in model space.
   */
  CANNOSCALE: 'CANNOSCALE',
  /** Current color applied to newly created entities. */
  CECOLOR: 'CECOLOR',
  /** Current entity linetype scale multiplier for newly created entities. */
  CELTSCALE: 'CELTSCALE',
  /** Current linetype name used when creating new entities. */
  CELTYPE: 'CELTYPE',
  /** Current lineweight applied to newly created entities. */
  CELWEIGHT: 'CELWEIGHT',
  /** Current transparency level for newly created entities. */
  CETRANSPARENCY: 'CETRANSPARENCY',
  /**
   * First chamfer distance when {@link CHAMMODE} is `0` (`$CHAMFERA`).
   * Saved in the drawing. AutoCAD initial value is `0.0`.
   */
  CHAMFERA: 'CHAMFERA',
  /**
   * Second chamfer distance when {@link CHAMMODE} is `0` (`$CHAMFERB`).
   * Saved in the drawing. AutoCAD initial value is `0.0`.
   */
  CHAMFERB: 'CHAMFERB',
  /**
   * Chamfer length when {@link CHAMMODE} is `1` (`$CHAMFERC`).
   * Saved in the drawing. AutoCAD initial value is `0.0`.
   */
  CHAMFERC: 'CHAMFERC',
  /**
   * Chamfer angle in **degrees** when {@link CHAMMODE} is `1` (`$CHAMFERD`).
   * Saved in the drawing. AutoCAD initial value is `0.0`.
   */
  CHAMFERD: 'CHAMFERD',
  /**
   * CHAMFER input method: `0` = two distances, `1` = length + angle.
   * Not saved. AutoCAD initial value is `0`.
   *
   * @see https://help.autodesk.com/cloudhelp/2027/ENU/AutoCAD-Core/files/GUID-0FFBF218-FED2-485D-A332-19F406228123.htm
   */
  CHAMMODE: 'CHAMMODE',
  /** Current layer name used when creating new entities. */
  CLAYER: 'CLAYER',
  /** Current multileader style name used when creating new MLEADER entities. */
  CMLEADERSTYLE: 'CMLEADERSTYLE',
  /** Current multiline scale used when creating new MLINE entities. */
  CMLSCALE: 'CMLSCALE',
  /** Current multiline style name used when creating new MLINE entities. */
  CMLSTYLE: 'CMLSTYLE',
  /** UI color theme selector used by the application shell or viewer integration. */
  COLORTHEME: 'COLORTHEME',
  /**
   * Controls whether a preview of the possible outcome of certain commands is
   * displayed. `0` = off, `1` = on (AutoCAD default). Saved in the registry.
   *
   * @see https://help.autodesk.com/cloudhelp/2025/ENU/AutoCAD-Core/files/GUID-2B245436-029A-4E14-92C2-0ED4F4F1362E.htm
   */
  COMMANDPREVIEW: 'COMMANDPREVIEW',
  /**
   * Controls whether hatch objects are included in drawing comparison.
   * `0` excludes hatches (AutoCAD default); `1` includes them. Saved in the drawing.
   *
   * @see https://help.autodesk.com/view/ACD/2025/ENU/?guid=GUID-BBB5E4A0-B607-4898-9A6B-A65C51551EE5
   */
  COMPAREHATCH: 'COMPAREHATCH',
  /**
   * Bitcode controlling which non-geometric property changes count as a
   * difference between drawings. `0` ignores property-only changes (AutoCAD
   * default). Saved in the registry (not in the drawing).
   *
   * @see https://help.autodesk.com/view/ACD/2025/ENU/?guid=GUID-FC52193A-3801-42D1-B5C3-873B192B36B2
   */
  COMPAREPROPS: 'COMPAREPROPS',
  /**
   * Offset between a change-set boundary and the revision cloud in a
   * comparison drawing. Valid range is **1–25**; AutoCAD default is **5**.
   * Saved in the drawing.
   *
   * @see https://help.autodesk.com/view/ACD/2025/ENU/?guid=GUID-7A230058-048B-4EE6-949D-105AF6AC8E73
   */
  COMPARERCMARGIN: 'COMPARERCMARGIN',
  /**
   * Controls whether text objects are included in drawing comparison.
   * `0` excludes text; `1` includes text (AutoCAD default). Saved in the drawing.
   *
   * @see https://help.autodesk.com/view/ACD/2025/ENU/?guid=GUID-1BE58261-FA5F-4914-BAC6-C1DF7E3D1E9C
   */
  COMPARETEXT: 'COMPARETEXT',
  /**
   * Decimal-place tolerance used when comparing two drawings. Objects are
   * treated as identical when their geometric difference is at or below this
   * precision. Valid range is **0–14**; AutoCAD default is **6**. Saved in the drawing.
   *
   * @see https://help.autodesk.com/view/ACD/2025/ENU/?guid=GUID-3131F7C8-7199-4EC5-9892-88C2D2A86F78
   */
  COMPARETOLERANCE: 'COMPARETOLERANCE',
  /**
   * Name of the current Model or layout tab (`CTAB`).
   * Setting the value activates that tab. Saved in the drawing; AutoCAD
   * initial value is `"Model"`.
   *
   * @see https://help.autodesk.com/view/CIV3D/2017/ENU/?guid=GUID-20529853-0C88-4417-8D8C-9783E9789BBC
   */
  CTAB: 'CTAB',
  /**
   * Size of the crosshair as a percentage of screen size (`CURSORSIZE`).
   * Valid range is **1–100**; AutoCAD default is **5**. Saved in the registry.
   */
  CURSORSIZE: 'CURSORSIZE',
  /**
   * Controls the display and behavior of dynamic input at the cursor, enabling or
   * disabling on-screen pointer and dimension input
   */
  DYNMODE: 'DYNMODE',
  /** Controls display of prompts in Dynamic Input tooltips. */
  DYNPROMPT: 'DYNPROMPT',
  /**
   * Name of the current drawing file, including extension (for example `Drawing1.dwg`).
   * Does not include the directory path. Read-only; updated when a drawing is opened or saved.
   *
   * @see https://help.autodesk.com/view/ACD/2023/ENU/?caas=caas/documentation/ACD/2014/ENU/files/GUID-A89861EF-5F4F-46C6-A1DB-9D985A3858C9-htm.html
   */
  DWGNAME: 'DWGNAME',
  /** Upper-right corner of the model-space drawing extents. */
  EXTMAX: 'EXTMAX',
  /** Lower-left corner of the model-space drawing extents. */
  EXTMIN: 'EXTMIN',
  /**
   * Controls FILLET Polyline behavior for arc segments.
   * `0` = legacy (skip arc segments); `1` = fillet arc segments (default).
   * Saved in the registry.
   *
   * @see https://help.autodesk.com/cloudhelp/2026/ENU/AutoCAD-Core/files/GUID-DD802826-BEE4-4B85-9B76-E9A3FBD02E24.htm
   */
  FILLETPOLYARC: 'FILLETPOLYARC',
  /**
   * Current 2D fillet radius (`$FILLETRAD`). Saved in the drawing.
   * AutoCAD initial value is `0.0`.
   *
   * @see https://help.autodesk.com/cloudhelp/2025/ENU/AutoCAD-LT/files/GUID-BA2DD5FF-B663-48DB-95A8-6DEAFCEDDBF5.htm
   */
  FILLETRAD: 'FILLETRAD',
  /**
   * ACI color index for unselected grips on selected objects. Valid range is
   * **1–255**. Saved in the registry (not in the drawing).
   *
   * @see https://help.autodesk.com/view/ACD/2024/ENU/?guid=GUID-6D239124-BCB9-430F-91F8-7D7C4DC1A0A4
   */
  GRIPCOLOR: 'GRIPCOLOR',
  /**
   * ACI color index for selected (hot) grips. Valid range is **1–255**. Saved
   * in the registry (not in the drawing).
   *
   * @see https://help.autodesk.com/view/ACD/2024/ENU/?guid=GUID-96ABB239-7C6F-431B-BB37-672123472EC8
   */
  GRIPHOT: 'GRIPHOT',
  /**
   * Maximum number of selected objects that display grips. When the initial
   * selection set exceeds this limit, grips are suppressed to improve
   * performance. `0` disables the limit and always shows grips.
   */
  GRIPOBJLIMIT: 'GRIPOBJLIMIT',
  /**
   * Controls the display of grips on selected objects. `0` hides grips, `1`
   * displays grips, and `2` displays additional midpoint grips on polyline
   * segments. Saved in the registry (not in the drawing).
   *
   * @see https://help.autodesk.com/view/ACD/2024/ENU/?caas=caas/documentation/ACDLT/2014/ENU/files/GUID-97AD30F3-A1A3-4027-91B7-49008841A447-htm.html
   */
  GRIPS: 'GRIPS',
  /**
   * Sets the size of the grip box, in device-independent pixels. Valid range is
   * **1–255**. Saved in the registry (not in the drawing).
   *
   * @see https://help.autodesk.com/view/ACD/2024/ENU/?guid=GUID-5F355F5F-0DDE-49B4-B253-C6BA717BAF8B
   */
  GRIPSIZE: 'GRIPSIZE',
  /** Default angle, in radians, for newly created hatch patterns. */
  HPANG: 'HPANG',
  /**
   * Default associativity for newly created arrays (`ARRAYASSOCIATIVITY`).
   * `0` = non-associative, `1` = associative. Not saved in the drawing.
   */
  ARRAYASSOCIATIVITY: 'ARRAYASSOCIATIVITY',
  /**
   * Read-only flag: drawing is in ARRAYEDIT Source editing state
   * (`ARRAYEDITSTATE`). `0` = inactive, `1` = active. Session-scoped.
   * Hosts update it via {@link AcDbSysVarManager.setArrayEditState}.
   */
  ARRAYEDITSTATE: 'ARRAYEDITSTATE',
  /**
   * Default array type for ARRAY (`ARRAYTYPE`). Session/registry-scoped.
   * `0` = Rectangular, `1` = Path, `2` = Polar.
   *
   * @see https://help.autodesk.com/cloudhelp/2027/ENU/AutoCAD-Core/files/GUID-ED05306A-0D24-4FE7-9B50-1207BCA2B4B8.htm
   */
  ARRAYTYPE: 'ARRAYTYPE',
  /** Controls whether newly created hatches are associative. */
  HPASSOC: 'HPASSOC',
  /** Default background color for newly created hatch patterns. */
  HPBACKGROUNDCOLOR: 'HPBACKGROUNDCOLOR',
  /** Default color for newly created hatches. */
  HPCOLOR: 'HPCOLOR',
  /** Controls whether user-defined hatch patterns are doubled. */
  HPDOUBLE: 'HPDOUBLE',
  /** Controls how islands within newly created hatch boundaries are treated. */
  HPISLANDDETECTION: 'HPISLANDDETECTION',
  /**
   * Controls whether islands within new hatches are detected.
   * `0` = Off (no island detection), `1` = On (use HPISLANDDETECTION).
   *
   * @see https://help.autodesk.com/cloudhelp/2027/ENU/AutoCAD-Core/files/GUID-1595FDAF-AE59-475B-A8DA-D7D754C16501.htm
   */
  HPISLANDDETECTIONMODE: 'HPISLANDDETECTIONMODE',
  /**
   * Default hatch pattern origin point used when HPORIGINMODE is `0`.
   *
   * @see https://help.autodesk.com/cloudhelp/2027/ENU/AutoCAD-Core/files/GUID-B8E46C19-6530-4602-8830-DFA172B7F787.htm
   */
  HPORIGIN: 'HPORIGIN',
  /**
   * Controls how the default hatch origin point is determined.
   * `0` = HPORIGIN, `1`–`5` = boundary extents corners / center.
   *
   * @see https://help.autodesk.com/cloudhelp/2027/ENU/AutoCAD-Core/files/GUID-471B755D-69F9-467B-BE6F-103106C1B03A.htm
   */
  HPORIGINMODE: 'HPORIGINMODE',
  /** Default layer for newly created hatches and fills. */
  HPLAYER: 'HPLAYER',
  /**
   * Controls the draw order of newly created hatches and fills (`HPDRAWORDER`):
   * `0` = none, `1` = send to back, `2` = bring to front,
   * `3` = send behind boundary (AutoCAD default), `4` = bring in front of boundary.
   * Not saved in the drawing.
   */
  HPDRAWORDER: 'HPDRAWORDER',
  /** Default pattern name for newly created hatches in this session. */
  HPNAME: 'HPNAME',
  /** Default scale factor for newly created hatch patterns. */
  HPSCALE: 'HPSCALE',
  /** Controls whether one or separate hatch objects are created for multiple boundaries. */
  HPSEPARATE: 'HPSEPARATE',
  /**
   * Controls whether a hatch preview is displayed when specifying a hatch area
   * (hover during pick-points). `0` = off, `1` = quick preview.
   *
   * @see https://help.autodesk.com/cloudhelp/2027/ENU/AutoCAD-Core/files/GUID-55E323D8-5BC3-407E-A57C-B18273325604.htm
   */
  HPQUICKPREVIEW: 'HPQUICKPREVIEW',
  /**
   * Maximum time in seconds to generate a hatch hover preview before it is
   * cancelled. Valid range 1–300; default 2.
   *
   * @see https://help.autodesk.com/cloudhelp/2027/ENU/AutoCAD-Core/files/GUID-4AB77E71-3EA7-41E7-AE43-EFE547149D4C.htm
   */
  HPQUICKPREVTIMEOUT: 'HPQUICKPREVTIMEOUT',
  /** Default transparency for newly created hatches and fills. */
  HPTRANSPARENCY: 'HPTRANSPARENCY',
  /** Insertion units used for automatic scaling of inserted content. */
  INSUNITS: 'INSUNITS',
  /**
   * Toggles visibility of the Model and layout tabs.
   * `0` = hidden, `1` = displayed (AutoCAD default). Saved in the registry.
   *
   * @see https://help.autodesk.com/cloudhelp/2027/ENU/AutoCAD-Core/files/GUID-C340CB7C-F65B-4603-B8F6-9B1C6B5B5E2A.htm
   */
  LAYOUTTAB: 'LAYOUTTAB',
  /**
   * Displays the user's login name (read-only). Session-scoped; not stored in
   * the drawing. Host applications may initialize it via
   * {@link AcDbSysVarManager.setLoginName}.
   *
   * @see https://help.autodesk.com/view/ACD/2026/ENU/?caas=caas/documentation/CIV3D/2014/ENU/filesACD/GUID-81446F4E-F6DC-442A-9889-EE777D3D49B9-htm.html
   */
  LOGINNAME: 'LOGINNAME',
  /** Global linetype scale multiplier for the drawing database. */
  LTSCALE: 'LTSCALE',
  /** Linear unit display format for coordinates and distances (scientific, decimal, engineering, etc.). */
  LUNITS: 'LUNITS',
  /** Decimal places (or display precision) for linear values; used together with LUNITS. */
  LUPREC: 'LUPREC',
  /** Flag indicating whether lineweights are displayed in the editor/viewer. */
  LWDISPLAY: 'LWDISPLAY',
  /**
   * Legacy drawing measurement system: `0` = English (imperial), `1` = metric.
   * Used with unitless **INSUNITS** to choose default unit labeling.
   */
  MEASUREMENT: 'MEASUREMENT',
  /** Color used for measurement tool overlays (distance, area, arc). */
  MEASUREMENTCOLOR: 'MEASUREMENTCOLOR',
  /**
   * Controls whether TEXT / MTEXT / ATTRIB mirror truly or stay readable under
   * the MIRROR command. `0` keeps text readable (AutoCAD default); `1` mirrors
   * text. Saved in the drawing (`$MIRRTEXT`).
   *
   * @see https://help.autodesk.com/view/ACD/2024/ENU/?guid=GUID-75AADC72-8BFA-4F42-BFD1-1852F3EE61DC
   */
  MIRRTEXT: 'MIRRTEXT',
  /** Background color of the model-space drawing area. */
  MODELBKCOLOR: 'MODELBKCOLOR',
  /**
   * Angle between the WCS Y axis and grid north (`$NORTHDIRECTION`), in
   * radians. Saved in the drawing. AutoCAD initial value is `0.0`. Display
   * formatting follows **AUNITS** / **AUPREC**.
   *
   * @see https://help.autodesk.com/view/CIV3D/2017/ENU/?guid=GUID-ABD3783D-4D11-40B0-9499-4FC7F42E155D
   */
  NORTHDIRECTION: 'NORTHDIRECTION',
  /** Running object snap mode bitmask (OSNAP settings). */
  OSMODE: 'OSMODE',
  /**
   * Orthogonal mode flag: `0` = off, `1` = on. When on, cursor movement is
   * constrained to horizontal or vertical relative to the current UCS.
   */
  ORTHOMODE: 'ORTHOMODE',
  /**
   * When `true`, records open-file stage timings (PARSE / ENTITY /
   * scene convert / block-cache) and prints a summary to the console when
   * opening finishes. Session-only (not stored in the drawing). Default `false`.
   */
  OPENPROF: 'OPENPROF',
  /** Background color of the paper-space (layout) drawing area. */
  PAPERBKCOLOR: 'PAPERBKCOLOR',
  /** Point display style bitmask that controls how POINT entities are drawn. */
  PDMODE: 'PDMODE',
  /** Point display size, expressed as an absolute value or viewport percentage. */
  PDSIZE: 'PDSIZE',
  /**
   * Object selection target height, in device-independent pixels (`PICKBOX`).
   * Valid range is **0–50**; AutoCAD default is **3**. Saved in the registry.
   */
  PICKBOX: 'PICKBOX',
  /**
   * Controls group selection and associative hatch selection.
   * `0` = neither; `1` = group selection; `2` = associative hatch selection;
   * `3` = both. Saved in the registry (not in the drawing). AutoCAD initial
   * value is **1**.
   *
   * @see https://help.autodesk.com/view/ACD/2027/ENU/?guid=GUID-0F1D2321-E474-48AA-9179-98F17CCCA239
   */
  PICKSTYLE: 'PICKSTYLE',
  /**
   * Controls how grips are displayed when group selection is on and a group
   * member is selected. `0` = grips on all members; `1` = single center grip;
   * `2` = bounding box plus center grip. Saved in the registry. AutoCAD
   * initial value is **2**.
   *
   * @see https://help.autodesk.com/view/ACD/2027/ENU/?guid=GUID-1EDF8F98-A769-415C-9FF3-B8C304369094
   */
  GROUPDISPLAYMODE: 'GROUPDISPLAYMODE',
  /**
   * Reference for the plot offset values a page setup shows and accepts:
   * `0` = printable area (AutoCAD default); `1` = edge of the paper. Saved in
   * the registry (not in the drawing).
   *
   * It does not move existing layouts: {@link AcDbPlotSettings.plotOrigin} is
   * always stored relative to the printable area.
   *
   * @see https://help.autodesk.com/view/ACD/2027/ENU/?guid=GUID-6890E492-8774-4DFA-B808-9E179431E84B
   */
  PLOTOFFSET: 'PLOTOFFSET',
  /**
   * Additional polar tracking angles, stored as a semicolon-separated list (up to 10).
   * Only effective when POLARMODE bit 4 is set.
   */
  POLARADDANG: 'POLARADDANG',
  /**
   * Polar and object snap tracking settings stored as a bitcode (sum of bit values).
   */
  POLARMODE: 'POLARMODE',
  /** Polar angle increment, in degrees, for polar tracking alignment paths. */
  POLARANG: 'POLARANG',
  /**
   * Projection mode for TRIM / EXTEND: `0` = true 3D, `1` = UCS XY (default),
   * `2` = current view. Saved in the registry.
   *
   * @see https://help.autodesk.com/cloudhelp/2027/ENU/AutoCAD-Core/files/GUID-8735A062-2688-44A7-809A-9883761533F9.htm
   */
  PROJMODE: 'PROJMODE',
  /**
   * Indicates whether the ribbon palette is open or closed (`RIBBONSTATE`).
   * Read-only; not saved. AutoCAD initial value is `1` (open).
   * Hosts update it via {@link AcDbSysVarManager.setRibbonState}.
   *
   * @see https://help.autodesk.com/view/ACD/2024/ENU/?guid=GUID-61E4267F-6957-4A0D-A2B6-69FB0674331C
   */
  RIBBONSTATE: 'RIBBONSTATE',
  /**
   * Controls the display of rollover tooltips when the cursor hovers over an
   * object (`ROLLOVERTIPS`). `0` = off, `1` = on (AutoCAD default). Saved in
   * the registry.
   *
   * @see https://help.autodesk.com/view/CIV3D/2017/ENU/?guid=GUID-22E75D39-E601-41BD-935C-B359345DC47E
   */
  ROLLOVERTIPS: 'ROLLOVERTIPS',
  /**
   * Visual effect used when objects are selected (`SELECTIONEFFECT`).
   * `0` = dashed lines; `1` = glowing highlight when hardware acceleration
   * is on (AutoCAD default). Saved in the registry.
   *
   * @see https://help.autodesk.com/view/CIV3D/2017/ENU/?guid=GUID-E3D7841C-87EB-4F5C-86C7-213FF9469BA8
   */
  SELECTIONEFFECT: 'SELECTIONEFFECT',
  /**
   * Color of the glowing selection highlight when {@link SELECTIONEFFECT}
   * is `1` (`SELECTIONEFFECTCOLOR`). `0` = AutoCAD built-in glow
   * (approximately ACI 164); `1`–`255` = ACI colors. Saved in the registry.
   * AutoCAD initial value is `0`.
   *
   * @see https://help.autodesk.com/view/CIV3D/2017/ENU/?guid=GUID-CBB90ED0-9C2C-401A-B849-0EAD4E15DC7E
   */
  SELECTIONEFFECTCOLOR: 'SELECTIONEFFECTCOLOR',
  /** Controls whether Default, Edit, and Command mode shortcut menus are available in the drawing area. */
  SHORTCUTMENU: 'SHORTCUTMENU',
  /**
   * Controls object sorting methods (`$SORTENTS` bitcode sum `0`–`127`, default `127`).
   * Saved in the drawing header.
   */
  SORTENTS: 'SORTENTS',
  /**
   * Controls the display of the status bar.
   * `0` = hidden, `1` = displayed (AutoCAD default). Saved in the registry.
   *
   * @see https://help.autodesk.com/view/ACD/2024/ENU/?guid=GUID-96BA1B54-760A-4B99-8D48-A87EC98BA2EF
   */
  STATUSBAR: 'STATUSBAR',
  /** Current text style name used when creating new text entities. */
  TEXTSTYLE: 'TEXTSTYLE',
  /**
   * Controls whether the Model tab or a paper-space layout is active.
   * Integer: `1` = model space (AutoCAD default); `0` = paper space.
   * Saved in the drawing header (`$TILEMODE`).
   *
   * @see https://help.autodesk.com/view/ACD/2027/ENU/?guid=GUID-02F55DD8-1EB1-493C-929D-A7CFDE55C348
   */
  TILEMODE: 'TILEMODE',
  /**
   * Controls whether selected edges for chamfers and fillets are trimmed.
   * `0` = leave intact; `1` = trim to chamfer/fillet ends (default).
   * Saved in the registry.
   *
   * @see https://help.autodesk.com/view/ACD/2024/ENU/?guid=GUID-3D639DCE-5A01-4C07-899D-0595F8DDEBF7
   */
  TRIMMODE: 'TRIMMODE',
  /**
   * Default angle in degrees when rotating the UCS about an axis via UCS X/Y/Z.
   * Valid values: `5`, `10`, `15`, `18`, `22.5`, `30`, `45`, `90`, `180`.
   * Saved in the registry. AutoCAD initial value is `90`.
   *
   * @see https://help.autodesk.com/cloudhelp/2027/ENU/AutoCAD-Core/files/GUID-C370B5F1-9A62-4394-9973-939BD2071904.htm
   */
  UCSAXISANG: 'UCSAXISANG',
  /**
   * Name of the UCS that defines origin/orientation for orthographic UCS
   * settings (`$UCSBASE`). Empty string means World. Saved in the drawing.
   *
   * @see https://help.autodesk.com/cloudhelp/2027/ENU/AutoCAD-Core/files/GUID-1ACE78C5-459C-4BC1-85DA-18FC9C5FD572.htm
   */
  UCSBASE: 'UCSBASE',
  /**
   * When `1`, switching UCS generates a plan view of the new UCS in the
   * current viewport (`$UCSFOLLOW`). Saved per viewport in the drawing.
   * AutoCAD initial value is `0`.
   *
   * @see https://help.autodesk.com/cloudhelp/2027/ENU/AutoCAD-Core/files/GUID-C07B8F08-8854-4A84-94A6-98C5B9A2522A.htm
   */
  UCSFOLLOW: 'UCSFOLLOW',
  /**
   * UCS icon visibility/placement for the current viewport (`$UCSICON`):
   * `0` = off, `1` = on at lower-left, `2` = origin placement when on,
   * `3` = on at origin when possible (AutoCAD default). Saved in the drawing.
   *
   * @see https://help.autodesk.com/cloudhelp/2027/ENU/AutoCAD-Core/files/GUID-BCC7DA63-7F74-4F61-8605-E36A010FD33A.htm
   */
  UCSICON: 'UCSICON',
  /**
   * Name of the current UCS for the current viewport (`$UCSNAME`).
   * Empty string when the UCS is unnamed. Read-only. Saved in the drawing.
   *
   * @see https://help.autodesk.com/cloudhelp/2027/ENU/AutoCAD-Core/files/GUID-7F43D2F1-8AE0-4089-80B1-26EA037B0709.htm
   */
  UCSNAME: 'UCSNAME',
  /**
   * Origin of the current UCS for the current viewport, in WCS (`$UCSORG`).
   * Read-only. Saved in the drawing. AutoCAD initial value is `0,0,0`.
   *
   * @see https://help.autodesk.com/cloudhelp/2027/ENU/AutoCAD-Core/files/GUID-E74F3E89-C887-44EE-9369-F0ED67607169.htm
   */
  UCSORG: 'UCSORG',
  /**
   * Whether the UCS icon can be selected and grip-edited.
   * `0` = not selectable; `1` = selectable (AutoCAD default).
   * Saved in the registry.
   *
   * @see https://help.autodesk.com/cloudhelp/2027/ENU/AutoCAD-Core/files/GUID-5AEDA561-BE5F-42E0-9A49-0894CCFBE020.htm
   */
  UCSSELECTMODE: 'UCSSELECTMODE',
  /**
   * Whether the current UCS is saved with a named view.
   * `0` = no; `1` = yes (AutoCAD default). Saved in the registry.
   *
   * @see https://help.autodesk.com/cloudhelp/2027/ENU/AutoCAD-Core/files/GUID-37336AF7-160A-4A87-9688-46DE8929975C.htm
   */
  UCSVIEW: 'UCSVIEW',
  /**
   * Whether the UCS in other viewports is independent of the current
   * viewport's UCS. Viewport-specific; saved in the drawing (VPORT group 65 /
   * ObjectARX `UcsSavedWithViewport`). AutoCAD initial value is `1`.
   * - `0` = unlocked; UCS follows the current viewport
   * - `1` = locked; UCS stored with the viewport
   *
   * @see https://help.autodesk.com/cloudhelp/2027/ENU/AutoCAD-Core/files/GUID-F71044DB-48DE-4D02-89E4-B1C2BC4C64A0.htm
   */
  UCSVP: 'UCSVP',
  /**
   * X axis direction of the current UCS for the current viewport (`$UCSXDIR`).
   * Read-only. Saved in the drawing. AutoCAD initial value is `1,0,0`.
   *
   * @see https://help.autodesk.com/cloudhelp/2027/ENU/AutoCAD-Core/files/GUID-F2A48D4C-47E8-4147-8580-C604351A8D27.htm
   */
  UCSXDIR: 'UCSXDIR',
  /**
   * Y axis direction of the current UCS for the current viewport (`$UCSYDIR`).
   * Read-only. Saved in the drawing. AutoCAD initial value is `0,1,0`.
   *
   * @see https://help.autodesk.com/cloudhelp/2027/ENU/AutoCAD-Core/files/GUID-F2E99479-FC68-4460-BE1F-68383AC1BE98.htm
   */
  UCSYDIR: 'UCSYDIR',
  /** Current dimension style name used when creating new dimension entities. */
  DIMSTYLE: 'DIMSTYLE',
  /**
   * Controls feet-inch and fractional display delimiters together with **LUNITS**
   * (`0` = report format, `1` = input format).
   */
  UNITMODE: 'UNITMODE',
  /**
   * Whether the current UCS coincides with the WCS.
   * `0` = differs; `1` = matches (AutoCAD default). Read-only; not saved.
   *
   * @see https://help.autodesk.com/cloudhelp/2027/ENU/AutoCAD-Core/files/GUID-2513B817-8652-49C9-87CE-9F44166F4453.htm
   */
  WORLDUCS: 'WORLDUCS'
} as const

/**
 * Union of all supported system variable names.
 *
 * Example: `'CLAYER' | 'LTSCALE' | ...`
 */
export type AcDbSystemVariableName =
  (typeof AcDbSystemVariables)[keyof typeof AcDbSystemVariables]

/**
 * Frozen list of all registered system variable names.
 *
 * This is primarily useful for validation, iteration, and building UI selectors.
 */
export const AC_DB_SYSTEM_VARIABLE_NAMES = Object.freeze(
  Object.values(AcDbSystemVariables)
)
