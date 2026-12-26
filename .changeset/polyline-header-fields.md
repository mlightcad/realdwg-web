---
'@mlightcad/data-model': patch
---

Read the extrusion direction, linetype scale, visibility, lineweight, transparency, paper-space flag, shadow mode, material and plot style of old-style DXF POLYLINE entities. A POLYLINE without a color group is now ByLayer instead of taking $CECOLOR, like other entities.
