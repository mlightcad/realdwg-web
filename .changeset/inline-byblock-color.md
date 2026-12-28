---
'@mlightcad/graphic-interface': patch
'@mlightcad/data-model': patch
---

Pass the color of the block reference to renderers as `AcGiSubEntityTraits.byBlockColor`, for text with an inline ByBlock color (`\C0`), and keep the templates of blocks with such text apart per color. Resolve ByLayer multileader block content colors against the effective layer.
