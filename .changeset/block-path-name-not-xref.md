---
'@mlightcad/data-model': patch
---

Stop turning ordinary DXF blocks into xrefs when BLOCK group code 1 is set. Without the xref bits of group code 70, only an empty, non-anonymous, non-layout block whose group code 1 is a .dwg or .dxf path is treated as an xref.
