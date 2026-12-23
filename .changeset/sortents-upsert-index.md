---
'@mlightcad/data-model': patch
---

fix(data-model): index `AcDbSortentsTable` entries by entity ID so drawings with very large draw-order tables no longer stall while opening
