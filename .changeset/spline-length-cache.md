---
'@mlightcad/geometry-engine': patch
---

`AcGeNurbsCurve` now remembers its length instead of integrating it on every call. `AcDbSpline.getPointAtParam`, `getDistAtParam` and the operations that call them in a loop, such as path arrays, are faster on splines.
