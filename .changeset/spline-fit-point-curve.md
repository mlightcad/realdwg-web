---
'@mlightcad/geometry-engine': patch
'@mlightcad/data-model': patch
---

Build an open cubic SPLINE defined by fit points as AutoCAD does: chord length knots at the fit points, tangents of unit speed and natural ends where a tangent is missing. Two or three fit points are enough, and repeated fit points no longer drop the spline. Adds `AcGeNurbsCurve.byFitPoints`.
