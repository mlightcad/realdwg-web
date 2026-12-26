import { AcGeCircArc2d, AcGeMatrix2d, AcGePolyline2d } from '../src'

describe('Test AcGePolyline2d', () => {
  it('computes length correctly', () => {
    const polyline1 = new AcGePolyline2d()
    expect(polyline1.length).toBe(0)

    const polyline2 = new AcGePolyline2d()
    polyline2.addVertexAt(0, { x: 0, y: 0 })
    polyline2.addVertexAt(1, { x: 1, y: 0, bulge: 1 })
    polyline2.addVertexAt(2, { x: 3, y: 0 })
    expect(polyline2.length).toBe(1 + Math.PI)

    const polyline3 = new AcGePolyline2d()
    polyline3.addVertexAt(0, { x: 0, y: 0 })
    polyline3.addVertexAt(1, { x: 1, y: 0, bulge: 1 })
    polyline3.addVertexAt(2, { x: 1, y: 2 })
    expect(polyline3.length).toBe(1 + Math.PI)

    const polyline4 = new AcGePolyline2d()
    polyline4.addVertexAt(0, { x: 0, y: 0, bulge: 1 })
    polyline4.addVertexAt(1, { x: 2, y: 0, bulge: 1 })
    polyline4.closed = true
    expect(polyline4.length).toBe(2 * Math.PI)
  })

  it('covers empty endpoints, reset/remove, transform flip and point helpers', () => {
    const empty = new AcGePolyline2d()
    expect(() => empty.startPoint).toThrow('Start point does not exist')
    expect(() => empty.endPoint).toThrow('End point does not exist')

    const polyline = new AcGePolyline2d(
      [
        { x: 0, y: 0, bulge: 1 },
        { x: 2, y: 0, bulge: 0.5 },
        { x: 2, y: 2, bulge: 0.25 }
      ],
      true
    )
    expect(polyline.endPoint.toArray()).toEqual([0, 0])

    expect(polyline.getPoints(4).length).toBeGreaterThan(0)
    expect(polyline.getPoints3d(3, 9)[0].z).toBe(9)
    expect(polyline.getPointAt(1).toArray()).toEqual([2, 0])

    polyline.transform(new AcGeMatrix2d().makeScale(-1, 1))
    expect(polyline.vertices[0].bulge).toBe(-1)

    expect(() => polyline.removeVertexAt(10)).toThrow('out of bounds')
    polyline.removeVertexAt(2)
    expect(polyline.numberOfVertices).toBe(2)

    polyline.reset(true, 5)
    expect(polyline.numberOfVertices).toBe(2)
    polyline.reset(true, 1)
    expect(polyline.numberOfVertices).toBe(1)
    polyline.reset(false)
    expect(polyline.numberOfVertices).toBe(0)
  })

  it('returns last vertex as endPoint when open', () => {
    const open = new AcGePolyline2d(
      [
        { x: 0, y: 0 },
        { x: 2, y: 3 }
      ],
      false
    )
    expect(open.endPoint.toArray()).toEqual([2, 3])
  })

  it('clones polyline vertices deeply', () => {
    const polyline = new AcGePolyline2d(
      [
        { x: 0, y: 0, bulge: 1 },
        { x: 1, y: 0, bulge: 0.5 }
      ],
      false
    )
    const cloned = polyline.clone()

    expect(cloned).not.toBe(polyline)
    expect(cloned.vertices).toEqual(polyline.vertices)

    cloned.vertices[0].x = 9
    expect(polyline.vertices[0].x).toBe(0)
  })

  it('offsets a closed square with miter joins', () => {
    const polyline = new AcGePolyline2d(
      [
        { x: 0, y: 0 },
        { x: 10, y: 0 },
        { x: 10, y: 10 },
        { x: 0, y: 10 }
      ],
      true
    )
    const [result] = polyline.offset(1)
    expect(result.closed).toBe(true)
    expect(result.numberOfVertices).toBe(4)
    const xs = result.vertices.map(vertex => vertex.x)
    const ys = result.vertices.map(vertex => vertex.y)
    expect(Math.min(...xs)).toBeCloseTo(1)
    expect(Math.max(...xs)).toBeCloseTo(9)
    expect(Math.min(...ys)).toBeCloseTo(1)
    expect(Math.max(...ys)).toBeCloseTo(9)
  })

  it.each([
    // The counterclockwise semicircle runs below the chord, its center on the left.
    ['counterclockwise semicircle', 1, 1, 4],
    ['counterclockwise semicircle', 1, -1, 6],
    // The clockwise major arc has its center on the right.
    ['clockwise major arc', -2, 1, 7.25],
    ['clockwise major arc', -2, -1, 5.25],
    ['counterclockwise major arc', 2, 1, 5.25],
    ['counterclockwise minor arc', 0.5, 1, 5.25]
  ])(
    'offsets an open %s (bulge %d) by %d to radius %d',
    (_name, bulge, offsetDist, radius) => {
      const polyline = new AcGePolyline2d()
      polyline.addVertexAt(0, { x: 0, y: 0, bulge })
      polyline.addVertexAt(1, { x: 10, y: 0 })
      const arc = new AcGeCircArc2d({ x: 0, y: 0 }, { x: 10, y: 0 }, bulge)
      const [result] = polyline.offset(offsetDist)
      result.vertices.forEach(vertex => {
        expect(
          Math.hypot(vertex.x - arc.center.x, vertex.y - arc.center.y)
        ).toBeCloseTo(radius, 8)
      })
    }
  )

  it('offsets a line and a following semicircle to the same side', () => {
    const polyline = new AcGePolyline2d()
    polyline.addVertexAt(0, { x: -10, y: 0 })
    polyline.addVertexAt(1, { x: 0, y: 0, bulge: 1 })
    polyline.addVertexAt(2, { x: 10, y: 0 })
    const [result] = polyline.offset(1)
    // The line moves up to y = 1; the lower semicircle shrinks to radius 4.
    expect(result.vertices[0].x).toBeCloseTo(-10)
    expect(result.vertices[0].y).toBeCloseTo(1)
    const last = result.vertices[result.vertices.length - 1]
    expect(Math.hypot(last.x - 5, last.y)).toBeCloseTo(4, 8)
    const minY = Math.min(...result.vertices.map(vertex => vertex.y))
    expect(minY).toBeCloseTo(-4, 2)
  })

  it('offsets arc-arc cusp with a round join instead of a straight bridge', () => {
    const polyline = new AcGePolyline2d()
    polyline.addVertexAt(0, { x: 0, y: 0, bulge: 0.55 })
    polyline.addVertexAt(1, { x: 100, y: 50, bulge: -0.55 })
    polyline.addVertexAt(2, { x: 100, y: 100 })

    const [result] = polyline.offset(2)
    const cusp = polyline.vertices[1]
    const arcA = new AcGeCircArc2d(
      polyline.vertices[0],
      cusp,
      polyline.vertices[0].bulge ?? 0.55
    )
    const arcB = new AcGeCircArc2d(
      cusp,
      polyline.vertices[2],
      polyline.vertices[1].bulge ?? -0.55
    )
    const offsetA = new AcGeCircArc2d(
      arcA.center,
      arcA.radius + 2,
      arcA.startAngle,
      arcA.endAngle,
      arcA.clockwise
    )
    const offsetB = new AcGeCircArc2d(
      arcB.center,
      arcB.radius - 2,
      arcB.startAngle,
      arcB.endAngle,
      arcB.clockwise
    )

    const bridge = result.vertices.find((vertex, index) => {
      if (index === 0) return false
      const prev = result.vertices[index - 1]
      const onA =
        Math.abs(
          Math.hypot(prev.x - offsetA.center.x, prev.y - offsetA.center.y) -
            offsetA.radius
        ) < 0.5
      const onB =
        Math.abs(
          Math.hypot(vertex.x - offsetB.center.x, vertex.y - offsetB.center.y) -
            offsetB.radius
        ) < 0.5
      const dist = Math.hypot(vertex.x - prev.x, vertex.y - prev.y)
      return onA && onB && dist > 0.05 && dist < 8
    })
    expect(bridge).toBeUndefined()
  })

  it('offsets tangent line-arc polyline without a loop at the vertex', () => {
    const polyline = new AcGePolyline2d()
    polyline.addVertexAt(0, { x: 0, y: 0 })
    polyline.addVertexAt(1, { x: 100, y: 0, bulge: 0.45 })
    polyline.addVertexAt(2, { x: 160, y: 40 })

    const [result] = polyline.offset(2)
    const junctionVertex = polyline.vertices[1]
    const joinRadius = 2
    const joinCirclePoints = result.vertices.filter(
      vertex =>
        Math.abs(
          Math.hypot(vertex.x - junctionVertex.x, vertex.y - junctionVertex.y) -
            joinRadius
        ) < 0.25
    )
    expect(joinCirclePoints.length).toBeLessThan(12)
    expect(result.vertices.length).toBeLessThan(80)
  })

  it('offsets a mixed line-arc polyline to the same side of the path', () => {
    const polyline = new AcGePolyline2d()
    polyline.addVertexAt(0, { x: 0, y: 0 })
    polyline.addVertexAt(1, { x: 80, y: 15, bulge: 0.6 })
    polyline.addVertexAt(2, { x: 160, y: 15, bulge: -0.6 })
    polyline.addVertexAt(3, { x: 240, y: 5 })

    const [result] = polyline.offset(2)
    expect(result.numberOfVertices).toBeGreaterThan(4)

    const lineEndOffset = {
      x: 80 + (-15 / Math.hypot(80, 15)) * 2,
      y: 15 + (80 / Math.hypot(80, 15)) * 2
    }
    const junction = result.vertices.find(
      vertex =>
        Math.hypot(vertex.x - lineEndOffset.x, vertex.y - lineEndOffset.y) < 3
    )
    expect(junction).toBeDefined()
    expect(junction!.y).toBeGreaterThan(15)

    const arc = new AcGeCircArc2d({ x: 80, y: 15 }, { x: 160, y: 15 }, 0.6)
    const offsetArc = new AcGeCircArc2d(
      arc.center,
      arc.radius - 2,
      arc.startAngle,
      arc.endAngle,
      arc.clockwise
    )
    const distToLineEnd = Math.hypot(
      junction!.x - lineEndOffset.x,
      junction!.y - lineEndOffset.y
    )
    const distToArcStart = Math.hypot(
      junction!.x - offsetArc.startPoint.x,
      junction!.y - offsetArc.startPoint.y
    )
    expect(distToLineEnd).toBeLessThan(3)
    expect(distToArcStart).toBeLessThan(3)
  })

  it('offsets a closed polyline that contains a bulge arc segment', () => {
    const polyline = new AcGePolyline2d()
    polyline.addVertexAt(0, { x: 0, y: 0 })
    polyline.addVertexAt(1, { x: 10, y: 0, bulge: 1 })
    polyline.addVertexAt(2, { x: 10, y: 10 })
    polyline.addVertexAt(3, { x: 0, y: 10 })
    polyline.closed = true
    const [result] = polyline.offset(1)
    expect(result.numberOfVertices).toBeGreaterThanOrEqual(4)
    // The counterclockwise outline offsets inwards, the semicircle included.
    const xs = result.vertices.map(vertex => vertex.x)
    const ys = result.vertices.map(vertex => vertex.y)
    expect(Math.min(...xs)).toBeCloseTo(1)
    expect(Math.max(...xs)).toBeCloseTo(14, 2)
    expect(Math.min(...ys)).toBeCloseTo(1)
    expect(Math.max(...ys)).toBeCloseTo(9)
  })

  it('computes exact area for closed bulged polylines', () => {
    // Closed 2-vertex polyline with bulge = 1 on both segments: a circle of
    // diameter 10, i.e. the centerline of a DONUT.
    const circle = new AcGePolyline2d(
      [
        { x: 0, y: 0, bulge: 1 },
        { x: 10, y: 0, bulge: 1 }
      ],
      true
    )
    expect(circle.area).toBeCloseTo(25 * Math.PI, 10)

    // Closed 2-vertex semicircle: bulged arc plus a straight closing chord.
    const semicircle = new AcGePolyline2d(
      [
        { x: 0, y: 0, bulge: 1 },
        { x: 10, y: 0 }
      ],
      true
    )
    expect(semicircle.area).toBeCloseTo(12.5 * Math.PI, 10)

    // Reversing the winding must not change the enclosed area.
    const reversed = new AcGePolyline2d(
      [
        { x: 10, y: 0, bulge: 1 },
        { x: 0, y: 0, bulge: 1 }
      ],
      true
    )
    expect(reversed.area).toBeCloseTo(25 * Math.PI, 10)
  })

  it('adds and subtracts bulged segment areas on mixed polylines', () => {
    // CCW square whose first edge bulges outwards (below y = 0): the
    // semicircle of radius 5 hangs outside, so it is added to the 10x10 square.
    const bulgedOut = new AcGePolyline2d(
      [
        { x: 0, y: 0, bulge: 1 },
        { x: 10, y: 0 },
        { x: 10, y: 10 },
        { x: 0, y: 10 }
      ],
      true
    )
    expect(bulgedOut.area).toBeCloseTo(100 + 12.5 * Math.PI, 10)

    // The same square with the semicircle cut out of it: 100 - PI * 5^2 / 2.
    const bulgedIn = new AcGePolyline2d(
      [
        { x: 0, y: 0, bulge: -1 },
        { x: 10, y: 0 },
        { x: 10, y: 10 },
        { x: 0, y: 10 }
      ],
      true
    )
    expect(bulgedIn.area).toBeCloseTo(100 - 12.5 * Math.PI, 10)

    // A quarter-circle bulge (bulge = tan(22.5deg)) on the same edge stays
    // exact, so the area cannot silently fall back to tessellation. The 90deg
    // sweep over a chord of 10 has radius 10 / sqrt(2), hence r^2 = 50.
    const quarter = new AcGePolyline2d(
      [
        { x: 0, y: 0, bulge: Math.tan(Math.PI / 8) },
        { x: 10, y: 0 },
        { x: 10, y: 10 },
        { x: 0, y: 10 }
      ],
      true
    )
    const segmentArea = 0.5 * 50 * (Math.PI / 2 - Math.sin(Math.PI / 2))
    expect(quarter.area).toBeCloseTo(100 + segmentArea, 10)
  })

  it('keeps short-arc bulges and large coordinates numerically exact', () => {
    // A tiny bulge is a very short arc of a huge circle. The circular-segment
    // area is chord^2 * theta / 12 to leading order, which must not be lost to
    // cancellation between the radius^2 * theta and radius^2 * sin(theta) terms.
    const tinyBulge = 1e-6
    const tiny = new AcGePolyline2d(
      [
        { x: 0, y: 0, bulge: tinyBulge },
        { x: 10, y: 0 }
      ],
      true
    )
    const sweep = 4 * Math.atan(tinyBulge)
    const radius = 10 / (2 * Math.sin(sweep / 2))
    const squared = sweep * sweep
    const series =
      ((sweep * squared) / 6) * (1 - (squared / 20) * (1 - squared / 42))
    expect(tiny.area).toBeCloseTo(0.5 * radius * radius * series, 12)
    expect(tiny.area).toBeGreaterThan(0)

    // The area must not depend on where the polyline sits in the drawing: a
    // circle at a survey-scale offset has to match the circle at the origin.
    const offset = 4000000
    const farCircle = new AcGePolyline2d(
      [
        { x: offset, y: offset, bulge: 1 },
        { x: offset + 10, y: offset, bulge: 1 }
      ],
      true
    )
    expect(farCircle.area).toBeCloseTo(25 * Math.PI, 10)
  })

  it('returns 0 area for open and degenerate bulged polylines', () => {
    const open = new AcGePolyline2d(
      [
        { x: 0, y: 0, bulge: 1 },
        { x: 10, y: 0, bulge: 1 }
      ],
      false
    )
    expect(open.area).toBe(0)

    const empty = new AcGePolyline2d([], true)
    expect(empty.area).toBe(0)

    const single = new AcGePolyline2d([{ x: 1, y: 2, bulge: 1 }], true)
    expect(single.area).toBe(0)

    // Coincident vertices have no chord, so the bulge cannot form an arc.
    const coincident = new AcGePolyline2d(
      [
        { x: 3, y: 4, bulge: 1 },
        { x: 3, y: 4 }
      ],
      true
    )
    expect(coincident.area).toBe(0)
  })

  it('computes area for closed polyline and returns 0 when open', () => {
    const open = new AcGePolyline2d(
      [
        { x: 0, y: 0 },
        { x: 10, y: 0 },
        { x: 10, y: 5 }
      ],
      false
    )
    expect(open.area).toBe(0)

    const closed = new AcGePolyline2d(
      [
        { x: 0, y: 0 },
        { x: 10, y: 0 },
        { x: 10, y: 5 },
        { x: 0, y: 5 }
      ],
      true
    )
    expect(closed.area).toBeCloseTo(50, 8)
  })
})
