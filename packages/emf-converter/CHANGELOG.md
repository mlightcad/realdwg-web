# @mlightcad/emf-converter

## 1.16.20

### Patch Changes

- feat: imports ACIS SURFACE entities with shared modeler geometry and U/V isolines, and exports moved or rigidly transformed SAT/SAB solids and regions to DXF. Cloning bakes pending SAT transforms into the payload, unindexed ASM SAT curves keep Z=0, and SAT v700 wireframe extraction skips entity ID records so solids round-trip and render more reliably

## 1.16.19

### Patch Changes

- feat: switches OLE metafile rasterization to the upstream emf-converter/lite path so embedded EMF/OLE content renders through the shared lite converter instead of a local approach, with worker and Vite wiring updated for the new dependency

## 1.16.18

### Patch Changes

- feat: adds AcDbSpatialFilter for AutoCAD XCLIP on block references, with DXF round-trip, INSERT clip userdata helpers, and LibreDWG conversion so clipped inserts can honor spatial filter boundaries at draw time

## 1.16.17

### Patch Changes

- feat: exports SAB-only 3DSOLID and REGION modeler geometry to DXF R2013+, tessellates trimmed ACIS spline edges on planar faces, and keeps Ignore-style hatch contours open by storing DXF group 92 so External/Textbox/Outermost loops remain boundaries. Hatch spline tessellation seeds at unique knots with a shared point budget so logo letter corners stay square without per-span vertex blow-up

## 1.16.16

### Patch Changes

- feat: adds AutoCAD-compatible ROLLOVERTIPS so hover tips follow the documented system variable, and fixes associative hatch tessellation by dropping incomplete edge scraps instead of inventing fill geometry that produced incorrect hatch islands

## 1.16.15

### Patch Changes

- feat: maps LAYOUT plot settings from LibreDWG 0.9.10 so imported DWG layouts keep page setup, scale, shade-plot, and DXF group-70 flags, matching AutoCAD plot configuration on re-export

## 1.16.14

### Patch Changes

- feat: renders ACIS solids and regions and shows 3D faces in shaded views, preserves 3D LINE elevation, bumps LibreDWG to 0.9.9 for ACIS SAB type support, and returns undefined for missing ids in openObject shortcuts

## 1.16.13

### Patch Changes

- fix: aligns the PICKBOX system variable with AutoCAD by using the default value of 3 and clamping to the documented 0–50 range through shared constants, matching how CURSORSIZE and GRIPSIZE are handled

## 1.16.12

### Patch Changes

- feat: adds AutoCAD-compatible CURSORSIZE and aligns PICKBOX defaults and range with AutoCAD, extends MLeader underline landings with SELECTIONEFFECT system variables, and preserves DWG code page from LibreDWG 0.9.8 so imported drawings keep the correct character encoding

## 1.16.11

### Patch Changes

- 0d295b5: perf: speeds up NURBS spline tessellation by evaluating only the non-zero basis functions in each knot span and integrating curve length with Gauss-Legendre quadrature per span instead of dense chord sampling, with safer fallbacks for degenerate inputs. Also adds the AutoCAD-compatible NORTHDIRECTION system variable with DXF and LibreDWG header support

## 1.16.10

### Patch Changes

- feat: draws polyface meshes as filled surfaces with correct signed 1-based face indices and DXF round-trip layout, adds AutoCAD-compatible RIBBONSTATE and STATUSBAR system variables, and upgrades the LibreDWG converter to v0.9.7 for improved DWG import compatibility

## 1.16.9

### Patch Changes

- feat: adds AcDbSubDMesh DXF import and AcDbVisualStyle so SubDMesh drawing follows visual-style settings, and fixes MLeader block balloon rendering plus hatch background-color XData round-trip so balloons draw correctly and background fill survives DXF export/import

## 1.16.8

### Patch Changes

- feat: adds AcDbSubDMesh with DWG MESH entity import through LibreDWG, and fixes paper-space viewport detection so default viewports without a reliable CVPORT still draw by matching structural fingerprints instead of the number>1 border gate

## 1.16.7

### Patch Changes

- fix: keeps paper-space inserts drawable by registering symbol BTRs before paper-space entities and skipping empty streaming-cache misses, and tolerates near-+Z normals plus start≈end full-circle/ellipse arcs so DWG imports no longer blank title blocks or throw Illegal Parameters. Hatch areas and pattern lines transform from OCS to WCS at draw time so negative-Z normals no longer mirror fills relative to their outlines

## 1.16.6

### Patch Changes

- feat: adds AutoCAD UCS system variables (UCSAXISANG, UCSBASE, UCSFOLLOW, UCSICON, UCSNAME, UCSORG, UCSSELECTMODE, UCSVIEW, UCSXDIR, UCSYDIR, WORLDUCS) with VPORT-backed UCSFOLLOW/UCSICON and LibreDWG header mapping, plus LAYOUTTAB and UCSVP. Hatch island style (DXF 75) now renders correctly for Normal, Outer, and Ignore so inner islands match AutoCAD fill behavior

## 1.16.5

### Patch Changes

- feat: supports associative hatch boundaries via soft-pointers that persist DXF 97/330 sources, rebuild loops when linked entities move, and disassociate when sources are erased. Adds hatch origin and quick-preview system variables (HPORIGIN, HPORIGINMODE, HPISLANDDETECTIONMODE, HPQUICKPREVIEW, HPQUICKPREVTIMEOUT), exposes AcDbHatch.originPoint, and applies origin after pattern-angle rotation for render, explode, and DXF. Splits GitHub Pages deploy into its own CI job to avoid artifact race failures

## 1.16.4

### Patch Changes

- feat: adds ObjectARX-style associative arrays (rectangular, polar, path) with DXF round-trip and LibreDWG DWG import via libredwg-web 0.9.4, plus AutoCAD-style STRETCH points so selected vertices move without full grip sets. Polyline bulge encode/decode helpers centralize fillet math, and clockwise fillet arcs now use deltaAngle so peak corners no longer form lightbulb loops

## 1.16.3

### Patch Changes

- feat: adds AutoCAD-style FILLET and CHAMFER helpers with sysvars, preview, and polyarc support, plus ObjectARX-style AcDbCurve parameter, split and extend APIs for lines, arcs, circles, ellipses, polylines, rays, xlines and splines. Fixes AcGeEllipseArc3d bounding boxes for rotated full ellipses and makes line–circle/ellipse intersections detect tangency reliably at large coordinates

## 1.16.2

### Patch Changes

- feat: adds AutoCAD-style AcDbEntity.joinEntity and joinEntities for joining entities, honors MIRRTEXT so mirrored TEXT and MTEXT stay readable when mirroring is enabled, and keeps OLE frames on the correct side after mirror transforms

## 1.16.1

### Patch Changes

- 39718f8: feat: adds ObjectARX-style AcDbEntity.explode() and subExplode() so polylines, block references, dimensions, leaders, tables, mtext, multilines, meshes and pattern hatches can explode into primitives, with polyline bulge/width accessors and shared explode helpers. Fixes ByLayer and ByBlock property resolution when exploding annotations, and switches internal deps to workspace:^ to avoid peer major bumps on minor releases

## 1.16.0

### Minor Changes

- feat: makes entity properties fully editable for property palettes via setters and shared helpers, and adds AcDbMInsertBlock so MINSERT arrays match ObjectARX with DXF/DWG import and export. Array fields leave AcDbBlockReference; spacing is in drawing units without scale multiplication. Hardens MINSERT import for 1×1 spacing cases, keeps polyline bulge and widths on the copy-safe point-array path, maps DWG lineweight indexes to real values, and upgrades libredwg-web through 0.9.3

## 1.15.30

### Patch Changes

- fix: keeps annotative dimensions in place when DWG files carry per-scale context data. Per-scale dimension blocks are now inserted at the dimension's own block position instead of its text location, so dimensions no longer drift away from their geometry in views and exported PDFs, and newly added annotation scales seed the correct text position

## 1.15.29

### Patch Changes

- fix: aligns dimension, multileader and transform editing with AutoCAD, so grip edits rebuild anonymous dimension blocks with the right layout and SCALE keeps linear, diameter and radius dimensions intact. transformBy now scales hatch pattern lines, thickness, polyline widths and annotation sizes across every entity type, DSTYLE overrides that reference a block by handle import from DWG, and bulged polyline area is computed exactly instead of by tessellation, so circle and DONUT centerlines report their true area.

## 1.15.28

### Patch Changes

- fix: improves legacy DWG fidelity so R14 drawings display and link their layouts even without BLOCK_RECORD layout pointers, R13/R14 viewport cameras are read from ACAD/MVIEW xdata, and VIEWPORT view direction comes from the entity body. Layout and block record soft-pointers now stay in sync when handles are reminted, and filling ACADVER keeps all-no-plot R2000+ layers marked as no-plot

## 1.15.27

### Patch Changes

- feat: adds AutoCAD-style deep cloning with wblock and insert so entities and their referenced styles can be copied within or across databases, scopes block render templates by renderer variant and owning database so preview lineweights no longer stick after commit, and stops hatch loops that only touch from being nested incorrectly

## 1.15.26

### Patch Changes

- fix: creates missing layers when entities reference undeclared LAYER table entries so R12-style drawings no longer drop those entities in viewers, and keeps transactions, undo and redo linear for very large edits so undoing a PDF import with hundreds of thousands of entities finishes in seconds instead of timing out or overflowing the call stack

## 1.15.25

### Patch Changes

- fix: corrects pattern hatch spacing so HATCH entities read from DXF no longer keep a second, mis-offset family of strokes beside their definition lines, and stores lines expanded from a predefined pattern with world-space offsets that DXF output rotates by the pattern angle. It also bumps `@mlightcad/libredwg-web` to 0.8.8, whose orphan handling skips entities owned by erased blocks, so stale dimension geometry no longer leaks into drawings read from DWG

## 1.15.24

### Patch Changes

- feat: aligns AcDbGroup with ObjectARX naming and member APIs (description vs DXF 300, selectable accessors), registers PICKSTYLE and GROUPDISPLAYMODE sysvars, and fixes LibreDWG GROUP dictionary naming on import so groups round-trip correctly

## 1.15.23

### Patch Changes

- fix: resolves ByLayer MULTILEADER colours against the layer swatch, exports AC1015 VPORT data in a form LibreDWG can read, and applies OCS extrusion when converting LWPOLYLINE, TEXT, and ATTRIB so those entities land in the correct plane

## 1.15.22

### Patch Changes

- fix: draws MTEXT background masks and treats flags 3 as the canvas background so paper-space masks no longer hide text; wipeouts paint as solid fills instead of inheriting hatch patterns that broke masking and PDF export; closes DXF read/write gaps against ezdxf and ODA behaviour; and completes entity runtime properties for the inspector

## 1.15.21

### Patch Changes

- fix: keeps style-authored colours on leaders, multileaders and mlines from following the layer colour. LEADER, MULTILEADER and MLINE now record whether the colour they substitute for DIMCLRD or the style is really ByLayer, so a ByLayer leader whose DIMCLRD is red is no longer repainted with the layer's ACI 7 once the viewer re-syncs layer materials

## 1.15.20

### Patch Changes

- feat: records whether a sub-entity's colour was authored ByLayer on graphic traits, so INSERT layer-0 inheritance can resolve ByLayer colours against the INSERT layer while leaving explicit ACI colours untouched. The resolved `color` value is unchanged, so renderers draw exactly as before.

## 1.15.19

### Patch Changes

- fix: honors per-entity DSTYLE overrides on dimensions, leaders, and tolerance frames so Properties palette edits survive import. Leaders expose their DXF fields, draw arrowheads and hook lines from their own flags, and paint the line and generated arrow from DIMCLRD instead of the layer color. DIMLDRBLK handles resolve to block names, and a DIMDSEP override no longer splices its ASCII code into the measurement text

## 1.15.18

### Patch Changes

- fix: keeps entities on inactive paper-space layouts when opening DXF. ezdxf and AutoCAD store geometry for layouts other than the active \*Paper_Space block in the BLOCKS section, and the importer skipped every paper-space block, so those entities never appeared. Non-current layouts now keep their geometry and the drawing opens with the full paper-space content

## 1.15.17

### Patch Changes

- fix: restores multi-step redo so consecutive redo operations replay every undone record. `AcDbUndoStack.pushUndo()` reinstates a record without clearing the redo stack, and the transaction manager `redo()` uses it, so `canRedo()` stays true until the redo history is exhausted while new edits still invalidate it

## 1.15.16

### Patch Changes

- feat: adds DIMSTYLE text fill and view direction fields to dimension styles, so the Dimension Style Manager can render the AutoCAD Text tab "Fill color" and "View direction" options. DIMTFILL, DIMTFILLCLR and DIMTXTDIRECTION are persisted through the LibreDWG converter and exported to DXF with the proper group codes

## 1.15.15

### Patch Changes

- feat: expands annotative scale object context data and CANNOSCALE presentation, and generates dimension blocks from DIMSTYLE settings. Also recognizes ODA/BricsCAD $DWGCODEPAGE aliases and aligns TEXT grip and INS osnap with the placement anchor

## 1.15.14

### Patch Changes

- fix: published lib/ packages now load as native ESM in Node via NodeNext-relative .js import specifiers, and LibreDwg converter emits matching Node-native ESM under lib/. AC1015 DXF export is fixed so R2000 drawings open correctly in AutoCAD 2000 and 2007

## 1.15.13

### Patch Changes

- feat: adds a Node main-thread LibreDWG converter entry that parses without a Web Worker, and fills missing DWG preview images from classic previewAddress bytes. Linetype SVG previews now render embedded text shapes so complex linetypes display correctly in the UI

## 1.15.12

### Patch Changes

- feat: registers TILEMODE as an AutoCAD-compatible integer system variable and reads it from the DWG header so drawings saved in paper space open with the correct tilemode instead of always reporting model space. Also upgrades libredwg-web to v0.8.1 and adds LICENSE files across packages

## 1.15.11

### Patch Changes

- fix: guards browser-only globals so public package entry points load in both browsers and Node. File loading, converter workers, OLE metafile rasterization, and EMF decoding no longer assume document, window, or Worker exist when a module is first imported. A dual-runtime test bundles each public package in both environments so import-time DOM or worker access fails in CI before it ships.

## 1.15.10

### Patch Changes

- feat: adds annotation scale support for annotative MTEXT by reading SCALE, DICTIONARYVAR, and context data from DXF and LibreDWG, honoring CANNOSCALE when drawing so extents, grips, and osnap stay aligned with the active scale. Also reuses the objectId already-stored guard when filling materialized DICTIONARY entries so mojibake ACAD_LAYOUT names do not create a second layout slot

## 1.15.9

### Patch Changes

- fix: resolve nested INSERT osnap targeting and keep open wide polylines visible. Fixes osnap on nested INSERT entities by correctly resolving the #n occurrence index via gsMark. Also ensures open wide polylines remain visible by drawing a centerline stroke regardless of fill-area success.

## 1.15.8

### Patch Changes

- fix: keeps hatch boundary paths intact when edge endpoints drift, gives each wide-polyline subpath its own area so multi-area wide polylines stay off direct batching, and resolves large-block osnap plus loglevel side effects and read() input handling

## 1.15.7

### Patch Changes

- fix: keeps MLeader textWidth 0 as auto wrap and lands doglegs on contentBasePosition when dogleg length is undersized, and builds splines from fit-point arrays when the declared count is omitted. Also upgrades the LibreDWG web dependency to v0.8.0

## 1.15.6

### Patch Changes

- fix: renders nearly-closed wide polylines through offsetRing instead of rejecting open loops that close on themselves, drops the thin-ring area-ratio gate that blocked building-scale outlines, and makes area hierarchy nesting deterministic so polyline fills stay correct

## 1.15.5

### Patch Changes

- fix: restores R12 DXF read/write round-trip, skips mojibake ACAD_LAYOUT aliases that would collide with existing layouts, and prefers CONTENTS bitmaps over OlePres clipboard icons so OLE frames show the embedded picture instead of a generic icon

## 1.15.4

### Patch Changes

- feat: exposes paper-space viewport frozen layers so renderers can honor VPLAYER freezes. AcGiViewport now carries frozenLayerIds and the resolved frozen layer names from AcDbViewport, so model-space entities on layers frozen in a paper-space viewport can be hidden during display.

## 1.15.3

### Patch Changes

- fix: corrects DXF import for DIMENSION block insertion, VIEWPORT width/height, hatch colors, multileader arrowhead size from CONTEXT_DATA, and $DWGCODEPAGE encoding for binary and legacy ASCII DXF. ATTRIB/ATTDEF ignore embedded Xrecord flags, and model space stays findable when it claims handle 2

## 1.15.2

### Patch Changes

- fix: maps OCS geometry into WCS so TRACE and SOLID corners convert correctly and entities with extrusion (0,0,-1) land in world space. Rendering cache is kept across convert finish so drawings do not drop cached graphics when conversion completes

## 1.15.1

### Patch Changes

- feat: paints wipeouts with the layout background fill so covered geometry stays hidden. DXF export expands XData points and binary chunks, and attribute definitions keep their owner ids when block table record handles collide. Imported XData is stored in a compacted form that uses less memory

## 1.15.0

### Minor Changes

- fix: aligns DWG converter license failure markers with the current @mlightcad/dwg-converter messages so expired evaluation and invalid license key errors classify correctly as license_expired and license_invalid instead of falling through as generic open failures

## 1.14.14

### Patch Changes

- feat: vendors emf-converter as the @mlightcad/emf-converter workspace package and exposes raster image and OLE frame properties so the property palette can edit them. Missing image paths draw without MTEXT control codes, and DWG import no longer aborts when handles are assigned before attributes
