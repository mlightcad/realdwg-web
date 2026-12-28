---
'@mlightcad/data-model': patch
---

Write the empty value of `$UCSBASE` and `$UCSNAME` to DXF, as AutoCAD does. Without it, ezdxf could not open any DXF file written by `dxfOut`. Omit `$UCSBASE` before AutoCAD 2000 (AC1015), matching AutoCAD.
