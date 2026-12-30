---
'@mlightcad/data-model': patch
---

Stop SAB parsing at a top-level data-end marker and ignore trailing bytes, so a REGION with padding after the end marker is no longer dropped. Also stop at `Begin-of-ACIS-History-data` (as AutoCAD and ezdxf do) so history/rollback records never enter the active-model record list, and use a single shared marker definition across the SAB readers and writers.
