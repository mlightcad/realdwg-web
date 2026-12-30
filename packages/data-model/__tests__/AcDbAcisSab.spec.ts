import {
  AcDbAcisSabTag,
  acdbIsAcisSabDataEndMarker,
  acdbParseAcisSab
} from '../src/acis/AcDbAcisSab.js'

const ascii = (s: string): number[] => [...s].map(c => c.charCodeAt(0))
const zeros = (n: number): number[] => new Array<number>(n).fill(0)
const int32 = (n: number): number[] => {
  const b = new Uint8Array(4)
  new DataView(b.buffer).setInt32(0, n, true)
  return [...b]
}
const entity = (s: string): number[] => [
  AcDbAcisSabTag.EntityType,
  s.length,
  ...ascii(s)
]
const str = (s: string): number[] => [AcDbAcisSabTag.Str, s.length, ...ascii(s)]
/** ezdxf-style terminator: the marker name is split into ENTITY_TYPE_EX parts. */
const splitEntity = (s: string): number[] => {
  const parts = s.split('-')
  const out: number[] = []
  parts.forEach((p, i) => {
    out.push(
      i === parts.length - 1
        ? AcDbAcisSabTag.EntityType
        : AcDbAcisSabTag.EntityTypeEx,
      p.length,
      ...ascii(p)
    )
  })
  return out
}

/** Minimal SAB header: signature, 4 int32 fields, 3 string tags, 3 doubles. */
const header = (): number[] => [
  ...ascii('ACIS BinaryFile'),
  ...int32(700),
  ...int32(0),
  ...int32(0),
  ...int32(0),
  ...str(''),
  ...str(''),
  ...str(''),
  AcDbAcisSabTag.Double,
  ...zeros(8),
  AcDbAcisSabTag.Double,
  ...zeros(8),
  AcDbAcisSabTag.Double,
  ...zeros(8)
]

const sab = (...parts: number[][]): Uint8Array =>
  new Uint8Array(parts.reduce<number[]>((acc, p) => acc.concat(p), header()))

const body = [...entity('body'), AcDbAcisSabTag.RecordEnd]
/** 22 bytes of an unknown tag, as appended by some DWG writers. */
const trailing = (): number[] => new Array<number>(22).fill(0xc5)

const withTrailing = (data: Uint8Array): Uint8Array =>
  new Uint8Array([...data, ...trailing()])

describe('acdbParseAcisSab', () => {
  it('parses a baseline stream and stops at End-of-ACIS-data', () => {
    const { records } = acdbParseAcisSab(sab(body, entity('End-of-ACIS-data')))
    expect(records.map(r => r.type)).toEqual(['body', 'End-of-ACIS-data'])
  })

  // Regression for mlightcad/mlightcad#1158: a REGION disappeared because the
  // parser tried to decode bytes appended after the top-level end marker.
  it('ignores trailing bytes after End-of-ACIS-data', () => {
    const baseline = sab(body, entity('End-of-ACIS-data'))
    expect(acdbParseAcisSab(withTrailing(baseline))).toEqual(
      acdbParseAcisSab(baseline)
    )
  })

  it('ignores trailing bytes after End-of-ASM-data', () => {
    const baseline = sab(body, entity('End-of-ASM-data'))
    expect(acdbParseAcisSab(withTrailing(baseline))).toEqual(
      acdbParseAcisSab(baseline)
    )
    expect(
      acdbParseAcisSab(withTrailing(baseline)).records.map(r => r.type)
    ).toEqual(['body', 'End-of-ASM-data'])
  })

  it('stops when the marker name is split into ENTITY_TYPE_EX parts', () => {
    const data = sab(body, splitEntity('End-of-ACIS-data'), trailing())
    expect(acdbParseAcisSab(data).records.map(r => r.type)).toEqual([
      'body',
      'End-of-ACIS-data'
    ])
  })

  // ACIS SAT/SAB spec: with history save/restore enabled, the active-model
  // entities are followed by `Begin-of-ACIS-History-data`, then the history
  // (rollback) entities, then the end markers. AutoCAD and ezdxf stop reading
  // at the begin marker, so history records never shift pointer indices.
  it('stops at Begin-of-ACIS-History-data and ignores the history section', () => {
    const data = sab(
      body,
      splitEntity('Begin-of-ACIS-History-data'),
      [...entity('body'), AcDbAcisSabTag.RecordEnd],
      entity('End-of-ACIS-data'),
      trailing()
    )
    expect(acdbParseAcisSab(data).records.map(r => r.type)).toEqual([
      'body',
      'Begin-of-ACIS-History-data'
    ])
  })

  it('ignores trailing bytes after Begin-of-ACIS-History-data', () => {
    const baseline = sab(body, entity('Begin-of-ACIS-History-data'))
    expect(acdbParseAcisSab(withTrailing(baseline))).toEqual(
      acdbParseAcisSab(baseline)
    )
  })

  it('classifies the history-start marker as a data-end marker', () => {
    expect(acdbIsAcisSabDataEndMarker('Begin-of-ACIS-History-data')).toBe(true)
    expect(acdbIsAcisSabDataEndMarker('End-of-ACIS-data')).toBe(true)
    expect(acdbIsAcisSabDataEndMarker('body')).toBe(false)
  })

  it('still rejects an unknown tag in an ordinary record', () => {
    expect(() => acdbParseAcisSab(sab([...entity('body'), 0xc5]))).toThrow(
      /unknown tag/
    )
    expect(() => acdbParseAcisSab(sab(body, [0xc5]))).toThrow(/unknown tag/)
  })

  it('throws on premature end of data in an ordinary record', () => {
    expect(() => acdbParseAcisSab(sab(entity('body')))).toThrow(
      /premature end of data/
    )
  })

  it('does not terminate on a string whose value is a data-end marker', () => {
    const data = sab(
      [...entity('body'), ...str('End-of-ACIS-data'), AcDbAcisSabTag.RecordEnd],
      entity('End-of-ACIS-data'),
      trailing()
    )
    const { records } = acdbParseAcisSab(data)
    expect(records.map(r => r.type)).toEqual(['body', 'End-of-ACIS-data'])
    expect(
      records[0]!.tokens.some(
        t => t.tag === AcDbAcisSabTag.Str && t.value === 'End-of-ACIS-data'
      )
    ).toBe(true)
  })

  it('does not terminate on a nested end-marker entity type in a subtype', () => {
    const data = sab(
      [
        ...entity('body'),
        AcDbAcisSabTag.SubtypeStart,
        ...entity('End-of-ACIS-data'),
        AcDbAcisSabTag.SubtypeEnd,
        AcDbAcisSabTag.RecordEnd
      ],
      entity('End-of-ACIS-data'),
      trailing()
    )
    const { records } = acdbParseAcisSab(data)
    expect(records.map(r => r.type)).toEqual(['body', 'End-of-ACIS-data'])
    expect(
      records[0]!.tokens.some(
        t =>
          t.tag === AcDbAcisSabTag.EntityType && t.value === 'End-of-ACIS-data'
      )
    ).toBe(true)
  })
})
