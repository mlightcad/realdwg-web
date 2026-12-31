---
'@mlightcad/libredwg-converter': patch
---

Read XCLIPFRAME of DWG files from the header (R2004 and later). Find AcDbVariableDictionary also when it has no CANNOSCALE, so that its variables are read and exported to DXF. Upgrade libredwg-web to 0.10.5 so DWG DICTIONARYVAR values such as CANNOSCALE and XCLIPFRAME are imported.
