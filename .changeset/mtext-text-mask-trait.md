---
'@mlightcad/graphic-interface': patch
'@mlightcad/data-model': patch
---

Mark the MTEXT background mask with the new `AcGiSubEntityTraits.isTextMask` trait, whether it uses the drawing background colour or a fill colour, so renderers can keep the mask in its colour when the text is selected, as AutoCAD does.
