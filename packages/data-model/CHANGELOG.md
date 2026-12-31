# @mlightcad/data-model

## 1.17.13

### Patch Changes

- e438a9a: Keep a dictionary of the drawing apart from a root dictionary of the new database that has the same handle by chance. A clipped INSERT could lose its clip, `ACAD_PLOTSTYLENAME` lost its default entry in DXF export, and some drawings could not be exported.
- fix: draws XCLIP frames aligned with their INSERT and honors XCLIPFRAME visibility, preserves XCLIPFRAME when converting DWG, and keeps nested dictionaries separate from root dictionaries that share the same handle so xref and extension data resolve correctly
- c4156bf: Draw the XCLIP frame with the properties of its INSERT and follow XCLIPFRAME. The new `AcGiContext.isPlotGeneration` lets a plot leave out frames that are only displayed.
- Updated dependencies
- Updated dependencies [c4156bf]
  - @mlightcad/common@1.17.13
  - @mlightcad/geometry-engine@3.17.13
  - @mlightcad/graphic-interface@3.17.13

## 1.17.12

### Patch Changes

- 9ede2e6: Clip a MINSERT with an XCLIP boundary in the right place.
- fix: draws TEXT, ATTRIB, and ATTDEF with AutoCAD justification from the unslanted box, keeps DXF Middle on the kBaseMid attachment, and honors the entity oblique angle. MINSERT copies now clip to XCLIP in group space, and SAB parsing stops at ACIS data-end markers so REGION payloads with trailing bytes or history records are kept
- 06b3f1f: Stop SAB parsing at a top-level data-end marker and ignore trailing bytes, so a REGION with padding after the end marker is no longer dropped. Also stop at `Begin-of-ACIS-History-data` (as AutoCAD and ezdxf do) so history/rollback records never enter the active-model record list, and use a single shared marker definition across the SAB readers and writers.
- 57771cc: Keep DXF TEXT Middle on the ObjectARX kBaseMid attachment and draw TEXT/ATTRIB/ATTDEF with AutoCAD justification, including the entity oblique angle.
- Updated dependencies
- Updated dependencies [57771cc]
  - @mlightcad/common@1.17.12
  - @mlightcad/geometry-engine@3.17.12
  - @mlightcad/graphic-interface@3.17.12

## 1.17.11

### Patch Changes

- 5f7c3f4: Read the path and the unloaded state of external references from DWG files, and preserve the unloaded state across DXF export and import (BLOCK group code 71, matching AutoCAD).
- 47bbf44: Handle blocks that contain an INSERT of themselves, directly or through other blocks, instead of overflowing the stack.
- feat: imports DWG external reference paths and their unloaded state, keeping them intact across DXF export and import, and resolves the original block of changed dynamic blocks so dynamic block references point to the right table record. Recursive block self-inserts no longer overflow the stack, and libredwg-web is upgraded to v0.10.4
- Updated dependencies
  - @mlightcad/common@1.17.11
  - @mlightcad/geometry-engine@3.17.11
  - @mlightcad/graphic-interface@3.17.11

## 1.17.10

### Patch Changes

- feat: draws shaded meshes from visual-style display settings so Realistic, Conceptual, and Shaded-with-edges lighting, face quality, and edge overlays match AutoCAD. Decoded Tianzheng objects now expose General and object properties in the inspector instead of proxy metadata, with points following the entity world transform. The LibreDWG converter also upgrades libredwg-web to v0.10.3
- Updated dependencies
  - @mlightcad/common@1.17.10
  - @mlightcad/geometry-engine@3.17.10
  - @mlightcad/graphic-interface@3.17.10

## 1.17.9

### Patch Changes

- fix: improves AutoCAD compatibility by preserving image definition pixel sizes and writing them with the correct DXF groups, so ezdxf can open saved drawings containing images. Justified text aligned at the origin now renders as it does in AutoCAD, and the LibreDWG converter upgrades libredwg-web to v0.10.2
- a0bb329: Read and write the pixel size of image definitions as DXF groups 11/21, as AutoCAD does, instead of 11/12. The height of a pixel was lost when a drawing was read, and ezdxf could not open a saved drawing that has an image. Preserve image definition sizes, loaded state, and resolution units when converting DWG files, and write empty image file names as AutoCAD does.
- Updated dependencies
  - @mlightcad/common@1.17.9
  - @mlightcad/geometry-engine@3.17.9
  - @mlightcad/graphic-interface@3.17.9

## 1.17.8

### Patch Changes

- fix: improves DXF compatibility with AutoCAD by retaining the original DWG version, writing empty UCS header values, encoding transparency correctly, and preserving proxy entities, OLE objects, and thumbnails. Proxy graphic text now rotates to the correct angle, viewports clip to geometrically closed splines, and renderers receive block reference colours for text with inline ByBlock colours
- b863350: Write the empty value of `$UCSBASE` and `$UCSNAME` to DXF, as AutoCAD does. Without it, ezdxf could not open any DXF file written by `dxfOut`. Omit `$UCSBASE` before AutoCAD 2000 (AC1015), matching AutoCAD.
- f8f2f41: Write entity and layer transparency to DXF using AutoCAD's encoding.
- 0a33934: Pass the color of the block reference to renderers as `AcGiSubEntityTraits.byBlockColor`, for text with an inline ByBlock color (`\C0`), and keep the templates of blocks with such text apart per color. Resolve ByLayer multileader block content colors against the effective layer.
- 33c6031: Preserve proxy entity data, OLE objects, and thumbnail images when saving DXF files, using AutoCAD's binary encoding and version-specific proxy group codes.
- 517ea5e: Draw text in the graphics of proxy entities at the right angle: pass its rotation in radians.
- e2b25d7: Clip viewports to geometrically closed splines whose closed flag is not set.
- Updated dependencies
- Updated dependencies [0a33934]
  - @mlightcad/common@1.17.8
  - @mlightcad/geometry-engine@3.17.8
  - @mlightcad/graphic-interface@3.17.8

## 1.17.7

### Patch Changes

- fix: resolves ByBlock colour, linetype, and lineweight through nested INSERT references that sit on layer 0 of another block, taking properties from the outer reference layer instead of layer 0. LibreDWG conversion now maps spline flags so fit-point splines stay open and DXF group 70 is preserved, and MTEXT background masks keep true-colour fills
- Updated dependencies
  - @mlightcad/common@1.17.7
  - @mlightcad/geometry-engine@3.17.7
  - @mlightcad/graphic-interface@3.17.7

## 1.17.6

### Patch Changes

- 76d1512: Mark the MTEXT background mask with the new `AcGiSubEntityTraits.isTextMask` trait, whether it uses the drawing background colour or a fill colour, so renderers can keep the mask in its colour when the text is selected, as AutoCAD does.
- fix: builds open cubic splines through fit points as AutoCAD does, using chord-length knots, unit-speed tangents and natural ends, so splines with only two or three fit points, or repeated ones, render correctly. Spline lengths are now cached for faster path arrays and parameter queries, and MTEXT background masks are flagged with isTextMask so they keep their colour when selected
- d721963: Build an open cubic SPLINE defined by fit points as AutoCAD does: chord length knots at the fit points, tangents of unit speed and natural ends where a tangent is missing. Two or three fit points are enough, and repeated fit points no longer drop the spline. Adds `AcGeNurbsCurve.byFitPoints`.
- Updated dependencies [76d1512]
- Updated dependencies
- Updated dependencies [d721963]
- Updated dependencies [65e989a]
  - @mlightcad/graphic-interface@3.17.6
  - @mlightcad/common@1.17.6
  - @mlightcad/geometry-engine@3.17.6

## 1.17.5

### Patch Changes

- c953a70: Stop turning ordinary DXF blocks into xrefs when BLOCK group code 1 is set. Without the xref bits of group code 70, only an empty, non-anonymous, non-layout block whose group code 1 is a .dwg or .dxf path is treated as an xref.
- 75cc373: DXF entities without a linetype (group 6), linetype scale (48) or lineweight (370) are now read as ByLayer, 1 and ByLayer instead of taking $CELTYPE, $CELTSCALE and $CELWEIGHT, which are meant for new entities.
- 03cbee2: Read the persistent reactors and the extension dictionary of old-style DXF POLYLINE entities.
- 1a2a0c5: Take the extrusion direction of HATCH into account for object snaps and boundary grips, which were returned and moved in the OCS instead of the WCS.
- 6d97c6d: Keep the extrusion direction, thickness and widths of an LWPOLYLINE saved as an R12 POLYLINE.
- 69cd901: Read the extrusion direction, linetype scale, visibility, lineweight, transparency, paper-space flag, shadow mode, material and plot style of old-style DXF POLYLINE entities. A POLYLINE without a color group is now ByLayer instead of taking $CECOLOR, like other entities.
- 9d3cbe6: Take the extrusion direction of LWPOLYLINE and 2D POLYLINE into account for Nearest, Perpendicular and Tangent snaps, the offset side test, and offset curves, which now keep the elevation and normal of the source.
- 807a00c: Offset semicircle and major arc segments of polylines to the same side as the rest of the path, and take bulge arcs into account when LWPOLYLINE picks the offset side at a point.
- fix: improves DXF fidelity for old-style POLYLINE, LWPOLYLINE and HATCH entities by reading their normals, common properties, reactors and extension dictionaries, and using them in snaps, grips and offsets. Polyline arc segments now offset to the correct side, ordinary blocks with path names are no longer treated as xrefs, entities without linetype or lineweight default to ByLayer, and unloaded SHAPE placeholders are ignored in blank viewports.
- Updated dependencies [807a00c]
- Updated dependencies
  - @mlightcad/geometry-engine@3.17.5
  - @mlightcad/common@1.17.5
  - @mlightcad/graphic-interface@3.17.5

## 1.17.4

### Patch Changes

- 7d20b24: Keep the zeros of whole numbers when lengths and angles are formatted with precision 0, so 100.3 is shown as 100 instead of 1, and stop showing -0 for negative values that round to zero.
- 029e9c0: Read rotated dimensions in AutoCAD's DXF layout, so their points and dimension style overrides (such as DIMLFAC) are no longer lost, and write them in the same layout.
- feat: adds Tianzheng TCH\_\* semantic entities for walls, openings, spaces, stairs, roofs, slabs, annotation, text, and MEP, rendering native primitives and falling back to proxy graphics when needed. Proxy graphic decoding now handles meshes, clips, matrix stacks, full LWPOLYLINE, and extended text, with extents computed from primitives when missing. Also preserves INSERT elevation in block transforms, keeps trailing zeros of whole numbers when formatting lengths, and reads rotated-dimension XData from DXF
- c5bbabc: Preserve block-reference and MLeader block-content insertion elevations in render transforms and extents.
- Updated dependencies
  - @mlightcad/common@1.17.4
  - @mlightcad/geometry-engine@3.17.4
  - @mlightcad/graphic-interface@3.17.4

## 1.17.3

### Patch Changes

- 6feb127: Draw TOLERANCE (feature control frame) entities whose effective DIMSCALE is 0. `AcDbFcf.textHeight` multiplied DIMTXT by the raw DIMSCALE, so frames carrying the `DSTYLE` override `DIMSCALE = 0` that AutoCAD writes for annotative tolerances collapsed to zero size and disappeared. The text height now uses the same scale as dimensions: the matched annotation scale for annotative frames, otherwise DIMSCALE with 0 falling back to 1
- d5a734b: Stop a MULTILEADER landing at its dogleg length when the leader is attached on the right side of the text without an underline. The content base point is the start of the left-side leader, so extending the landing to it drew a line through the whole label; it is now only used for underlined landings (attachment types 5 / 6 / 8 or `extendLeaderToText`) or when no dogleg length is available
- fix: draws TOLERANCE entities whose effective DIMSCALE is 0 by using the matched annotation scale, and stops right-side MULTILEADER landings at their dogleg length so labels no longer get a line through them. The libredwg converter upgrades libredwg-web to 0.10.1 and reads annotative object context data and SCALE objects, so annotative entities pick their own annotation scale
- Updated dependencies
  - @mlightcad/common@1.17.3
  - @mlightcad/geometry-engine@3.17.3
  - @mlightcad/graphic-interface@3.17.3

## 1.17.2

### Patch Changes

- 3e52f64: fix: completes paper-space layouts that were saved as empty shells, the way AutoCAD does on first activation. A layout with no paper size and no entities now gets the Model layout's paper (or Letter / ISO A4 by MEASUREMENT) and a viewport zoomed to the model extents after `AcDbDatabase.read`, so viewers and PDF/HTML export no longer show a blank sheet
- Updated dependencies [3e52f64]
  - @mlightcad/common@1.17.2
  - @mlightcad/geometry-engine@3.17.2
  - @mlightcad/graphic-interface@3.17.2

## 1.17.1

### Patch Changes

- fix: matches AutoCAD dimension drawing and DXF export more closely. Generated blocks use the dimension linetype scale, ticks and arrowheads follow AutoCAD geometry, and suppressed sides hide their arrows. Dimensions and leaders honor dimstyle linetypes, lineweights, and DIMCLRD; ByBlock attributes inherit from the referencing insert; DXF writes every dimstyle variable to its own code; and DWG conversion reads DIMLTYPE plus decoded CELWEIGHT. Sort-table entries are indexed by entity ID, and a shared layout sheet resolver with PLOTOFFSET keeps paper-space sheets aligned with plot output
- Updated dependencies
  - @mlightcad/common@1.17.1
  - @mlightcad/geometry-engine@3.17.1
  - @mlightcad/graphic-interface@3.17.1

## 1.17.0

### Minor Changes

- feat: honors AutoCAD draw order by parsing per-block SORTENTSTABLE sort handles from DXF and DWG, so entities render back-to-front as arranged with DRAWORDER and hatches follow the same order instead of always sitting behind. Adds APIs to reorder entities plus the SORTENTS and HPDRAWORDER system variables, and keeps Node builtin imports runtime-only so Next.js hosts bundle cleanly

### Patch Changes

- Updated dependencies
  - @mlightcad/common@1.17.0
  - @mlightcad/geometry-engine@3.17.0
  - @mlightcad/graphic-interface@3.17.0

## 1.16.31

### Patch Changes

- 782411e: Read MULTILEADER letter height from DXF code 41 only. Code 44 is the height of the text box and made labels with a defined box height far too large.
- e8bcdc4: Place MULTILEADER text on the side stored in CONTEXT_DATA (DXF code 171) instead of the preset side (code 179) when the two differ.
- fix: improves MULTILEADER fidelity by reading letter height from code 41 only and placing text on the CONTEXT_DATA side, skips definition POINT entities in dimension blocks, flags field-backed TEXT/ATTRIB entities via hasFields, and appends DWG block and paper-space entities after objects load so field data resolves when layouts first draw
- Updated dependencies
  - @mlightcad/common@1.16.31
  - @mlightcad/geometry-engine@3.16.31
  - @mlightcad/graphic-interface@3.16.31

## 1.16.30

### Patch Changes

- feat: shows a fallback frame for unloaded point cloud scans so placeholders stay visible before scan data arrives, and draws rectangular viewport borders as hairlines so paper-space frames remain thin and readable at any zoom
- Updated dependencies
  - @mlightcad/common@1.16.30
  - @mlightcad/geometry-engine@3.16.30
  - @mlightcad/graphic-interface@3.16.30

## 1.16.29

### Patch Changes

- feat: honors VPCLIP so paper-space viewports clip model content to circles, ellipses, closed polylines, and closed splines instead of a rectangular window. Clipped viewports skip the default rectangular border and pass the tessellated clip polygon to renderers, while MVIEW Off still hides model content without dropping the paper-space frame
- Updated dependencies
  - @mlightcad/common@1.16.29
  - @mlightcad/geometry-engine@3.16.29
  - @mlightcad/graphic-interface@3.16.29

## 1.16.28

### Patch Changes

- fix: upgrades libredwg-web to 0.9.15 so DWG conversion honors R2000+ entity linetype flags. ByBlock and Continuous overrides are no longer reported as an empty linetype, which consumers treated as ByLayer, matching AutoCAD when those drawings omit the LTYPE handle
- Updated dependencies
  - @mlightcad/common@1.16.28
  - @mlightcad/geometry-engine@3.16.28
  - @mlightcad/graphic-interface@3.16.28

## 1.16.27

### Patch Changes

- fix: restores AutoCAD paper-space overall viewport ID 1 after LibreDWG conversion, which often reassigns VIEWPORT IDs by handle order so a layout's system viewport lands on 3+ or a content viewport steals ID 1. Canonical overall viewports are renumbered to ID 1 and floating ones to 2..n, keeping default paper-space viewport detection AutoCAD-aligned without fragile geometric heuristics
- Updated dependencies
  - @mlightcad/common@1.16.27
  - @mlightcad/geometry-engine@3.16.27
  - @mlightcad/graphic-interface@3.16.27

## 1.16.26

### Patch Changes

- fix: makes OLE WMF/EMF metafile rasterization work in Node without pulling the full emf-converter into browser bundles. Hosts with @napi-rs/canvas get an OffscreenCanvas polyfill and use the lite path; otherwise Node falls back to createRequire for the full converter so bundlers never emit the ~800KB chunk
- Updated dependencies
  - @mlightcad/common@1.16.26
  - @mlightcad/geometry-engine@3.16.26
  - @mlightcad/graphic-interface@3.16.26

## 1.16.25

### Patch Changes

- feat: draws AutoCAD-style U/V isolines on planar surfaces and Coons isolines on non-planar surfaces so mesh faces show clearer surface parameterization. Also honors legacy $DWGCODEPAGE when UTF-8 decoding embeds U+FFFD, matching AutoCAD on mangled pre-2007 DXF exports that remain valid UTF-8 after replacement decode
- Updated dependencies
  - @mlightcad/common@1.16.25
  - @mlightcad/geometry-engine@3.16.25
  - @mlightcad/graphic-interface@3.16.25

## 1.16.24

### Patch Changes

- fix: honors MTEXT extentsHeight (DXF group 43) for background masks and geometric extents, including annotative scale remapping, OBJECTSCALE seeding, and LibreDWG conversion. Also treats three-vertex wipeout clips as valid when LibreDWG omits the closing duplicate, and draws WIPEOUT frames in the entity colour without forcing the outline to inherit solid fill
- Updated dependencies
  - @mlightcad/common@1.16.24
  - @mlightcad/geometry-engine@3.16.24
  - @mlightcad/graphic-interface@3.16.24

## 1.16.23

### Patch Changes

- fix: preserves ByBlock and ByLayer transparency when converting entities from LibreDWG instead of writing a raw alpha of 0 that forced ByAlpha and made dimension-arrow SOLIDs fully transparent. Also maps LibreDWG ENC alpha_type 3 to ByAlpha so alpha-based transparency converts correctly alongside DXF method byte 2
- Updated dependencies
  - @mlightcad/common@1.16.23
  - @mlightcad/geometry-engine@3.16.23
  - @mlightcad/graphic-interface@3.16.23

## 1.16.22

### Patch Changes

- feat: adds AutoCAD-compatible CTAB so the current tab/layout system variable matches expected CAD behavior, and fixes current-space appends to emit entityAppended so listeners see newly added entities. Also corrects INSERT OCS transforms and batches entityModified notifications so block references update and redraw more accurately after transform changes
- Updated dependencies
  - @mlightcad/common@1.16.22
  - @mlightcad/geometry-engine@3.16.22
  - @mlightcad/graphic-interface@3.16.22

## 1.16.21

### Patch Changes

- feat: tessellates supported straight-generator rotational spline surfaces so those faces render as solid geometry instead of incomplete wireframes, and draws nested XCLIP display-boundary frames outside block-line coalesce so clipped inserts keep visible clip frames. Also drops the forked emf-converter in favor of the upstream dependency path already used for OLE rasterization.
- Updated dependencies
  - @mlightcad/common@1.16.21
  - @mlightcad/geometry-engine@3.16.21
  - @mlightcad/graphic-interface@3.16.21

## 1.16.20

### Patch Changes

- feat: imports ACIS SURFACE entities with shared modeler geometry and U/V isolines, and exports moved or rigidly transformed SAT/SAB solids and regions to DXF. Cloning bakes pending SAT transforms into the payload, unindexed ASM SAT curves keep Z=0, and SAT v700 wireframe extraction skips entity ID records so solids round-trip and render more reliably
- Updated dependencies
  - @mlightcad/common@1.16.20
  - @mlightcad/geometry-engine@3.16.20
  - @mlightcad/graphic-interface@3.16.20

## 1.16.19

### Patch Changes

- feat: switches OLE metafile rasterization to the upstream emf-converter/lite path so embedded EMF/OLE content renders through the shared lite converter instead of a local approach, with worker and Vite wiring updated for the new dependency
- Updated dependencies
  - @mlightcad/common@1.16.19
  - @mlightcad/geometry-engine@3.16.19
  - @mlightcad/graphic-interface@3.16.19

## 1.16.18

### Patch Changes

- feat: adds AcDbSpatialFilter for AutoCAD XCLIP on block references, with DXF round-trip, INSERT clip userdata helpers, and LibreDWG conversion so clipped inserts can honor spatial filter boundaries at draw time
- Updated dependencies
  - @mlightcad/common@1.16.18
  - @mlightcad/emf-converter@1.16.18
  - @mlightcad/geometry-engine@3.16.18
  - @mlightcad/graphic-interface@3.16.18

## 1.16.17

### Patch Changes

- feat: exports SAB-only 3DSOLID and REGION modeler geometry to DXF R2013+, tessellates trimmed ACIS spline edges on planar faces, and keeps Ignore-style hatch contours open by storing DXF group 92 so External/Textbox/Outermost loops remain boundaries. Hatch spline tessellation seeds at unique knots with a shared point budget so logo letter corners stay square without per-span vertex blow-up
- Updated dependencies
  - @mlightcad/common@1.16.17
  - @mlightcad/emf-converter@1.16.17
  - @mlightcad/geometry-engine@3.16.17
  - @mlightcad/graphic-interface@3.16.17

## 1.16.16

### Patch Changes

- feat: adds AutoCAD-compatible ROLLOVERTIPS so hover tips follow the documented system variable, and fixes associative hatch tessellation by dropping incomplete edge scraps instead of inventing fill geometry that produced incorrect hatch islands
- Updated dependencies
  - @mlightcad/common@1.16.16
  - @mlightcad/emf-converter@1.16.16
  - @mlightcad/geometry-engine@3.16.16
  - @mlightcad/graphic-interface@3.16.16

## 1.16.15

### Patch Changes

- feat: maps LAYOUT plot settings from LibreDWG 0.9.10 so imported DWG layouts keep page setup, scale, shade-plot, and DXF group-70 flags, matching AutoCAD plot configuration on re-export
- Updated dependencies
  - @mlightcad/common@1.16.15
  - @mlightcad/emf-converter@1.16.15
  - @mlightcad/geometry-engine@3.16.15
  - @mlightcad/graphic-interface@3.16.15

## 1.16.14

### Patch Changes

- feat: renders ACIS solids and regions and shows 3D faces in shaded views, preserves 3D LINE elevation, bumps LibreDWG to 0.9.9 for ACIS SAB type support, and returns undefined for missing ids in openObject shortcuts
- Updated dependencies
  - @mlightcad/common@1.16.14
  - @mlightcad/emf-converter@1.16.14
  - @mlightcad/geometry-engine@3.16.14
  - @mlightcad/graphic-interface@3.16.14

## 1.16.13

### Patch Changes

- fix: aligns the PICKBOX system variable with AutoCAD by using the default value of 3 and clamping to the documented 0–50 range through shared constants, matching how CURSORSIZE and GRIPSIZE are handled
- Updated dependencies
  - @mlightcad/common@1.16.13
  - @mlightcad/emf-converter@1.16.13
  - @mlightcad/geometry-engine@3.16.13
  - @mlightcad/graphic-interface@3.16.13

## 1.16.12

### Patch Changes

- feat: adds AutoCAD-compatible CURSORSIZE and aligns PICKBOX defaults and range with AutoCAD, extends MLeader underline landings with SELECTIONEFFECT system variables, and preserves DWG code page from LibreDWG 0.9.8 so imported drawings keep the correct character encoding
- Updated dependencies
  - @mlightcad/common@1.16.12
  - @mlightcad/emf-converter@1.16.12
  - @mlightcad/geometry-engine@3.16.12
  - @mlightcad/graphic-interface@3.16.12

## 1.16.11

### Patch Changes

- 0d295b5: perf: speeds up NURBS spline tessellation by evaluating only the non-zero basis functions in each knot span and integrating curve length with Gauss-Legendre quadrature per span instead of dense chord sampling, with safer fallbacks for degenerate inputs. Also adds the AutoCAD-compatible NORTHDIRECTION system variable with DXF and LibreDWG header support
- Updated dependencies [0d295b5]
  - @mlightcad/common@1.16.11
  - @mlightcad/emf-converter@1.16.11
  - @mlightcad/geometry-engine@3.16.11
  - @mlightcad/graphic-interface@3.16.11

## 1.16.10

### Patch Changes

- feat: draws polyface meshes as filled surfaces with correct signed 1-based face indices and DXF round-trip layout, adds AutoCAD-compatible RIBBONSTATE and STATUSBAR system variables, and upgrades the LibreDWG converter to v0.9.7 for improved DWG import compatibility
- Updated dependencies
  - @mlightcad/common@1.16.10
  - @mlightcad/emf-converter@1.16.10
  - @mlightcad/geometry-engine@3.16.10
  - @mlightcad/graphic-interface@3.16.10

## 1.16.9

### Patch Changes

- feat: adds AcDbSubDMesh DXF import and AcDbVisualStyle so SubDMesh drawing follows visual-style settings, and fixes MLeader block balloon rendering plus hatch background-color XData round-trip so balloons draw correctly and background fill survives DXF export/import
- Updated dependencies
  - @mlightcad/common@1.16.9
  - @mlightcad/emf-converter@1.16.9
  - @mlightcad/geometry-engine@3.16.9
  - @mlightcad/graphic-interface@3.16.9

## 1.16.8

### Patch Changes

- feat: adds AcDbSubDMesh with DWG MESH entity import through LibreDWG, and fixes paper-space viewport detection so default viewports without a reliable CVPORT still draw by matching structural fingerprints instead of the number>1 border gate
- Updated dependencies
  - @mlightcad/common@1.16.8
  - @mlightcad/emf-converter@1.16.8
  - @mlightcad/geometry-engine@3.16.8
  - @mlightcad/graphic-interface@3.16.8

## 1.16.7

### Patch Changes

- fix: keeps paper-space inserts drawable by registering symbol BTRs before paper-space entities and skipping empty streaming-cache misses, and tolerates near-+Z normals plus start≈end full-circle/ellipse arcs so DWG imports no longer blank title blocks or throw Illegal Parameters. Hatch areas and pattern lines transform from OCS to WCS at draw time so negative-Z normals no longer mirror fills relative to their outlines
- Updated dependencies
  - @mlightcad/common@1.16.7
  - @mlightcad/emf-converter@1.16.7
  - @mlightcad/geometry-engine@3.16.7
  - @mlightcad/graphic-interface@3.16.7

## 1.16.6

### Patch Changes

- feat: adds AutoCAD UCS system variables (UCSAXISANG, UCSBASE, UCSFOLLOW, UCSICON, UCSNAME, UCSORG, UCSSELECTMODE, UCSVIEW, UCSXDIR, UCSYDIR, WORLDUCS) with VPORT-backed UCSFOLLOW/UCSICON and LibreDWG header mapping, plus LAYOUTTAB and UCSVP. Hatch island style (DXF 75) now renders correctly for Normal, Outer, and Ignore so inner islands match AutoCAD fill behavior
- Updated dependencies
  - @mlightcad/common@1.16.6
  - @mlightcad/emf-converter@1.16.6
  - @mlightcad/geometry-engine@3.16.6
  - @mlightcad/graphic-interface@3.16.6

## 1.16.5

### Patch Changes

- feat: supports associative hatch boundaries via soft-pointers that persist DXF 97/330 sources, rebuild loops when linked entities move, and disassociate when sources are erased. Adds hatch origin and quick-preview system variables (HPORIGIN, HPORIGINMODE, HPISLANDDETECTIONMODE, HPQUICKPREVIEW, HPQUICKPREVTIMEOUT), exposes AcDbHatch.originPoint, and applies origin after pattern-angle rotation for render, explode, and DXF. Splits GitHub Pages deploy into its own CI job to avoid artifact race failures
- Updated dependencies
  - @mlightcad/common@1.16.5
  - @mlightcad/emf-converter@1.16.5
  - @mlightcad/geometry-engine@3.16.5
  - @mlightcad/graphic-interface@3.16.5

## 1.16.4

### Patch Changes

- feat: adds ObjectARX-style associative arrays (rectangular, polar, path) with DXF round-trip and LibreDWG DWG import via libredwg-web 0.9.4, plus AutoCAD-style STRETCH points so selected vertices move without full grip sets. Polyline bulge encode/decode helpers centralize fillet math, and clockwise fillet arcs now use deltaAngle so peak corners no longer form lightbulb loops
- Updated dependencies
  - @mlightcad/common@1.16.4
  - @mlightcad/emf-converter@1.16.4
  - @mlightcad/geometry-engine@3.16.4
  - @mlightcad/graphic-interface@3.16.4

## 1.16.3

### Patch Changes

- feat: adds AutoCAD-style FILLET and CHAMFER helpers with sysvars, preview, and polyarc support, plus ObjectARX-style AcDbCurve parameter, split and extend APIs for lines, arcs, circles, ellipses, polylines, rays, xlines and splines. Fixes AcGeEllipseArc3d bounding boxes for rotated full ellipses and makes line–circle/ellipse intersections detect tangency reliably at large coordinates
- Updated dependencies
  - @mlightcad/common@1.16.3
  - @mlightcad/emf-converter@1.16.3
  - @mlightcad/geometry-engine@3.16.3
  - @mlightcad/graphic-interface@3.16.3

## 1.16.2

### Patch Changes

- feat: adds AutoCAD-style AcDbEntity.joinEntity and joinEntities for joining entities, honors MIRRTEXT so mirrored TEXT and MTEXT stay readable when mirroring is enabled, and keeps OLE frames on the correct side after mirror transforms
- Updated dependencies
  - @mlightcad/common@1.16.2
  - @mlightcad/emf-converter@1.16.2
  - @mlightcad/geometry-engine@3.16.2
  - @mlightcad/graphic-interface@3.16.2

## 1.16.1

### Patch Changes

- 39718f8: feat: adds ObjectARX-style AcDbEntity.explode() and subExplode() so polylines, block references, dimensions, leaders, tables, mtext, multilines, meshes and pattern hatches can explode into primitives, with polyline bulge/width accessors and shared explode helpers. Fixes ByLayer and ByBlock property resolution when exploding annotations, and switches internal deps to workspace:^ to avoid peer major bumps on minor releases
- Updated dependencies [39718f8]
  - @mlightcad/common@1.16.1
  - @mlightcad/emf-converter@1.16.1
  - @mlightcad/geometry-engine@3.16.1
  - @mlightcad/graphic-interface@3.16.1

## 1.16.0

### Minor Changes

- feat: makes entity properties fully editable for property palettes via setters and shared helpers, and adds AcDbMInsertBlock so MINSERT arrays match ObjectARX with DXF/DWG import and export. Array fields leave AcDbBlockReference; spacing is in drawing units without scale multiplication. Hardens MINSERT import for 1×1 spacing cases, keeps polyline bulge and widths on the copy-safe point-array path, maps DWG lineweight indexes to real values, and upgrades libredwg-web through 0.9.3

### Patch Changes

- Updated dependencies
  - @mlightcad/common@1.16.0
  - @mlightcad/emf-converter@1.16.0
  - @mlightcad/geometry-engine@3.16.0
  - @mlightcad/graphic-interface@3.16.0

## 1.15.30

### Patch Changes

- 5778f57: Keep annotative dimensions in place when their DWG carries per-scale context data (e.g. read by `@mlightcad/dwg-converter`).

  - data-model: `AcDbDimension.resolveAnnotativePresentation()` no longer uses the context's `definitionPoint` as the block insertion point. Per-scale `*D` blocks are already in WCS, and that point is the default text location (DWG `def_pt`, DXF 10), so dimensions were shifted by their text position (e.g. drawn far above the title frame in exported PDFs). Every per-scale block is now inserted at the dimension's own block position (DXF 12).
  - data-model: adding an annotation scale to a dimension now seeds the new context's `definitionPoint` with the dimension's text position instead of its block position.

- fix: keeps annotative dimensions in place when DWG files carry per-scale context data. Per-scale dimension blocks are now inserted at the dimension's own block position instead of its text location, so dimensions no longer drift away from their geometry in views and exported PDFs, and newly added annotation scales seed the correct text position
- Updated dependencies
  - @mlightcad/common@1.15.30
  - @mlightcad/emf-converter@1.15.30
  - @mlightcad/geometry-engine@3.15.30
  - @mlightcad/graphic-interface@3.15.30

## 1.15.29

### Patch Changes

- fix: aligns dimension, multileader and transform editing with AutoCAD, so grip edits rebuild anonymous dimension blocks with the right layout and SCALE keeps linear, diameter and radius dimensions intact. transformBy now scales hatch pattern lines, thickness, polyline widths and annotation sizes across every entity type, DSTYLE overrides that reference a block by handle import from DWG, and bulged polyline area is computed exactly instead of by tessellation, so circle and DONUT centerlines report their true area.
- Updated dependencies
  - @mlightcad/common@1.15.29
  - @mlightcad/emf-converter@1.15.29
  - @mlightcad/geometry-engine@3.15.29
  - @mlightcad/graphic-interface@3.15.29

## 1.15.28

### Patch Changes

- fix: improves legacy DWG fidelity so R14 drawings display and link their layouts even without BLOCK_RECORD layout pointers, R13/R14 viewport cameras are read from ACAD/MVIEW xdata, and VIEWPORT view direction comes from the entity body. Layout and block record soft-pointers now stay in sync when handles are reminted, and filling ACADVER keeps all-no-plot R2000+ layers marked as no-plot
- Updated dependencies
  - @mlightcad/common@1.15.28
  - @mlightcad/emf-converter@1.15.28
  - @mlightcad/geometry-engine@3.15.28
  - @mlightcad/graphic-interface@3.15.28

## 1.15.27

### Patch Changes

- feat: adds AutoCAD-style deep cloning with wblock and insert so entities and their referenced styles can be copied within or across databases, scopes block render templates by renderer variant and owning database so preview lineweights no longer stick after commit, and stops hatch loops that only touch from being nested incorrectly
- Updated dependencies
  - @mlightcad/common@1.15.27
  - @mlightcad/emf-converter@1.15.27
  - @mlightcad/geometry-engine@3.15.27
  - @mlightcad/graphic-interface@3.15.27

## 1.15.26

### Patch Changes

- fix: creates missing layers when entities reference undeclared LAYER table entries so R12-style drawings no longer drop those entities in viewers, and keeps transactions, undo and redo linear for very large edits so undoing a PDF import with hundreds of thousands of entities finishes in seconds instead of timing out or overflowing the call stack
- Updated dependencies
  - @mlightcad/common@1.15.26
  - @mlightcad/emf-converter@1.15.26
  - @mlightcad/geometry-engine@3.15.26
  - @mlightcad/graphic-interface@3.15.26

## 1.15.25

### Patch Changes

- fix: corrects pattern hatch spacing so HATCH entities read from DXF no longer keep a second, mis-offset family of strokes beside their definition lines, and stores lines expanded from a predefined pattern with world-space offsets that DXF output rotates by the pattern angle. It also bumps `@mlightcad/libredwg-web` to 0.8.8, whose orphan handling skips entities owned by erased blocks, so stale dimension geometry no longer leaks into drawings read from DWG
- Updated dependencies
  - @mlightcad/common@1.15.25
  - @mlightcad/emf-converter@1.15.25
  - @mlightcad/geometry-engine@3.15.25
  - @mlightcad/graphic-interface@3.15.25

## 1.15.24

### Patch Changes

- feat: aligns AcDbGroup with ObjectARX naming and member APIs (description vs DXF 300, selectable accessors), registers PICKSTYLE and GROUPDISPLAYMODE sysvars, and fixes LibreDWG GROUP dictionary naming on import so groups round-trip correctly
- Updated dependencies
  - @mlightcad/common@1.15.24
  - @mlightcad/emf-converter@1.15.24
  - @mlightcad/geometry-engine@3.15.24
  - @mlightcad/graphic-interface@3.15.24

## 1.15.23

### Patch Changes

- fix: resolves ByLayer MULTILEADER colours against the layer swatch, exports AC1015 VPORT data in a form LibreDWG can read, and applies OCS extrusion when converting LWPOLYLINE, TEXT, and ATTRIB so those entities land in the correct plane
- Updated dependencies
  - @mlightcad/common@1.15.23
  - @mlightcad/emf-converter@1.15.23
  - @mlightcad/geometry-engine@3.15.23
  - @mlightcad/graphic-interface@3.15.23

## 1.15.22

### Patch Changes

- fix: draws MTEXT background masks and treats flags 3 as the canvas background so paper-space masks no longer hide text; wipeouts paint as solid fills instead of inheriting hatch patterns that broke masking and PDF export; closes DXF read/write gaps against ezdxf and ODA behaviour; and completes entity runtime properties for the inspector
- Updated dependencies
  - @mlightcad/common@1.15.22
  - @mlightcad/emf-converter@1.15.22
  - @mlightcad/geometry-engine@3.15.22
  - @mlightcad/graphic-interface@3.15.22

## 1.15.21

### Patch Changes

- fix: keeps style-authored colours on leaders, multileaders and mlines from following the layer colour. LEADER, MULTILEADER and MLINE now record whether the colour they substitute for DIMCLRD or the style is really ByLayer, so a ByLayer leader whose DIMCLRD is red is no longer repainted with the layer's ACI 7 once the viewer re-syncs layer materials
- Updated dependencies
  - @mlightcad/common@1.15.21
  - @mlightcad/emf-converter@1.15.21
  - @mlightcad/geometry-engine@3.15.21
  - @mlightcad/graphic-interface@3.15.21

## 1.15.20

### Patch Changes

- feat: records whether a sub-entity's colour was authored ByLayer on graphic traits, so INSERT layer-0 inheritance can resolve ByLayer colours against the INSERT layer while leaving explicit ACI colours untouched. The resolved `color` value is unchanged, so renderers draw exactly as before.
- Updated dependencies
  - @mlightcad/common@1.15.20
  - @mlightcad/emf-converter@1.15.20
  - @mlightcad/geometry-engine@3.15.20
  - @mlightcad/graphic-interface@3.15.20

## 1.15.19

### Patch Changes

- fix: honors per-entity DSTYLE overrides on dimensions, leaders, and tolerance frames so Properties palette edits survive import. Leaders expose their DXF fields, draw arrowheads and hook lines from their own flags, and paint the line and generated arrow from DIMCLRD instead of the layer color. DIMLDRBLK handles resolve to block names, and a DIMDSEP override no longer splices its ASCII code into the measurement text
- Updated dependencies
  - @mlightcad/common@1.15.19
  - @mlightcad/emf-converter@1.15.19
  - @mlightcad/geometry-engine@3.15.19
  - @mlightcad/graphic-interface@3.15.19

## 1.15.18

### Patch Changes

- fix: keeps entities on inactive paper-space layouts when opening DXF. ezdxf and AutoCAD store geometry for layouts other than the active \*Paper_Space block in the BLOCKS section, and the importer skipped every paper-space block, so those entities never appeared. Non-current layouts now keep their geometry and the drawing opens with the full paper-space content
- Updated dependencies
  - @mlightcad/common@1.15.18
  - @mlightcad/emf-converter@1.15.18
  - @mlightcad/geometry-engine@3.15.18
  - @mlightcad/graphic-interface@3.15.18

## 1.15.17

### Patch Changes

- fix: restores multi-step redo so consecutive redo operations replay every undone record. `AcDbUndoStack.pushUndo()` reinstates a record without clearing the redo stack, and the transaction manager `redo()` uses it, so `canRedo()` stays true until the redo history is exhausted while new edits still invalidate it
- Updated dependencies
  - @mlightcad/common@1.15.17
  - @mlightcad/emf-converter@1.15.17
  - @mlightcad/geometry-engine@3.15.17
  - @mlightcad/graphic-interface@3.15.17

## 1.15.16

### Patch Changes

- feat: adds DIMSTYLE text fill and view direction fields to dimension styles, so the Dimension Style Manager can render the AutoCAD Text tab "Fill color" and "View direction" options. DIMTFILL, DIMTFILLCLR and DIMTXTDIRECTION are persisted through the LibreDWG converter and exported to DXF with the proper group codes
- Updated dependencies
  - @mlightcad/common@1.15.16
  - @mlightcad/emf-converter@1.15.16
  - @mlightcad/geometry-engine@3.15.16
  - @mlightcad/graphic-interface@3.15.16

## 1.15.15

### Patch Changes

- feat: expands annotative scale object context data and CANNOSCALE presentation, and generates dimension blocks from DIMSTYLE settings. Also recognizes ODA/BricsCAD $DWGCODEPAGE aliases and aligns TEXT grip and INS osnap with the placement anchor
- Updated dependencies
  - @mlightcad/common@1.15.15
  - @mlightcad/emf-converter@1.15.15
  - @mlightcad/geometry-engine@3.15.15
  - @mlightcad/graphic-interface@3.15.15

## 1.15.14

### Patch Changes

- fix: published lib/ packages now load as native ESM in Node via NodeNext-relative .js import specifiers, and LibreDwg converter emits matching Node-native ESM under lib/. AC1015 DXF export is fixed so R2000 drawings open correctly in AutoCAD 2000 and 2007
- Updated dependencies
  - @mlightcad/common@1.15.14
  - @mlightcad/emf-converter@1.15.14
  - @mlightcad/geometry-engine@3.15.14
  - @mlightcad/graphic-interface@3.15.14

## 1.15.13

### Patch Changes

- feat: adds a Node main-thread LibreDWG converter entry that parses without a Web Worker, and fills missing DWG preview images from classic previewAddress bytes. Linetype SVG previews now render embedded text shapes so complex linetypes display correctly in the UI
- Updated dependencies
  - @mlightcad/common@1.15.13
  - @mlightcad/emf-converter@1.15.13
  - @mlightcad/geometry-engine@3.15.13
  - @mlightcad/graphic-interface@3.15.13

## 1.15.12

### Patch Changes

- feat: registers TILEMODE as an AutoCAD-compatible integer system variable and reads it from the DWG header so drawings saved in paper space open with the correct tilemode instead of always reporting model space. Also upgrades libredwg-web to v0.8.1 and adds LICENSE files across packages
- Updated dependencies
  - @mlightcad/common@1.15.12
  - @mlightcad/emf-converter@1.15.12
  - @mlightcad/geometry-engine@3.15.12
  - @mlightcad/graphic-interface@3.15.12

## 1.15.11

### Patch Changes

- fix: guards browser-only globals so public package entry points load in both browsers and Node. File loading, converter workers, OLE metafile rasterization, and EMF decoding no longer assume document, window, or Worker exist when a module is first imported. A dual-runtime test bundles each public package in both environments so import-time DOM or worker access fails in CI before it ships.
- Updated dependencies
  - @mlightcad/common@1.15.11
  - @mlightcad/emf-converter@1.15.11
  - @mlightcad/geometry-engine@3.15.11
  - @mlightcad/graphic-interface@3.15.11

## 1.15.10

### Patch Changes

- feat: adds annotation scale support for annotative MTEXT by reading SCALE, DICTIONARYVAR, and context data from DXF and LibreDWG, honoring CANNOSCALE when drawing so extents, grips, and osnap stay aligned with the active scale. Also reuses the objectId already-stored guard when filling materialized DICTIONARY entries so mojibake ACAD_LAYOUT names do not create a second layout slot
- Updated dependencies
  - @mlightcad/common@1.15.10
  - @mlightcad/emf-converter@1.15.10
  - @mlightcad/geometry-engine@3.15.10
  - @mlightcad/graphic-interface@3.15.10

## 1.15.9

### Patch Changes

- fix: resolve nested INSERT osnap targeting and keep open wide polylines visible. Fixes osnap on nested INSERT entities by correctly resolving the #n occurrence index via gsMark. Also ensures open wide polylines remain visible by drawing a centerline stroke regardless of fill-area success.
- Updated dependencies
  - @mlightcad/common@1.15.9
  - @mlightcad/emf-converter@1.15.9
  - @mlightcad/geometry-engine@3.15.9
  - @mlightcad/graphic-interface@3.15.9

## 1.15.8

### Patch Changes

- fix: keeps hatch boundary paths intact when edge endpoints drift, gives each wide-polyline subpath its own area so multi-area wide polylines stay off direct batching, and resolves large-block osnap plus loglevel side effects and read() input handling
- Updated dependencies
  - @mlightcad/common@1.15.8
  - @mlightcad/emf-converter@1.15.8
  - @mlightcad/geometry-engine@3.15.8
  - @mlightcad/graphic-interface@3.15.8

## 1.15.7

### Patch Changes

- fix: keeps MLeader textWidth 0 as auto wrap and lands doglegs on contentBasePosition when dogleg length is undersized, and builds splines from fit-point arrays when the declared count is omitted. Also upgrades the LibreDWG web dependency to v0.8.0
- Updated dependencies
  - @mlightcad/common@1.15.7
  - @mlightcad/emf-converter@1.15.7
  - @mlightcad/geometry-engine@3.15.7
  - @mlightcad/graphic-interface@3.15.7

## 1.15.6

### Patch Changes

- fix: renders nearly-closed wide polylines through offsetRing instead of rejecting open loops that close on themselves, drops the thin-ring area-ratio gate that blocked building-scale outlines, and makes area hierarchy nesting deterministic so polyline fills stay correct
- Updated dependencies
  - @mlightcad/common@1.15.6
  - @mlightcad/emf-converter@1.15.6
  - @mlightcad/geometry-engine@3.15.6
  - @mlightcad/graphic-interface@3.15.6

## 1.15.5

### Patch Changes

- fix: restores R12 DXF read/write round-trip, skips mojibake ACAD_LAYOUT aliases that would collide with existing layouts, and prefers CONTENTS bitmaps over OlePres clipboard icons so OLE frames show the embedded picture instead of a generic icon
- Updated dependencies
  - @mlightcad/common@1.15.5
  - @mlightcad/emf-converter@1.15.5
  - @mlightcad/geometry-engine@3.15.5
  - @mlightcad/graphic-interface@3.15.5

## 1.15.4

### Patch Changes

- feat: exposes paper-space viewport frozen layers so renderers can honor VPLAYER freezes. AcGiViewport now carries frozenLayerIds and the resolved frozen layer names from AcDbViewport, so model-space entities on layers frozen in a paper-space viewport can be hidden during display.
- Updated dependencies
  - @mlightcad/common@1.15.4
  - @mlightcad/emf-converter@1.15.4
  - @mlightcad/geometry-engine@3.15.4
  - @mlightcad/graphic-interface@3.15.4

## 1.15.3

### Patch Changes

- fix: corrects DXF import for DIMENSION block insertion, VIEWPORT width/height, hatch colors, multileader arrowhead size from CONTEXT_DATA, and $DWGCODEPAGE encoding for binary and legacy ASCII DXF. ATTRIB/ATTDEF ignore embedded Xrecord flags, and model space stays findable when it claims handle 2
- Updated dependencies
  - @mlightcad/common@1.15.3
  - @mlightcad/emf-converter@1.15.3
  - @mlightcad/geometry-engine@3.15.3
  - @mlightcad/graphic-interface@3.15.3

## 1.15.2

### Patch Changes

- fix: maps OCS geometry into WCS so TRACE and SOLID corners convert correctly and entities with extrusion (0,0,-1) land in world space. Rendering cache is kept across convert finish so drawings do not drop cached graphics when conversion completes
- Updated dependencies
  - @mlightcad/common@1.15.2
  - @mlightcad/emf-converter@1.15.2
  - @mlightcad/geometry-engine@3.15.2
  - @mlightcad/graphic-interface@3.15.2

## 1.15.1

### Patch Changes

- feat: paints wipeouts with the layout background fill so covered geometry stays hidden. DXF export expands XData points and binary chunks, and attribute definitions keep their owner ids when block table record handles collide. Imported XData is stored in a compacted form that uses less memory
- Updated dependencies
  - @mlightcad/common@1.15.1
  - @mlightcad/emf-converter@1.15.1
  - @mlightcad/geometry-engine@3.15.1
  - @mlightcad/graphic-interface@3.15.1

## 1.15.0

### Minor Changes

- fix: aligns DWG converter license failure markers with the current @mlightcad/dwg-converter messages so expired evaluation and invalid license key errors classify correctly as license_expired and license_invalid instead of falling through as generic open failures

### Patch Changes

- Updated dependencies
  - @mlightcad/common@1.15.0
  - @mlightcad/emf-converter@1.15.0
  - @mlightcad/geometry-engine@3.15.0
  - @mlightcad/graphic-interface@3.15.0

## 1.14.14

### Patch Changes

- feat: vendors emf-converter as the @mlightcad/emf-converter workspace package and exposes raster image and OLE frame properties so the property palette can edit them. Missing image paths draw without MTEXT control codes, and DWG import no longer aborts when handles are assigned before attributes
- Updated dependencies
  - @mlightcad/common@1.14.14
  - @mlightcad/emf-converter@1.14.14
  - @mlightcad/geometry-engine@3.14.14
  - @mlightcad/graphic-interface@3.14.14

## 1.14.13

### Patch Changes

- feat: draws closed wide polylines with index-aligned offsetRing so outer and inner stroke loops share sample order and count, letting renderers triangulate the stroke band without area holes. fillType updates stay on the successful draw path, and closed wide polylines skip area batching
- Updated dependencies
  - @mlightcad/common@1.14.13
  - @mlightcad/geometry-engine@3.14.13
  - @mlightcad/graphic-interface@3.14.13

## 1.14.12

### Patch Changes

- fix: keeps compact MTEXT line spacing under the At Least style so lines expand only when the factor would pack them closer than the text height, and passes Exact spacing through DWG import. DXF load and block draw allocate less via span-based pair parsing, lazy entity geometry, in-place OCS transforms, and LRU rendering-cache eviction. Incomplete MLINESTYLE entries no longer abort opens, and WASM out-of-memory faults are reported as worker_oom
- Updated dependencies
  - @mlightcad/common@1.14.12
  - @mlightcad/geometry-engine@3.14.12
  - @mlightcad/graphic-interface@3.14.12

## 1.14.11

### Patch Changes

- feat: adds dynamic block INSERT drawing via anonymous \*U representations and LibreDWG dyn-block dictionary metadata, plus AcDbArcAlignedText with DXF group 90 color round-trip. AcDbBlockRepresentationData remains for converters and dyn-block references but is no longer publicly re-exported
- Updated dependencies
  - @mlightcad/common@1.14.11
  - @mlightcad/geometry-engine@3.14.11
  - @mlightcad/graphic-interface@3.14.11

## 1.14.10

### Patch Changes

- fix: keeps tapered LWPOLYLINE vertex widths when converting from libredwg-web 0.7.13 so valve triangles and other variable-width polylines retain start and end widths instead of collapsing to constant width
- Updated dependencies
  - @mlightcad/common@1.14.10
  - @mlightcad/geometry-engine@3.14.10
  - @mlightcad/graphic-interface@3.14.10

## 1.14.9

### Patch Changes

- fix: preserves complex linetype shape and text DXF extras on round-trip by reading and writing shape number, style object id, scale, rotation, X/Y offsets, and embedded text for non-dash pattern elements, so those attributes are no longer dropped when parsing or exporting DXF linetype table records
- Updated dependencies
  - @mlightcad/common@1.14.9
  - @mlightcad/geometry-engine@3.14.9
  - @mlightcad/graphic-interface@3.14.9

## 1.14.8

### Patch Changes

- fix: renders tapered wide polylines that taper to zero width as filled geometry instead of falling back to strokes, including collapsed-inner circular widths as solid disks. LibreDWG solid hatches named \_SOLID (and leading-underscore variants) are recognized as solid fills so empty definitionLines are no longer dropped during convert
- Updated dependencies
  - @mlightcad/common@1.14.8
  - @mlightcad/geometry-engine@3.14.8
  - @mlightcad/graphic-interface@3.14.8

## 1.14.7

### Patch Changes

- fix: decodes Korean CP949 DXF text via euc-kr so layer names and annotations no longer garble, hardens DXF transparency header reads and full-ellipse/full-circle hatch arcs for round-trip fidelity, and fixes Excel OLE EMF text clipping plus CJK font fallback when rendering embedded previews
- Updated dependencies
  - @mlightcad/common@1.14.7
  - @mlightcad/geometry-engine@3.14.7
  - @mlightcad/graphic-interface@3.14.7

## 1.14.6

### Patch Changes

- fix: anchors TEXT by DXF group 11 presence instead of matching coordinates, prefers Ole10Native BMP over OlePres WMF for Paintbrush OLE so raster previews render correctly, and flattens INSERT elevation in blockTransform so 2D clipping no longer misses elevated block references
- Updated dependencies
  - @mlightcad/common@1.14.6
  - @mlightcad/geometry-engine@3.14.6
  - @mlightcad/graphic-interface@3.14.6

## 1.14.5

### Patch Changes

- fix: ignores non-finite geometry points so NaN bounding boxes no longer poison spatial indexes, and empty polyline OCS boxes return an empty WCS box instead of transforming infinity. Also skips drawing non-constant ATTDEFs inside block definitions so only constant attribute templates render as block geometry while INSERT ATTRIB draws the editable values
- Updated dependencies
  - @mlightcad/common@1.14.5
  - @mlightcad/geometry-engine@3.14.5
  - @mlightcad/graphic-interface@3.14.5

## 1.14.4

### Patch Changes

- feat: extracts and rasterizes OLE WMF/EMF metafile previews so embedded OLE content can render as images, and classifies DWG converter license failures into clearer open-database errors. LibreDWG layer import maps CMC RGB true colors when colorIndex is 256 instead of losing those layer colors
- Updated dependencies
  - @mlightcad/common@1.14.4
  - @mlightcad/geometry-engine@3.14.4
  - @mlightcad/graphic-interface@3.14.4

## 1.14.3

### Patch Changes

- feat: adds chord-height curve tessellation so short arcs use fewer segments than a full circle, while opening a drawing without circleSides defaults to draft quality so stored VIEWRES 1000 is not applied accidentally. Circles, arcs, ellipses, polylines, leaders, and splines tessellate from the open-time setting, and renderers can read drawCircleSides from the draw context
- Updated dependencies
  - @mlightcad/common@1.14.3
  - @mlightcad/geometry-engine@3.14.3
  - @mlightcad/graphic-interface@3.14.3

## 1.14.2

### Patch Changes

- feat: adds AutoCAD-compatible DWG Compare system variables so drawings can store COMPAREHATCH, COMPARETEXT, COMPARERCMARGIN, and COMPARETOLERANCE with AutoCAD defaults and ranges, while COMPAREPROPS stays a registry-backed bitcode for property-only diffs. DXF HEADER import reads in-range compare values and ignores out-of-range ones, and the database exposes typed getters plus COMPAREPROPS color, layer, and linetype bit flags
- Updated dependencies
  - @mlightcad/common@1.14.2
  - @mlightcad/geometry-engine@3.14.2
  - @mlightcad/graphic-interface@3.14.2

## 1.14.1

### Patch Changes

- fix: defaults omitted DXF entity colors to ByLayer instead of the current CECOLOR system variable, matching AutoCAD when color group 62 is absent. LibreDWG dwg2dxf often writes $CECOLOR 0 while omitting that group on ByLayer entities, so import no longer copies CECOLOR onto them. Also upgrades @mlightcad/libredwg-web to 0.7.10
- Updated dependencies
  - @mlightcad/common@1.14.1
  - @mlightcad/geometry-engine@3.14.1
  - @mlightcad/graphic-interface@3.14.1

## 1.14.0

### Minor Changes

- feat: adds ObjectARX-style entity intersection so callers can query WCS intersection points between drawing entities via AcDbEntity.intersectWith, with extend-this, extend-arg, and extend-both flags plus optional apparent intersection on a projection plane. Curve entities, hatches, inserts, and dimensions expose primitives, while text-like entities stay empty. The geometry engine adds acgeIntersectCurves for pairwise line, arc, ellipse, and spline intersection with de-duplication

### Patch Changes

- Updated dependencies
  - @mlightcad/common@1.14.0
  - @mlightcad/geometry-engine@3.14.0
  - @mlightcad/graphic-interface@3.14.0

## 1.13.1

### Patch Changes

- feat: adds circular-arc factory helpers so callers can build 2D circles and arcs from center-radius, diameter, three points, start-end-bulge, and start-center-end constructions. Three-point arcs now pick a unique circumcircle and honor AutoCAD-style reverse-direction sweep, so near-collinear points and complementary arcs stay numerically stable
- Updated dependencies
  - @mlightcad/common@1.13.1
  - @mlightcad/geometry-engine@3.13.1
  - @mlightcad/graphic-interface@3.13.1

## 1.13.0

### Minor Changes

- feat: adds a session-scoped LOGINNAME system variable so drawings can expose the current login name, and fixes LibreDWG converter packaging so the wasm module is emitted beside the parser worker for reliable runtime loading

### Patch Changes

- Updated dependencies
  - @mlightcad/common@1.13.0
  - @mlightcad/geometry-engine@3.13.0
  - @mlightcad/graphic-interface@3.13.0

## 1.12.5

### Patch Changes

- feat: adds directBatchPrimitive for faster entity geometry batching, fixes OCS transforms for non-default extrusions so arcs and circles render correctly, and tolerates missing LibreDWG symbol and table names without throwing
- Updated dependencies
  - @mlightcad/common@1.12.5
  - @mlightcad/geometry-engine@3.12.5
  - @mlightcad/graphic-interface@3.12.5

## 1.12.4

### Patch Changes

- feat: speeds up drawing open by loading fonts on demand, skipping font work when no loader is set, streaming large-block font collection, batching font loads in parallel, and deferring mid-size block compaction
- Updated dependencies
  - @mlightcad/common@1.12.4
  - @mlightcad/geometry-engine@3.12.4
  - @mlightcad/graphic-interface@3.12.4

## 1.12.3

### Patch Changes

- feat: improve block rendering cache hits, trim font preload, and correctly apply ACIS body transforms to solid geometry
- Updated dependencies
  - @mlightcad/common@1.12.3
  - @mlightcad/geometry-engine@3.12.3
  - @mlightcad/graphic-interface@3.12.3

## 1.12.2

### Patch Changes

- feat: faster DWG/DXF parsing via zero-copy worker transfers and windowed UTF-8 decoding, plus private dwg-converter setup tooling
- Updated dependencies
  - @mlightcad/common@1.12.2
  - @mlightcad/geometry-engine@3.12.2
  - @mlightcad/graphic-interface@3.12.2

## 1.12.1

### Patch Changes

- feat: adds time-budgeted UI feedback, block-cache templates, MINSERT parameters, OLE2FRAME geometry, ByBlock ACI7, native DXF registration, and migrates GPL converters
- Updated dependencies
  - @mlightcad/common@1.12.1
  - @mlightcad/geometry-engine@3.12.1
  - @mlightcad/graphic-interface@3.12.1

## 1.12.0

### Minor Changes

- Fix xref import, add MIT DXF converter, attach ACDSDATA to 3DSOLIDs, and improve DXF open progress

### Patch Changes

- Updated dependencies
  - @mlightcad/common@1.12.0
  - @mlightcad/geometry-engine@3.12.0
  - @mlightcad/graphic-interface@3.12.0

## 1.11.3

### Patch Changes

- feat: support drawing thumbnails and viewport DCS-to-WCS mapping
- Updated dependencies
  - @mlightcad/common@1.11.3
  - @mlightcad/geometry-engine@3.11.3
  - @mlightcad/graphic-interface@3.11.3

## 1.11.2

### Patch Changes

- fix: draw ATTDEF per AutoCAD semantics and fix DXF flags
- Updated dependencies
  - @mlightcad/common@1.11.2
  - @mlightcad/geometry-engine@3.11.2
  - @mlightcad/graphic-interface@3.11.2

## 1.11.1

### Patch Changes

- feat: upgraded to Vite 6 & dxf-json 1.2.8, and improved data model by storing block PreviewIcons as bytes and fixed nested layer filter behavior
- Updated dependencies
  - @mlightcad/common@1.11.1
  - @mlightcad/geometry-engine@3.11.1
  - @mlightcad/graphic-interface@3.11.1

## 1.11.0

### Patch Changes

- feat: adds support for OLE frames and layer filters, improves image frame selection, assigns TEMP handles to unbound AcDbObjects, and refactors helper naming with consistent acdb/acge prefixes for better maintainability
- Updated dependencies
  - @mlightcad/common@1.11.0
  - @mlightcad/geometry-engine@3.11.0
  - @mlightcad/graphic-interface@3.11.0

## 1.10.7

### Patch Changes

- feat: added block cross-reference flags & unresolved detection, and improved data model flexibility by making the CLASSES conversion stage optional
- Updated dependencies
  - @mlightcad/common@1.10.7
  - @mlightcad/geometry-engine@3.10.7
  - @mlightcad/graphic-interface@3.10.7

## 1.10.6

### Patch Changes

- feat: improved DXF compatibility and data integrity with corrected group codes, CLASSES and SOLID export support, fixed proxy DXF codes, preserved SHAPE round-trip identity, and maintained circular arc endpoints when reversing loop edges
- Updated dependencies
  - @mlightcad/common@1.10.6
  - @mlightcad/geometry-engine@3.10.6
  - @mlightcad/graphic-interface@3.10.6

## 1.10.5

### Patch Changes

- feat: added a heuristic memory estimator for AcDbDatabase and fixed saved view restoration by correctly applying VPORT view target and twist, improving memory estimation and view consistency
- Updated dependencies
  - @mlightcad/common@1.10.5
  - @mlightcad/geometry-engine@3.10.5
  - @mlightcad/graphic-interface@3.10.5

## 1.10.4

### Patch Changes

- feat: sync latest upstream changes for ACIS SAB decoding, 3DSOLID wireframes, CI update, and FCF GDT/TOLERANCE improvements
- Updated dependencies
  - @mlightcad/common@1.10.4
  - @mlightcad/geometry-engine@3.10.4
  - @mlightcad/graphic-interface@3.10.4

## 1.10.3

### Patch Changes

- feat: add AcDbFcf and AcDb3dSolid
- Updated dependencies
  - @mlightcad/common@1.10.3
  - @mlightcad/geometry-engine@3.10.3
  - @mlightcad/graphic-interface@3.10.3

## 1.10.2

### Patch Changes

- feat: improved data model reliability with structured database error reporting, resilient font loading, accurate leader hook line rendering, and global handle registry to prevent cross-table handle collisions
- Updated dependencies
  - @mlightcad/common@1.10.2
  - @mlightcad/geometry-engine@3.10.2
  - @mlightcad/graphic-interface@3.10.2

## 1.10.1

### Patch Changes

- fix: improved AutoCAD compatibility by normalizing symbol table names and enhanced wide polyline fill rendering for self-overlapping paths
- Updated dependencies
  - @mlightcad/common@1.10.1
  - @mlightcad/geometry-engine@3.10.1
  - @mlightcad/graphic-interface@3.10.1

## 1.10.0

### Minor Changes

- feat: refactor symbol table storage with typed attributes, enforce write access controls, dispatch layerModified events, fix entityModified dispatch on commit, and resolve MLine grip issues for improved data integrity

### Patch Changes

- Updated dependencies
  - @mlightcad/common@1.10.0
  - @mlightcad/geometry-engine@3.10.0
  - @mlightcad/graphic-interface@3.10.0

## 1.9.14

### Patch Changes

- fix(data-model): correct transforms for dimensions, proxy entities, and block attributes
- Updated dependencies
  - @mlightcad/common@1.6.14
  - @mlightcad/geometry-engine@3.4.14
  - @mlightcad/graphic-interface@3.5.14

## 1.9.13

### Patch Changes

- feat(data-model): enhance grip editing with GRIPS sysvar and entity-specific grips
- Updated dependencies
  - @mlightcad/common@1.6.13
  - @mlightcad/geometry-engine@3.4.13
  - @mlightcad/graphic-interface@3.5.13

## 1.9.12

### Patch Changes

- feat(data-model,dxf-json-converter): add edit shortcuts and binary DXF parsing
- Updated dependencies
  - @mlightcad/common@1.6.12
  - @mlightcad/geometry-engine@3.4.12
  - @mlightcad/graphic-interface@3.5.12

## 1.9.11

### Patch Changes

- feat: implement database transaction manager with undo/redo
- Updated dependencies
  - @mlightcad/common@1.6.11
  - @mlightcad/geometry-engine@3.4.11
  - @mlightcad/graphic-interface@3.5.11

## 1.9.10

### Patch Changes

- feat: support reading AcDb2LineAngularDimension and add DWGNAME system variable
- Updated dependencies
  - @mlightcad/common@1.6.10
  - @mlightcad/geometry-engine@3.4.10
  - @mlightcad/graphic-interface@3.5.10

## 1.9.9

### Patch Changes

- feat: introduced grip point editing across entity types and unified DWG/DXF font collection through AcDbFontNameCollector for improved editing and font management consistency
- Updated dependencies
  - @mlightcad/common@1.6.9
  - @mlightcad/geometry-engine@3.4.9
  - @mlightcad/graphic-interface@3.5.9

## 1.9.8

### Patch Changes

- feat: improve SPLINE conversion with tolerant factory methods
- Updated dependencies
  - @mlightcad/common@1.6.8
  - @mlightcad/geometry-engine@3.4.8
  - @mlightcad/graphic-interface@3.5.8

## 1.9.7

### Patch Changes

- feat: improve LibreDWG converter with enhanced MLeader conversion and SHAPE entity support, and restore initial view from \*ACTIVE VPORT with added sanity checks for robustness
- Updated dependencies
  - @mlightcad/common@1.6.7
  - @mlightcad/geometry-engine@3.4.7
  - @mlightcad/graphic-interface@3.5.7

## 1.9.6

### Patch Changes

- feat: refactor AcGiContext into a class, fix SHAPE font resolution, and add STYLE table shape file support with draw-time database context handling
- Updated dependencies
  - @mlightcad/common@1.6.6
  - @mlightcad/geometry-engine@3.4.6
  - @mlightcad/graphic-interface@3.5.6

## 1.9.5

### Patch Changes

- feat: fix rendering and color resolution: resolve sub-entity RGB at draw time via AcGiContext and correctly compute ByBlock/ByLayer attribute colors from owning INSERT, improving consistency of block and entity display
- Updated dependencies
  - @mlightcad/common@1.6.5
  - @mlightcad/geometry-engine@3.4.5
  - @mlightcad/graphic-interface@3.5.5

## 1.9.4

### Patch Changes

- feat: upgrade libredwg-web to v0.7.4 to fix some issues on parsing dwg files
- Updated dependencies
  - @mlightcad/common@1.6.4
  - @mlightcad/geometry-engine@3.4.4
  - @mlightcad/graphic-interface@3.5.4

## 1.9.3

### Patch Changes

- feat: support proxy entity for dwg file
- Updated dependencies
  - @mlightcad/common@1.6.3
  - @mlightcad/geometry-engine@3.4.3
  - @mlightcad/graphic-interface@3.5.3

## 1.9.2

### Patch Changes

- feat: add AcDbProxyEntity with proxy graphic decoding
- Updated dependencies
  - @mlightcad/common@1.6.2
  - @mlightcad/geometry-engine@3.4.2
  - @mlightcad/graphic-interface@3.5.2

## 1.9.1

### Patch Changes

- fix(data-model): break circular deps via direct imports and add CJS bundle test (#106)
- Updated dependencies
  - @mlightcad/common@1.6.1
  - @mlightcad/geometry-engine@3.4.1
  - @mlightcad/graphic-interface@3.5.1

## 1.9.0

### Minor Changes

- feat: adds area support on curve, hatch, and geometry classes, extracts DXF conversion into the standalone @mlightcad/dxf-json-converter package, and documents GPL Web Worker isolation with example JSDoc

### Patch Changes

- Updated dependencies
  - @mlightcad/common@1.6.0
  - @mlightcad/geometry-engine@3.4.0
  - @mlightcad/graphic-interface@3.5.0

## 1.8.4

### Patch Changes

- feat: added drawNoPlotLayers policy for controlling no-plot layer visibility, fixed hatch pattern angle handling when explicit lines are defined, updated project license, and migrated npm publishing to Trusted Publishing via OIDC
- Updated dependencies
  - @mlightcad/common@1.5.4
  - @mlightcad/geometry-engine@3.3.4
  - @mlightcad/graphic-interface@3.4.4

## 1.8.3

### Patch Changes

- feat: geometricExtents for text, dimensions, table, and viewport; VPORT aspect ratio; case-insensitive VPORT lookup
- Updated dependencies
  - @mlightcad/common@1.5.3
  - @mlightcad/geometry-engine@3.3.3
  - @mlightcad/graphic-interface@3.4.3

## 1.8.2

### Patch Changes

- feat(data-model): add SHAPE entity support and honor DXF visibility in blocks
- Updated dependencies
  - @mlightcad/common@1.5.2
  - @mlightcad/geometry-engine@3.3.2
  - @mlightcad/graphic-interface@3.4.2

## 1.8.1

### Patch Changes

- feat: extend object snap support across entities and add ORTHOMODE, POLARMODE, POLARANG, and POLARADDANG system variables
- Updated dependencies
  - @mlightcad/common@1.5.1
  - @mlightcad/geometry-engine@3.3.1
  - @mlightcad/graphic-interface@3.4.1

## 1.8.0

### Minor Changes

- feat: replace WHITEBKCOLOR with MODELBKCOLOR and PAPERBKCOLOR

### Patch Changes

- Updated dependencies
  - @mlightcad/common@1.5.0
  - @mlightcad/geometry-engine@4.0.0
  - @mlightcad/graphic-interface@4.0.0

## 1.7.40

### Patch Changes

- fix: resolve text styles during progressive conversion and fix TRACE boundary order
- Updated dependencies
  - @mlightcad/common@1.4.40
  - @mlightcad/geometry-engine@3.2.40
  - @mlightcad/graphic-interface@3.3.40

## 1.7.39

### Patch Changes

- feat: add AcDbCurve::getOffsetCurves and centralize offset tolerance checks with AcGeTol
- Updated dependencies
  - @mlightcad/common@1.4.39
  - @mlightcad/geometry-engine@3.2.39
  - @mlightcad/graphic-interface@3.3.39

## 1.7.38

### Patch Changes

- fix: default layout manager factory survives production tree-shaking
- Updated dependencies
  - @mlightcad/common@1.4.38
  - @mlightcad/geometry-engine@3.2.38
  - @mlightcad/graphic-interface@3.3.38

## 1.7.37

### Patch Changes

- feat: improve tree-shaking with explicit ESM exports and add geometry snap helpers
- Updated dependencies
  - @mlightcad/common@1.4.37
  - @mlightcad/geometry-engine@3.2.37
  - @mlightcad/graphic-interface@3.3.37

## 1.7.36

### Patch Changes

- feat: add AcDbFormatter for AutoCAD-style length, point, and angle display
- Updated dependencies
  - @mlightcad/common@1.4.36
  - @mlightcad/geometry-engine@3.2.36
  - @mlightcad/graphic-interface@3.3.36

## 1.7.35

### Patch Changes

- feat: LUNITS/LUPREC/AUPREC, VPORT fallbacks, angbase/angdir; pnpm 10 + CI
- Updated dependencies
  - @mlightcad/common@1.4.35
  - @mlightcad/geometry-engine@3.2.35
  - @mlightcad/graphic-interface@3.3.35

## 1.7.34

### Patch Changes

- fix: build entity color via assignment to support AcDbHatch override
- Updated dependencies
  - @mlightcad/common@1.4.34
  - @mlightcad/geometry-engine@3.2.34
  - @mlightcad/graphic-interface@3.3.34

## 1.7.33

### Patch Changes

- fix: prefer anonymous table blocks when rendering AcDbTable
- Updated dependencies
  - @mlightcad/common@1.4.33
  - @mlightcad/geometry-engine@3.2.33
  - @mlightcad/graphic-interface@3.3.33

## 1.7.32

### Patch Changes

- feat: add SVG rendering support for hatch gradient previews and correct anchor for non-default TEXT/ATTRIB alignment
- Updated dependencies
  - @mlightcad/common@1.4.32
  - @mlightcad/geometry-engine@3.2.32
  - @mlightcad/graphic-interface@3.3.32

## 1.7.31

### Patch Changes

- feat: add hatch related system variables and fix SOLID hatch handling & preview rendering
- Updated dependencies
  - @mlightcad/common@1.4.31
  - @mlightcad/geometry-engine@3.2.31
  - @mlightcad/graphic-interface@3.3.31

## 1.7.30

### Patch Changes

- feat: add PAT parsing, predefined libraries, and SVG preview support
- Updated dependencies
  - @mlightcad/common@1.4.30
  - @mlightcad/geometry-engine@3.2.30
  - @mlightcad/graphic-interface@3.3.30

## 1.7.29

### Patch Changes

- feat: refine mline rendering
- Updated dependencies
  - @mlightcad/common@1.4.29
  - @mlightcad/geometry-engine@3.2.29
  - @mlightcad/graphic-interface@3.3.29

## 1.7.28

### Patch Changes

- feat: add mline and mleader supports
- Updated dependencies
  - @mlightcad/common@1.4.28
  - @mlightcad/geometry-engine@3.2.28
  - @mlightcad/graphic-interface@3.3.28

## 1.7.27

### Patch Changes

- fix: fix cad-viewer issue #243 and #183
- Updated dependencies
  - @mlightcad/common@1.4.27
  - @mlightcad/geometry-engine@3.2.27
  - @mlightcad/graphic-interface@3.3.27

## 1.7.26

### Patch Changes

- feat: add gradient hatch support
- Updated dependencies
  - @mlightcad/common@1.4.26
  - @mlightcad/geometry-engine@3.2.26
  - @mlightcad/graphic-interface@3.3.26

## 1.7.25

### Patch Changes

- feat: introduce explicit draw order and fix issues on closed wide LWPOLYLINE rendering and OCS arc/circle conversion
- Updated dependencies
  - @mlightcad/common@1.4.25
  - @mlightcad/geometry-engine@3.2.25
  - @mlightcad/graphic-interface@3.3.25

## 1.7.24

### Patch Changes

- fix: fix issues on dimension selection and snapping
- Updated dependencies
  - @mlightcad/common@1.4.24
  - @mlightcad/geometry-engine@3.2.24
  - @mlightcad/graphic-interface@3.3.24

## 1.7.23

### Patch Changes

- fix: fix block reference osnap resolution for transformed and nested entities and issue on color resolution for libredwg-converter
- Updated dependencies
  - @mlightcad/common@1.4.23
  - @mlightcad/geometry-engine@3.2.23
  - @mlightcad/graphic-interface@3.3.23

## 1.7.22

### Patch Changes

- feat: render wide LWPOLYLINE entities as filled geometry and add SVG linetype previews and demo rendering in example app
- Updated dependencies
  - @mlightcad/common@1.4.22
  - @mlightcad/geometry-engine@3.2.22
  - @mlightcad/graphic-interface@3.3.22

## 1.7.21

### Patch Changes

- feat: add CELTYPE support across database and DXF/DWG converters
- Updated dependencies
  - @mlightcad/common@1.4.21
  - @mlightcad/geometry-engine@3.2.21
  - @mlightcad/graphic-interface@3.3.21

## 1.7.20

### Patch Changes

- fix: fix issue #200 in cad-viewer
- Updated dependencies
  - @mlightcad/common@1.4.20
  - @mlightcad/geometry-engine@3.2.20
  - @mlightcad/graphic-interface@3.3.20

## 1.7.19

### Patch Changes

- feat: add clone method
- Updated dependencies
  - @mlightcad/common@1.4.19
  - @mlightcad/geometry-engine@3.2.19
  - @mlightcad/graphic-interface@3.3.19

## 1.7.18

### Patch Changes

- feat: improve text style fallback resolution and bump libredwg-web to 0.6.10
- Updated dependencies
  - @mlightcad/common@1.4.18
  - @mlightcad/geometry-engine@3.2.18
  - @mlightcad/graphic-interface@3.3.18

## 1.7.17

### Patch Changes

- feat: implement missing geometry/entity transforms and expand transform regression coverage
- Updated dependencies
  - @mlightcad/common@1.4.17
  - @mlightcad/geometry-engine@3.2.17
  - @mlightcad/graphic-interface@3.3.17

## 1.7.16

### Patch Changes

- feat(sysvars): add DYNMODE and DYNPROMPT system variables
- Updated dependencies
  - @mlightcad/common@1.4.16
  - @mlightcad/geometry-engine@3.2.16
  - @mlightcad/graphic-interface@3.3.16

## 1.7.15

### Patch Changes

- feat: improve geometry and optimize build configuration
- Updated dependencies
  - @mlightcad/common@1.4.15
  - @mlightcad/geometry-engine@3.2.15
  - @mlightcad/graphic-interface@3.3.15

## 1.7.14

### Patch Changes

- fix: improve DXF export functionality and refine AcDbSpline
- Updated dependencies
  - @mlightcad/common@1.4.14
  - @mlightcad/geometry-engine@3.2.14
  - @mlightcad/graphic-interface@3.3.14

## 1.7.13

### Patch Changes

- fix: fix #issue 150 in cad-viewer (#43)
- Updated dependencies
  - @mlightcad/common@1.4.13
  - @mlightcad/geometry-engine@3.2.13
  - @mlightcad/graphic-interface@3.3.13

## 1.7.12

### Patch Changes

- fix: upgrade dxf-json to fix bug #132 in cad-viewer repo
- Updated dependencies
  - @mlightcad/common@1.4.12
  - @mlightcad/geometry-engine@3.2.12
  - @mlightcad/graphic-interface@3.3.12

## 1.7.11

### Patch Changes

- fix issue on converting spline with fit points
- Updated dependencies
  - @mlightcad/common@1.4.11
  - @mlightcad/geometry-engine@3.2.11
  - @mlightcad/graphic-interface@3.3.11

## 1.7.10

### Patch Changes

- fix: fix bugs on building loops for hatch and revome dependency on verb-nurbs
- Updated dependencies
  - @mlightcad/common@1.4.10
  - @mlightcad/geometry-engine@3.2.10
  - @mlightcad/graphic-interface@3.3.10

## 1.7.9

### Patch Changes

- feat: improve DXF export
- Updated dependencies
  - @mlightcad/common@1.4.9
  - @mlightcad/geometry-engine@3.2.9
  - @mlightcad/graphic-interface@3.3.9

## 1.7.8

### Patch Changes

- fix: fix issue on reading dxf file caused by last release
- Updated dependencies
  - @mlightcad/common@1.4.8
  - @mlightcad/geometry-engine@3.2.8
  - @mlightcad/graphic-interface@3.3.8

## 1.7.7

### Patch Changes

- feat: add DXF export support
- Updated dependencies
  - @mlightcad/common@1.4.7
  - @mlightcad/geometry-engine@3.2.7
  - @mlightcad/graphic-interface@3.3.7

## 1.7.6

### Patch Changes

- feat: support changing foreground color
- Updated dependencies
  - @mlightcad/common@1.4.6
  - @mlightcad/geometry-engine@3.2.6
  - @mlightcad/graphic-interface@3.3.6

## 1.7.5

### Patch Changes

- chore: add system variables MEASUREMENTCOLOR, OSMODE, and TEXTCOLOR
- Updated dependencies
  - @mlightcad/common@1.4.5
  - @mlightcad/geometry-engine@3.2.5
  - @mlightcad/graphic-interface@3.3.5

## 1.7.4

### Patch Changes

- feat: add configurable parser worker timeout for drawing conversion and centralize database system variable names
- Updated dependencies
  - @mlightcad/common@1.4.4
  - @mlightcad/geometry-engine@3.2.4
  - @mlightcad/graphic-interface@3.3.4

## 1.7.3

### Patch Changes

- fix: fix issue 101
- Updated dependencies
  - @mlightcad/common@1.4.3
  - @mlightcad/geometry-engine@3.2.3
  - @mlightcad/graphic-interface@3.3.3

## 1.7.2

### Patch Changes

- feat(data-model): emit sysVarChanged only when sysvar value actually changes and add system variable 'LWDISPLAY'
- Updated dependencies
  - @mlightcad/common@1.4.2
  - @mlightcad/geometry-engine@3.2.2
  - @mlightcad/graphic-interface@3.3.2

## 1.7.1

### Patch Changes

- feat: set entity line weight and line type scale for newly created entity
- Updated dependencies
  - @mlightcad/common@1.4.1
  - @mlightcad/geometry-engine@3.2.1
  - @mlightcad/graphic-interface@3.3.1

## 1.7.0

### Patch Changes

- feat: support xdata and xrecord
- Updated dependencies
  - @mlightcad/common@1.3.8
  - @mlightcad/geometry-engine@3.1.11
  - @mlightcad/graphic-interface@3.2.8

## 1.6.10

### Patch Changes

- feat: respect value of system variables 'cecolor' and 'clayer' when creating one new entity
- Updated dependencies
  - @mlightcad/common@1.3.7
  - @mlightcad/geometry-engine@3.1.10
  - @mlightcad/graphic-interface@3.2.7

## 1.6.9

### Patch Changes

- feat: enhance polyline
- Updated dependencies
  - @mlightcad/common@1.3.6
  - @mlightcad/geometry-engine@3.1.9
  - @mlightcad/graphic-interface@3.2.6

## 1.6.8

### Patch Changes

- fix: fix issues 89 and 90 in cad-viewer repo
- Updated dependencies
  - @mlightcad/common@1.3.5
  - @mlightcad/geometry-engine@3.1.8
  - @mlightcad/graphic-interface@3.2.5

## 1.6.7

### Patch Changes

- feat: support ATTDEF ATTRIB entities when reading DXF file
- Updated dependencies
  - @mlightcad/common@1.3.4
  - @mlightcad/geometry-engine@3.1.7
  - @mlightcad/graphic-interface@3.2.4

## 1.6.6

### Patch Changes

- feat: support ATTDEF and ATTRIB entities
- Updated dependencies
  - @mlightcad/common@1.3.3
  - @mlightcad/geometry-engine@3.1.6
  - @mlightcad/graphic-interface@3.2.3

## 1.6.5

### Patch Changes

- Updated dependencies
  - @mlightcad/common@1.3.2
  - @mlightcad/geometry-engine@3.1.5
  - @mlightcad/graphic-interface@3.2.2

## 1.6.4

### Patch Changes

- feat: modify type of workerUrl to string | URL

## 1.6.3

### Patch Changes

- fix: fix bug on converting entities in paper space

## 1.6.2

### Patch Changes

- feat: set ltscale and celtscale value in AcDbDatabase when parsing dwg/dxf file

## 1.6.1

### Patch Changes

- feat: update file type handling to support custom converter types
- Updated dependencies
  - @mlightcad/common@1.3.1
  - @mlightcad/geometry-engine@3.1.4
  - @mlightcad/graphic-interface@3.2.1

## 1.6.0

### Minor Changes

- fix: fix regression bug on handling normal in insert and dimension entities resulted by commit d5a9966

### Patch Changes

- Updated dependencies
  - @mlightcad/graphic-interface@3.2.0

## 1.5.5

### Patch Changes

- feat: add some utility methods for AcDbOsnapMode

## 1.5.4

### Patch Changes

- feat: refiine osnap logic of insert entity

## 1.5.3

### Patch Changes

- feat: add property 'properties' for entities AcDb2dPolyline, AcDb3dPolyline, and AcDbPolyline
- Updated dependencies
  - @mlightcad/geometry-engine@3.1.3
  - @mlightcad/graphic-interface@3.1.4

## 1.5.2

### Patch Changes

- feat: support erasing entities

## 1.5.1

### Patch Changes

- fix: fix issue 38 in repo cad-viewer
- Updated dependencies
  - @mlightcad/geometry-engine@3.1.2
  - @mlightcad/graphic-interface@3.1.3

## 1.5.0

### Minor Changes

- feat: rename mehtod 'draw' to 'subWorldDraw' to keep consistent with AutoCAD ObjectARX API

## 1.4.2

### Patch Changes

- feat: refine entity osnap and properties
- Updated dependencies
  - @mlightcad/geometry-engine@3.1.1
  - @mlightcad/graphic-interface@3.1.2

## 1.4.1

### Patch Changes

- feat: refine class related to line weight
- Updated dependencies
  - @mlightcad/graphic-interface@3.1.1

## 1.4.0

### Patch Changes

- feat: modify common, geometry-engine, and graphic-interface as dependencies of package data-model
- Updated dependencies
  - @mlightcad/common@1.2.8
  - @mlightcad/geometry-engine@3.0.10
  - @mlightcad/graphic-interface@3.0.13

## 1.3.18

### Patch Changes

- feat: add class AcCmTransparency

## 1.3.17

### Patch Changes

- feat: support changing layer color

## 1.3.16

### Patch Changes

- feat: add system variable manager

## 1.3.15

### Patch Changes

- feat: refine snap related api

## 1.3.14

### Patch Changes

- feat: refine logic to convert layout again

## 1.3.13

### Patch Changes

- feat: refine logic to convert layout

## 1.3.12

### Patch Changes

- feat: add basePoint for renderer and renderable entity

## 1.3.11

### Patch Changes

- feat: add method 'properties' for more entities

## 1.3.10

### Patch Changes

- fix: fix bug on getting file extension from url when it contains query parameters

## 1.3.9

### Patch Changes

- feat: add approach to show properties of one entity

## 1.3.8

### Patch Changes

- feat: remove using enum DwgSmoothType in order to not bundle libredwg-web in libredwg-converter

## 1.3.7

### Patch Changes

- feat: upgrade libredwg-web to fix bug on converting polyline2d and polyline3d entities

## 1.3.6

### Patch Changes

- feat: add missed property dimBlockPosition for class AcDbDimension

## 1.3.5

### Patch Changes

- feat: refine logic to convert POLYLINE entity in dxf/dwg

## 1.3.4

### Patch Changes

- fix: bump version again because the wrong package was published in npm registry

## 1.3.3

### Patch Changes

- feat: support interruptting the entire workflow if one task throw one exception

## 1.3.2

### Patch Changes

- fix: fix one error on dwg version name

## 1.3.1

### Patch Changes

- feat: add api to support redrawing the database

## 1.3.0

### Minor Changes

- feat: support parsing dxf file with gbk encoding

## 1.2.25

### Patch Changes

- feat: change font type values in AcDbFontInfo

## 1.2.24

### Patch Changes

- fix: fix bug that failed to convert one entity will result in the whole conversion interruptted

## 1.2.23

### Patch Changes

- feat: support displaying 3dface entity in dwg file

## 1.2.22

### Patch Changes

- feat: support 3dface entity

## 1.2.21

### Patch Changes

- feat: refine logic to set the extents of drawing database

## 1.2.20

### Patch Changes

- feat: add method createDefaultData in class AcDbDatabase

## 1.2.19

### Patch Changes

- feat: support returning statistics of parsing task

## 1.2.18

### Patch Changes

- fix: fix bug on parsing color

## 1.2.17

### Patch Changes

- feat: upgrade package dxf-json

## 1.2.16

### Patch Changes

- feat: upgrade version of lbredwg-web to fix type of clipping boundary path of wipeout entity

## 1.2.15

### Patch Changes

- feat: adjust dependencies of libreddwg-converter

## 1.2.14

### Patch Changes

- feat: upgrade version of libredwg-web to support wipeout entity

## 1.2.13

### Patch Changes

- feat: attach entity info after created one 'group' grpahic interface entity

## 1.2.12

### Patch Changes

- feat: add one flag to delay creating one rendered entity in function AcDbEntity.draw

## 1.2.11

### Patch Changes

- feat: attach entity info (such as objectId, layerName and etc.) in rendering cache entities

## 1.2.8

### Patch Changes

- feat: destory parser web worker once parsing finished

## 1.2.7

### Patch Changes

- feat: support batch append for entities

## 1.2.6

### Patch Changes

- feat: add property layoutId for class AcDbBlockTableRecord and set property blockTableRecordId value of AcDbLayout correctly when converting DXF/DWG

## 1.2.5

### Patch Changes

- feat: enable web worker for libredwg-converter

## 1.2.4

### Patch Changes

- feat: enable web worker for dxf parser

## 1.2.3

### Patch Changes

- feat: pass error in AcDbConversionProgressCallback if one error occurs when opening one file

## 1.2.2

### Patch Changes

- feat: add properties 'extmin' and 'extmax' for class AcDbDatabase

## 1.2.1

### Patch Changes

- feat: use static string to define entity type because constructor name will be changed by building tool

## 1.2.0

### Minor Changes

- fix: upgrade libredwg-web to fix bugs on getting layer name and line type name again

## 1.1.8

### Patch Changes

- fix: normalizes the name of a block table record and use verb-nurbs-web to implement spline

## 1.1.7

### Patch Changes

- feat: regularize block space name and paper space name

## 1.1.6

### Patch Changes

- feat: add parameter 'degree' for classes AcDbSpline and AcGeSpline3d

## 1.1.5

### Patch Changes

- fix: fix issue that AcDbBatchProcessing.processChunk doesn't wait for all chunks processed and then return

## 1.1.4

### Patch Changes

- feat: add 'FETCH_FILE' stage in AcDbDatabase.events.openProgress event

## 1.1.3

### Patch Changes

- refine methods to open database and refine typedocs of packages 'common' and 'data-model'

## 1.1.2

### Patch Changes

- add repo url in package.json

## 1.1.1

### Patch Changes

- Use CatmullRomCurve3 in three.js to create one closed spline

## 1.1.0

### Minor Changes

- refine constructor of spline related class to add one new parameter 'closed'

## 1.0.7

### Patch Changes

- fix: support 'closed' property in class AcGeSpline3d

## 1.0.6

### Patch Changes

- Updated dependencies
  - @mlightcad/geometry-engine@1.0.4
  - @mlightcad/graphic-interface@1.0.4

## 1.0.5

### Patch Changes

- bundle common, geometry-engine, and graphic-interface into data-model and remove dependency on lodash-es
- Updated dependencies
  - @mlightcad/geometry-engine@1.0.3
  - @mlightcad/common@1.0.3
  - @mlightcad/graphic-interface@1.0.3

## 1.0.4

### Patch Changes

- add readme for all of packages and remove dependencies on verb-nurbs-web
- Updated dependencies
  - @mlightcad/geometry-engine@1.0.2
  - @mlightcad/common@1.0.2
  - @mlightcad/graphic-interface@1.0.2
