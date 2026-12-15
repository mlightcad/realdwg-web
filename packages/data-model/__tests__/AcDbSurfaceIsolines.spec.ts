import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { AcGiRenderer } from '@mlightcad/graphic-interface'

import { acdbAcisIsolineSegmentsFromSab } from '../src/acis/AcDbAcisIsolines.js'
import { AcDbSurface } from '../src/entity/AcDbSurface.js'

const ellipsePlaneSab = new Uint8Array(
  readFileSync(join(__dirname, 'fixtures', 'planesurface-ellipse-d1.sab'))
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
})
