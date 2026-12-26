---
'@mlightcad/geometry-engine': patch
'@mlightcad/data-model': patch
---

Offset semicircle and major arc segments of polylines to the same side as the rest of the path, and take bulge arcs into account when LWPOLYLINE picks the offset side at a point.
