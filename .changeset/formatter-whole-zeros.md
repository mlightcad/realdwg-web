---
'@mlightcad/data-model': patch
---

Keep the zeros of whole numbers when lengths and angles are formatted with precision 0, so 100.3 is shown as 100 instead of 1, and stop showing -0 for negative values that round to zero.
