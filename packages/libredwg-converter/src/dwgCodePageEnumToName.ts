/** LibreDWG `DwgCodePage.CP_UNDEFINED`. */
const DWG_CODE_PAGE_UNDEFINED = 255

/**
 * Map a LibreDWG `DwgCodePage` enum value to a `$DWGCODEPAGE` spelling
 * understood by `acdbResolveDwgCodePage` / `AcDbCodePage`.
 *
 * LibreDWG reverse names are `CP_*` (e.g. `CP_ANSI_1252`); AutoCAD/DXF drop
 * the prefix (`ANSI_1252`). `UTF-8` / `UTF-16` keep their hyphenated forms.
 *
 * @param codepage - Numeric `DwgCodePage` value from `dwg_get_codepage`.
 * @param enumName - Reverse enum label (`DwgCodePage[codepage]`), e.g. `CP_ANSI_1252`.
 */
export function acdbDwgCodePageEnumToName(
  codepage: number,
  enumName: string | undefined
): string | undefined {
  if (codepage === DWG_CODE_PAGE_UNDEFINED) return undefined
  if (typeof enumName !== 'string' || !enumName.startsWith('CP_')) {
    return undefined
  }
  const bare = enumName.slice(3)
  if (bare === 'UTF8') return 'UTF-8'
  if (bare === 'UTF16') return 'UTF-16'
  return bare
}
