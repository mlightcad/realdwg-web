---
'@mlightcad/data-model': patch
---

Read the extrusion direction, linetype scale, visibility, lineweight, transparency and paper-space flag of old-style DXF POLYLINE entities. A POLYLINE without a color group is now ByLayer instead of taking $CECOLOR, like other entities.
