---
'@mlightcad/data-model': patch
---

Draw TOLERANCE (feature control frame) entities whose effective DIMSCALE is 0. `AcDbFcf.textHeight` multiplied DIMTXT by the raw DIMSCALE, so frames carrying the `DSTYLE` override `DIMSCALE = 0` that AutoCAD writes for annotative tolerances collapsed to zero size and disappeared. The text height now uses the same scale as dimensions: the matched annotation scale for annotative frames, otherwise DIMSCALE with 0 falling back to 1
