---
'@mlightcad/data-model': patch
---

Complete paper-space layouts that were saved as empty shells, the way AutoCAD does on first activation. A layout with no paper size and no entities now gets the Model layout's paper (or Letter / ISO A4 by MEASUREMENT) and a viewport zoomed to the model extents after `AcDbDatabase.read`, so viewers and PDF/HTML export no longer show a blank or white sheet. Adds `acdbInitializeBlankLayouts` and `acdbResolveLayoutPrintableArea`
