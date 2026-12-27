import {
  acdbDecodeLibreDwgMTextBackgroundFillColor,
  acdbLibreDwgSplineDwgFlag,
  acdbLibreDwgSplineDxfFlag
} from '../src/mapLibreDwgConvertEx'

describe('acdbLibreDwgSplineDwgFlag', () => {
  it('emits commercial flags=8 for an open fit-point spline', () => {
    expect(
      acdbLibreDwgSplineDwgFlag({
        flag: 1064,
        splineflags: 9,
        knotparam: 0,
        scenario: 2,
        closed_b: 0
      })
    ).toBe(8)
  })

  it('keeps a fit-point spline open even when splineflags has the closed bit', () => {
    expect(
      acdbLibreDwgSplineDwgFlag({
        flag: 1064,
        splineflags: 13,
        knotparam: 0,
        scenario: 2,
        closed_b: 0
      })
    ).toBe(8)
  })

  it('emits flags=9 for a closed control-point spline', () => {
    expect(
      acdbLibreDwgSplineDwgFlag({
        flag: 9,
        splineflags: 0,
        knotparam: 15,
        scenario: 1,
        closed_b: 1,
        periodic: 0,
        rational: 0,
        weighted: 0
      })
    ).toBe(9)
  })

  it('emits flags=8 for an open control-point spline', () => {
    expect(
      acdbLibreDwgSplineDwgFlag({
        flag: 8,
        splineflags: 0,
        knotparam: 15,
        scenario: 1,
        closed_b: 0
      })
    ).toBe(8)
  })

  it('encodes rational, periodic, and weight bits like commercial parseSpline', () => {
    expect(
      acdbLibreDwgSplineDwgFlag({
        scenario: 1,
        closed_b: 1,
        periodic: 1,
        rational: 1,
        weighted: 1
      })
    ).toBe(8 | 4 | 1 | 2 | 0x10)
  })

  it('lets knotparam 15 override a fit-method splineflags bit', () => {
    expect(
      acdbLibreDwgSplineDwgFlag({
        splineflags: 1,
        knotparam: 15,
        scenario: 2,
        closed_b: 0
      })
    ).toBe(8)
  })

  it('does not treat a missing closed_b as closed', () => {
    expect(
      acdbLibreDwgSplineDwgFlag({
        scenario: 1,
        splineflags: 0
      }) & 1
    ).toBe(0)
  })
})

describe('acdbLibreDwgSplineDxfFlag', () => {
  it('does not treat a fit-point splineflags value of 9 as closed', () => {
    expect(
      acdbLibreDwgSplineDxfFlag({
        flag: 1064,
        splineflags: 9,
        scenario: 2,
        closed_b: 0
      }) & 1
    ).toBe(0)
  })

  it('keeps a closed control-point spline closed when splineflags is 0', () => {
    expect(
      acdbLibreDwgSplineDxfFlag({
        flag: 9,
        splineflags: 0,
        scenario: 1,
        closed_b: 1
      }) & 1
    ).toBe(1)
  })

  it('preserves the DXF SqrtChord bit', () => {
    expect(
      acdbLibreDwgSplineDxfFlag({
        flag: 2056,
        splineflags: 0,
        scenario: 1,
        closed_b: 0
      })
    ).toBe(2056)
  })

  it('does not treat a missing closed_b as closed', () => {
    expect(
      acdbLibreDwgSplineDxfFlag({
        flag: 8,
        splineflags: 0,
        scenario: 1
      }) & 1
    ).toBe(0)
  })
})

describe('acdbDecodeLibreDwgMTextBackgroundFillColor', () => {
  it('keeps true-colour masks whose CMC index is 256', () => {
    expect(
      acdbDecodeLibreDwgMTextBackgroundFillColor({
        index: 256,
        rgb: 0xc2f6bafc,
        method: 0xc2
      })
    ).toBe(0xf6bafc)
  })

  it('prefers ACI for method 0xC2 when the palette index is usable', () => {
    expect(
      acdbDecodeLibreDwgMTextBackgroundFillColor({
        index: 1,
        rgb: 0xc2ff0000,
        method: 0xc2
      })
    ).toBe(1)
  })

  it('stores method 0xC3 true colour as RGB even when a palette index exists', () => {
    expect(
      acdbDecodeLibreDwgMTextBackgroundFillColor({
        index: 1,
        rgb: 0xc3ff0000,
        method: 0xc3
      })
    ).toBe(0xff0000)
  })

  it('returns ACI for compact ByACI masks', () => {
    expect(
      acdbDecodeLibreDwgMTextBackgroundFillColor({
        index: 6,
        rgb: 0xc3000006,
        method: 0xc3
      })
    ).toBe(6)
  })

  it('ignores ByLayer / canvas placeholders', () => {
    expect(
      acdbDecodeLibreDwgMTextBackgroundFillColor({
        index: 256,
        rgb: 0xc0000000,
        method: 0xc0
      })
    ).toBeUndefined()
    expect(
      acdbDecodeLibreDwgMTextBackgroundFillColor({
        index: 0,
        rgb: 0xc1000000,
        method: 0xc1
      })
    ).toBeUndefined()
  })

  it('maps foreground to ACI 7', () => {
    expect(
      acdbDecodeLibreDwgMTextBackgroundFillColor({
        index: 7,
        rgb: 0xc5000007,
        method: 0xc5
      })
    ).toBe(7)
  })
})
