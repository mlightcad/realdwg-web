import {
  AcDbHatch,
  AcGeLine2d,
  AcGeLoop2d,
  AcGePoint2d
} from '@mlightcad/data-model'

/**
 * Mirrors convertHatch's loop-assembly policy via
 * {@link AcGeLoop2d.assembleHatchBoundaryLoops}.
 */
function addPathFromEdges(hatch: AcDbHatch, edges: AcGeLine2d[]) {
  for (const loop of AcGeLoop2d.assembleHatchBoundaryLoops(edges)) {
    hatch.add(loop)
  }
}

describe('hatch boundary path order (spline endpoint drift)', () => {
  it('keeps one loop when sequential edges have gaps above default tolerance', () => {
    // Same topology as CAD_TITLE hatch DC3: ordered cycle with ~0.04–0.10 gaps
    // between some endpoints (too large for buildFromEdges' 1e-3 default).
    const edges = [
      new AcGeLine2d({ x: 0, y: 0 }, { x: 10, y: 0 }),
      new AcGeLine2d({ x: 10.05, y: 0 }, { x: 10, y: 10 }), // 0.05 gap
      new AcGeLine2d({ x: 10, y: 10 }, { x: 0, y: 10 }),
      new AcGeLine2d({ x: 0, y: 10 }, { x: 0, y: 0.08 }) // 0.08 gap to start
    ]

    expect(AcGeLoop2d.buildFromEdges(edges)).toHaveLength(2)

    const hatch = new AcDbHatch()
    hatch.isSolidFill = true
    addPathFromEdges(hatch, edges)

    // Private geometry: one loop with all four edges, not fragmented.
    const loops = (hatch as unknown as { _geo: { loops: AcGeLoop2d[] } })._geo
      .loops
    expect(loops).toHaveLength(1)
    expect(loops[0].numberOfEdges).toBe(4)

    const pts = loops[0].getPoints(20)
    const box = {
      minX: Math.min(...pts.map(p => p.x)),
      maxX: Math.max(...pts.map(p => p.x)),
      minY: Math.min(...pts.map(p => p.y)),
      maxY: Math.max(...pts.map(p => p.y))
    }
    expect(box.minX).toBeLessThan(1)
    expect(box.maxX).toBeGreaterThan(9)
    expect(box.minY).toBeLessThan(1)
    expect(box.maxY).toBeGreaterThan(9)

    // Interior sample stays inside the (nearly) closed rectangle.
    const inside = new AcGePoint2d(5, 5)
    let winding = 0
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i]
      const b = pts[(i + 1) % pts.length]
      if (a.y > inside.y !== b.y > inside.y) {
        const x = ((b.x - a.x) * (inside.y - a.y)) / (b.y - a.y) + a.x
        if (inside.x < x) winding++
      }
    }
    expect(winding % 2).toBe(1)
  })

  it('still uses a successfully rebuilt single loop', () => {
    const edges = [
      new AcGeLine2d({ x: 0, y: 0 }, { x: 4, y: 0 }),
      new AcGeLine2d({ x: 4, y: 0 }, { x: 4, y: 3 }),
      new AcGeLine2d({ x: 4, y: 3 }, { x: 0, y: 3 }),
      new AcGeLine2d({ x: 0, y: 3 }, { x: 0, y: 0 })
    ]
    expect(AcGeLoop2d.buildFromEdges(edges)).toHaveLength(1)

    const hatch = new AcDbHatch()
    addPathFromEdges(hatch, edges)
    const loops = (hatch as unknown as { _geo: { loops: AcGeLoop2d[] } })._geo
      .loops
    expect(loops).toHaveLength(1)
    expect(loops[0].numberOfEdges).toBe(4)
  })

  it('drops disconnected associative edge scraps instead of one huge fill', () => {
    // Same topology as hatch 213189 path 5 in 城央尚品…t3.dwg: six short
    // segments scattered across ~10k units, stored as one boundary path.
    const edges = [
      new AcGeLine2d(
        { x: 302584.555762, y: 125742.919969 },
        { x: 302584.555762, y: 125542.919969 }
      ),
      new AcGeLine2d(
        { x: 303184.555762, y: 125942.919969 },
        { x: 302984.555762, y: 125942.919969 }
      ),
      new AcGeLine2d(
        { x: 303584.555762, y: 124342.919969 },
        { x: 303584.555762, y: 124542.919969 }
      ),
      new AcGeLine2d(
        { x: 315184.555761, y: 124542.919969 },
        { x: 315184.555761, y: 124342.919969 }
      ),
      new AcGeLine2d(
        { x: 315584.555762, y: 131342.919968 },
        { x: 315784.555762, y: 131342.919968 }
      ),
      new AcGeLine2d(
        { x: 314984.555762, y: 132342.919967 },
        { x: 314784.555762, y: 132342.919967 }
      )
    ]

    // Old policy (concatenate all edges) invents ~59e6 of bogus fill area.
    const concatenated = new AcGeLoop2d(edges)
    const concatPts = concatenated.getPoints(2)
    let concatArea = 0
    for (let i = 0; i < concatPts.length; i++) {
      const p = concatPts[i]
      const q = concatPts[(i + 1) % concatPts.length]
      concatArea += p.x * q.y - q.x * p.y
    }
    expect(Math.abs(concatArea) / 2).toBeGreaterThan(1e7)

    const hatch = new AcDbHatch()
    hatch.isSolidFill = true
    // Valid column boundary (path 0) plus the debris path.
    addPathFromEdges(hatch, [
      new AcGeLine2d({ x: 0, y: 0 }, { x: 1000, y: 0 }),
      new AcGeLine2d({ x: 1000, y: 0 }, { x: 1000, y: 1600 }),
      new AcGeLine2d({ x: 1000, y: 1600 }, { x: 0, y: 1600 }),
      new AcGeLine2d({ x: 0, y: 1600 }, { x: 0, y: 0 })
    ])
    addPathFromEdges(hatch, edges)

    const loops = (hatch as unknown as { _geo: { loops: AcGeLoop2d[] } })._geo
      .loops
    // Debris produces no closed cycle; only the real column loop remains.
    expect(loops).toHaveLength(1)
    expect(loops[0].numberOfEdges).toBe(4)
    expect(hatch.area).toBeCloseTo(1_600_000, 0)
  })
})
