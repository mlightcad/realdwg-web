---
'@mlightcad/data-model': patch
---

DXF entities without a linetype (group 6), linetype scale (48) or lineweight (370) are now read as ByLayer, 1 and ByLayer instead of taking $CELTYPE, $CELTSCALE and $CELWEIGHT, which are meant for new entities.
