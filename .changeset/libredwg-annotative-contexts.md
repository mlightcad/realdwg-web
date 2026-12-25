---
'@mlightcad/libredwg-converter': patch
---

Upgrade `@mlightcad/libredwg-web` to 0.10.1 and read the annotative object context data and SCALE objects it exports, using its typed definitions. TOLERANCE contexts are stored in `objectContextData`, and MTEXT, TEXT, INSERT and aligned dimension contexts are read under libredwg-web's field names (`attachmentPoint`, `xAxisDirection`, `rectWidth`/`rectHeight`, `insertionPoint`, `scaleFactor`, `textPosition`, `dimensionLinePoint`). Dimension contexts resolve their per-scale `*D` block from `blockHandle`, so annotative entities pick their own annotation scale instead of relying on the per-dimstyle fallback
