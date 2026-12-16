import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { AcGiRenderer } from '@mlightcad/graphic-interface'

import { acdbAcisIsolineSegmentsFromSab } from '../src/acis/AcDbAcisIsolines.js'
import { AcDbSurface } from '../src/entity/AcDbSurface.js'

const ellipsePlaneSab = new Uint8Array(
  readFileSync(join(__dirname, 'fixtures', 'planesurface-ellipse-d1.sab'))
)
const rotationalSplineSab = new Uint8Array(
  readFileSync(
    join(__dirname, 'fixtures', 'surface-rotational-spline-d4.sab')
  )
)
const torusSab = new Uint8Array(
  readFileSync(join(__dirname, 'fixtures', 'surface-torus-da.sab'))
)

function captureLineVertexCount(surface: AcDbSurface): number {
  let count = 0
  const renderer = {
    lineSegments: (buf: ArrayLike<number>) => {
      count = buf.length
      return {}
    }
  } as unknown as AcGiRenderer
  surface.subWorldDraw(renderer)
  return count
}

describe('AcDbSurface isolines', () => {
  it('generates U/V isoline segments clipped to an elliptical plane face', () => {
    const isolines = acdbAcisIsolineSegmentsFromSab(ellipsePlaneSab, 6, 6)
    // 6 U + 6 V interior lines, each at least one segment (6 floats).
    expect(isolines.length).toBeGreaterThanOrEqual(12 * 6)
    expect(isolines.length % 6).toBe(0)
  })

  it('appends isolines to edge wireframe when densities are set', () => {
    const without = new AcDbSurface({
      sabBytes: ellipsePlaneSab,
      version: 2
    })
    // Explicit zero suppresses the SURFU/SURFV default of 6.
    without.uIsolineDensity = 0
    without.vIsolineDensity = 0
    const edgeOnly = captureLineVertexCount(without)

    const withIsolines = new AcDbSurface({
      sabBytes: ellipsePlaneSab,
      version: 2
    })
    withIsolines.uIsolineDensity = 6
    withIsolines.vIsolineDensity = 6
    const withCount = captureLineVertexCount(withIsolines)

    expect(edgeOnly).toBeGreaterThan(0)
    expect(withCount).toBeGreaterThan(edgeOnly)
  })

  it('defaults missing densities to AutoCAD SURFU/SURFV (6)', () => {
    const defaults = new AcDbSurface({
      sabBytes: ellipsePlaneSab,
      version: 2
    })
    const suppressed = new AcDbSurface({
      sabBytes: ellipsePlaneSab,
      version: 2
    })
    suppressed.uIsolineDensity = 0
    suppressed.vIsolineDensity = 0

    expect(captureLineVertexCount(defaults)).toBeGreaterThan(
      captureLineVertexCount(suppressed)
    )
  })

  it('keeps the other axis when only one density is explicitly 0', () => {
    const bothZero = new AcDbSurface({
      sabBytes: ellipsePlaneSab,
      version: 2
    })
    bothZero.uIsolineDensity = 0
    bothZero.vIsolineDensity = 0
    const edgeOnly = captureLineVertexCount(bothZero)

    const uZero = new AcDbSurface({
      sabBytes: ellipsePlaneSab,
      version: 2
    })
    uZero.uIsolineDensity = 0
    // v omitted → SURFV default 6, not mirrored from the explicit U=0.
    expect(captureLineVertexCount(uZero)).toBeGreaterThan(edgeOnly)

    const vZero = new AcDbSurface({
      sabBytes: ellipsePlaneSab,
      version: 2
    })
    vZero.vIsolineDensity = 0
    expect(captureLineVertexCount(vZero)).toBeGreaterThan(edgeOnly)
  })

  it('generates Coons isolines for a swept rotational spline surface', () => {
    const isolines = acdbAcisIsolineSegmentsFromSab(rotationalSplineSab, 6, 6)
    // 6 U + 6 V curves × 32 segments × 6 floats.
    expect(isolines.length).toBe(12 * 32 * 6)
  })

  it('generates Coons isolines for a torus surface patch', () => {
    const isolines = acdbAcisIsolineSegmentsFromSab(torusSab, 6, 6)
    expect(isolines.length).toBe(12 * 32 * 6)
  })

  it('appends torus isolines onto the edge wireframe', () => {
    const without = new AcDbSurface({
      sabBytes: torusSab,
      version: 2
    })
    without.uIsolineDensity = 0
    without.vIsolineDensity = 0
    const edgeOnly = captureLineVertexCount(without)

    const withIsolines = new AcDbSurface({
      sabBytes: torusSab,
      version: 2
    })
    withIsolines.uIsolineDensity = 6
    withIsolines.vIsolineDensity = 6
    expect(captureLineVertexCount(withIsolines)).toBeGreaterThan(edgeOnly)
  })
})
