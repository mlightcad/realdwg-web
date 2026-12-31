---
'@mlightcad/data-model': patch
---

Keep a dictionary of the drawing apart from a root dictionary of the new database that has the same handle by chance. A clipped INSERT could lose its clip, `ACAD_PLOTSTYLENAME` lost its default entry in DXF export, and some drawings could not be exported.
