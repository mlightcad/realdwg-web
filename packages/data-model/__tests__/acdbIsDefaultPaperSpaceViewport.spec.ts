import { acdbIsDefaultPaperSpaceViewport } from '../src/misc/acdbIsDefaultPaperSpaceViewport'

describe('acdbIsDefaultPaperSpaceViewport', () => {
  it('detects AutoCAD overall viewport by number === 1', () => {
    expect(
      acdbIsDefaultPaperSpaceViewport({
        number: 1,
        centerPoint: { x: 212.94625000000005, y: 150.46771666666663 },
        viewCenter: { x: 196.9315564634066, y: 173.4165135464331 },
        width: 831.7100360642607,
        height: 413.0260723312315,
        viewHeight: 268.5587661106557,
        viewTarget: { x: 0, y: 0 }
      })
    ).toBe(true)
  })

  it('detects the template default that looks at itself', () => {
    expect(
      acdbIsDefaultPaperSpaceViewport({
        centerPoint: { x: 6, y: 4.5 },
        viewCenter: { x: 6, y: 4.5 },
        width: 12,
        height: 9,
        viewHeight: 9,
        viewTarget: { x: 0, y: 0 }
      })
    ).toBe(true)
  })

  it('detects LibreDWG defaults with collapsed paper center at origin', () => {
    // Reproduced from layout-bugs.dwg: paper center parsed as (0,0), but
    // viewHeight == height and target is 0.
    expect(
      acdbIsDefaultPaperSpaceViewport({
        centerPoint: { x: 0, y: 0 },
        viewCenter: { x: 725.1528110291506, y: -87.18816194503466 },
        height: 388.39780069959994,
        viewHeight: 388.39780069959994,
        viewTarget: { x: 0, y: 0 }
      })
    ).toBe(true)
  })

  it('treats missing viewTarget as zero for origin-centered 1:1 defaults', () => {
    expect(
      acdbIsDefaultPaperSpaceViewport({
        centerPoint: { x: 0, y: 0 },
        viewCenter: { x: 3345.564071149263, y: -200.5486403191827 },
        height: 473.2194251814754,
        viewHeight: 473.2194251814754
      })
    ).toBe(true)
  })

  it('does not flag a real viewport that happens to have a paper center near origin', () => {
    expect(
      acdbIsDefaultPaperSpaceViewport({
        centerPoint: { x: 0, y: 0 },
        viewCenter: { x: -1106528.2173647524, y: -337785.3063487748 },
        height: 296.64684898929556,
        viewHeight: 11865.87395957182,
        viewTarget: { x: 1111867.66380098, y: 300645.9460363481 }
      })
    ).toBe(false)
  })

  it('detects a panned paper default via AutoCAD number === 1 (问题二)', () => {
    expect(
      acdbIsDefaultPaperSpaceViewport({
        number: 1,
        centerPoint: { x: 1679.0713435568243, y: 137.0428962326539 },
        viewCenter: { x: 2060.5196682653436, y: -247.3330288825672 },
        width: 3606.8621987716556,
        height: 1446.7975336645854,
        viewHeight: 310.88394558502023,
        viewTarget: { x: 0, y: 0 }
      })
    ).toBe(true)
  })

  it('rejects the real model viewport from 问题二 (handle 19787)', () => {
    expect(
      acdbIsDefaultPaperSpaceViewport({
        number: 2,
        centerPoint: { x: 1558.7394497890868, y: 93.48507437709213 },
        viewCenter: { x: 339754.98695536767, y: 2025093.080585795 },
        width: 854.1590439310542,
        height: 735.8498850687847,
        viewHeight: 294.3399540275139,
        viewTarget: { x: 0, y: 0 }
      })
    ).toBe(false)
  })

  it('does not flag the real A3 content viewport next to a panned default', () => {
    expect(
      acdbIsDefaultPaperSpaceViewport({
        number: 2,
        centerPoint: { x: 217.86285003986046, y: 150.35178346297505 },
        viewCenter: { x: 1976.105445626634, y: 1438.3653768818137 },
        width: 389.99999998199996,
        height: 276.9999999713,
        viewHeight: 2769.999999713,
        viewTarget: { x: 0, y: 0 }
      })
    ).toBe(false)
  })

  it('does not flag a near-paper 1:1 model viewport with a non-zero viewTarget', () => {
    expect(
      acdbIsDefaultPaperSpaceViewport({
        number: 3,
        centerPoint: { x: 210, y: 148.5 },
        viewCenter: { x: 200, y: 140 },
        width: 100,
        height: 80,
        viewHeight: 80,
        viewTarget: { x: 50, y: 40 }
      })
    ).toBe(false)
  })

  it('does not flag a 1:1 model viewport whose viewCenter sits inside the paper box', () => {
    // r14-frozen.dwg Layout1 content VP: scale ≈ 1, dxRel ≈ 0.37, zero
    // viewTarget. Geometric "panned paper" windows used to false-positive this.
    expect(
      acdbIsDefaultPaperSpaceViewport({
        number: 2,
        centerPoint: { x: 309.8568253166882, y: 394.2349621658069 },
        viewCenter: { x: 525.1933388468883, y: 461.62612097011186 },
        width: 577,
        height: 400,
        viewHeight: 400.00000081997104,
        viewTarget: { x: 0, y: 0 }
      })
    ).toBe(false)
  })

  it('does not flag a near-1:1 letter-size model viewport (lineweights.dwg)', () => {
    // Layout "Letter Size" content VP 10B: scale ≈ 1.04, viewCenter almost on
    // the paper rectangle, zero viewTarget. Must remain a real floating VP so
    // model geometry (C5) shows through — AutoCAD uses ID ≠ 1, not a 1:1
    // geometric heuristic.
    expect(
      acdbIsDefaultPaperSpaceViewport({
        number: 4,
        centerPoint: { x: 4, y: 5.071567647405676 },
        viewCenter: { x: 3.8987991665557753, y: 5.287095144542022 },
        width: 7.5,
        height: 10,
        viewHeight: 10.389346938437676,
        viewTarget: { x: 0, y: 0 }
      })
    ).toBe(false)
  })

  it('does not treat panned geometry alone as overall when number is not 1', () => {
    // Same geometry as WJL-540 A3 overall, but without AutoCAD ID 1 — must not
    // invent a near-1:1 / relative-window fingerprint AutoCAD does not use.
    expect(
      acdbIsDefaultPaperSpaceViewport({
        number: 3,
        centerPoint: { x: 212.94625000000005, y: 150.46771666666663 },
        viewCenter: { x: 196.9315564634066, y: 173.4165135464331 },
        width: 831.7100360642607,
        height: 413.0260723312315,
        viewHeight: 268.5587661106557,
        viewTarget: { x: 0, y: 0 }
      })
    ).toBe(false)
  })
})
