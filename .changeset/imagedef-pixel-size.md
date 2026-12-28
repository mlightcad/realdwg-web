---
'@mlightcad/data-model': patch
'@mlightcad/libredwg-converter': patch
---

Read and write the pixel size of image definitions as DXF groups 11/21, as AutoCAD does, instead of 11/12. The height of a pixel was lost when a drawing was read, and ezdxf could not open a saved drawing that has an image. Preserve image definition sizes, loaded state, and resolution units when converting DWG files, and write empty image file names as AutoCAD does.
