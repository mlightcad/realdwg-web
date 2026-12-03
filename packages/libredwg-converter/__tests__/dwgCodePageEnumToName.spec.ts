import { acdbResolveDwgCodePage } from '@mlightcad/data-model'

import { acdbDwgCodePageEnumToName } from '../src/dwgCodePageEnumToName'

/** Mirrors LibreDWG `DwgCodePage` reverse names used by `dwg_get_codepage`. */
const DWG_CODE_PAGE_NAMES: Record<number, string> = {
  0: 'CP_UTF8',
  1: 'CP_US_ASCII',
  2: 'CP_ISO_8859_1',
  3: 'CP_ISO_8859_2',
  4: 'CP_ISO_8859_3',
  5: 'CP_ISO_8859_4',
  6: 'CP_ISO_8859_5',
  7: 'CP_ISO_8859_6',
  8: 'CP_ISO_8859_7',
  9: 'CP_ISO_8859_8',
  10: 'CP_ISO_8859_9',
  11: 'CP_CP437',
  12: 'CP_CP850',
  13: 'CP_CP852',
  14: 'CP_CP855',
  15: 'CP_CP857',
  16: 'CP_CP860',
  17: 'CP_CP861',
  18: 'CP_CP863',
  19: 'CP_CP864',
  20: 'CP_CP865',
  21: 'CP_CP869',
  22: 'CP_CP932',
  23: 'CP_MACINTOSH',
  24: 'CP_BIG5',
  25: 'CP_CP949',
  26: 'CP_JOHAB',
  27: 'CP_CP866',
  28: 'CP_ANSI_1250',
  29: 'CP_ANSI_1251',
  30: 'CP_ANSI_1252',
  31: 'CP_GB2312',
  32: 'CP_ANSI_1253',
  33: 'CP_ANSI_1254',
  34: 'CP_ANSI_1255',
  35: 'CP_ANSI_1256',
  36: 'CP_ANSI_1257',
  37: 'CP_ANSI_874',
  38: 'CP_ANSI_932',
  39: 'CP_ANSI_936',
  40: 'CP_ANSI_949',
  41: 'CP_ANSI_950',
  42: 'CP_ANSI_1361',
  43: 'CP_UTF16',
  44: 'CP_ANSI_1258',
  255: 'CP_UNDEFINED'
}

describe('acdbDwgCodePageEnumToName', () => {
  it('maps common LibreDWG code pages to $DWGCODEPAGE spellings', () => {
    expect(acdbDwgCodePageEnumToName(0, DWG_CODE_PAGE_NAMES[0])).toBe('UTF-8')
    expect(acdbDwgCodePageEnumToName(1, DWG_CODE_PAGE_NAMES[1])).toBe(
      'US_ASCII'
    )
    expect(acdbDwgCodePageEnumToName(30, DWG_CODE_PAGE_NAMES[30])).toBe(
      'ANSI_1252'
    )
    expect(acdbDwgCodePageEnumToName(29, DWG_CODE_PAGE_NAMES[29])).toBe(
      'ANSI_1251'
    )
    expect(acdbDwgCodePageEnumToName(39, DWG_CODE_PAGE_NAMES[39])).toBe(
      'ANSI_936'
    )
    expect(acdbDwgCodePageEnumToName(31, DWG_CODE_PAGE_NAMES[31])).toBe(
      'GB2312'
    )
    expect(acdbDwgCodePageEnumToName(27, DWG_CODE_PAGE_NAMES[27])).toBe('CP866')
    expect(acdbDwgCodePageEnumToName(6, DWG_CODE_PAGE_NAMES[6])).toBe(
      'ISO_8859_5'
    )
    expect(acdbDwgCodePageEnumToName(43, DWG_CODE_PAGE_NAMES[43])).toBe(
      'UTF-16'
    )
  })

  it('skips undefined / unknown values', () => {
    expect(
      acdbDwgCodePageEnumToName(255, DWG_CODE_PAGE_NAMES[255])
    ).toBeUndefined()
    expect(acdbDwgCodePageEnumToName(-1, undefined)).toBeUndefined()
    expect(acdbDwgCodePageEnumToName(30, 'ANSI_1252')).toBeUndefined()
  })

  it('emits names that acdbResolveDwgCodePage accepts for every defined enum', () => {
    for (const [key, enumName] of Object.entries(DWG_CODE_PAGE_NAMES)) {
      const value = Number(key)
      if (value === 255) continue
      const name = acdbDwgCodePageEnumToName(value, enumName)
      expect(name).toBeTruthy()
      expect(acdbResolveDwgCodePage(name)).not.toBeNull()
    }
  })
})
