import { AcGeMatrix3d, AcGePoint3d } from '@mlightcad/geometry-engine'

import { AcDbDxfFiler } from '../src/base'
import { AcDbPolyFaceMesh } from '../src/entity'
import { AcDbOsnapMode } from '../src/misc'
import { expectDetachedClone } from '../test-utils/cloneTestUtils'
import {
  appendEntityToModelSpace,
  getDxfGroupValues,
  setupWorkingDatabase
} from '../test-utils/entityTestUtils'

describe('AcDbPolyFaceMesh', () => {
  it('creates a detached clone with a new objectId', () => {
    expectDetachedClone(
      () =>
        new AcDbPolyFaceMesh(
          [
            { x: 0, y: 0, z: 0 },
            { x: 1, y: 0, z: 0 },
            { x: 0, y: 1, z: 0 }
          ],
          [[1, 2, 3]]
        )
    )
  })

  it('supports type names, counters, closed getter/setter and indexed access', () => {
    const mesh = new AcDbPolyFaceMesh(
      [
        { x: 0, y: 0, z: 1 },
        { x: 2, y: 3 } as unknown as { x: number; y: number; z: number },
        { x: -4, y: 5, z: 6 }
      ],
      [
        [1, 2, 3],
        [2, 3, 1]
      ]
    )

    expect(AcDbPolyFaceMesh.typeName).toBe('PolyFaceMesh')
    expect(mesh.dxfTypeName).toBe('POLYLINE')
    expect(mesh.numberOfVertices).toBe(3)
    expect(mesh.numberOfFaces).toBe(2)
    expect(mesh.closed).toBe(false)

    mesh.closed = true
    expect(mesh.closed).toBe(false)

    expect(mesh.getVertexAt(1).position).toMatchObject({ x: 2, y: 3, z: 0 })
    expect(mesh.getFaceAt(0).vertexIndices).toEqual([1, 2, 3])

    expect(() => mesh.getVertexAt(-1)).toThrow('Vertex index out of bounds')
    expect(() => mesh.getVertexAt(3)).toThrow('Vertex index out of bounds')
    expect(() => mesh.getFaceAt(-1)).toThrow('Face index out of bounds')
    expect(() => mesh.getFaceAt(2)).toThrow('Face index out of bounds')
  })

  it('computes geometric extents for empty and non-empty meshes and returns grip points', () => {
    const emptyMesh = new AcDbPolyFaceMesh([], [])
    expect(emptyMesh.geometricExtents.min).toMatchObject({ x: 0, y: 0, z: 0 })
    expect(emptyMesh.geometricExtents.max).toMatchObject({ x: 0, y: 0, z: 0 })

    const mesh = new AcDbPolyFaceMesh(
      [
        { x: -2, y: 4, z: 3 },
        { x: 6, y: -5 } as unknown as { x: number; y: number; z: number },
        { x: 1, y: 2, z: 10 }
      ],
      [[1, 2, 3]]
    )

    expect(mesh.geometricExtents.min).toMatchObject({ x: -2, y: -5, z: 0 })
    expect(mesh.geometricExtents.max).toMatchObject({ x: 6, y: 4, z: 10 })

    const grips = mesh.subGetGripPoints()
    expect(grips).toHaveLength(3)
    expect(grips[0]).toMatchObject({ x: -2, y: 4, z: 3 })
    expect(grips[1]).toMatchObject({ x: 6, y: -5, z: 0 })
  })

  it('updates geometricExtents when a vertex position changes', () => {
    const mesh = new AcDbPolyFaceMesh(
      [
        { x: 0, y: 0, z: 0 },
        { x: 4, y: 0, z: 0 },
        { x: 4, y: 3, z: 0 }
      ],
      [[1, 2, 3]]
    )

    expect(mesh.geometricExtents.max).toMatchObject({ x: 4, y: 3, z: 0 })

    mesh.getVertexAt(1).position.set(10, 6, 2)

    expect(mesh.geometricExtents.max).toMatchObject({ x: 10, y: 6, z: 2 })
  })

  it('returns endpoint osnap points only for EndPoint mode', () => {
    const mesh = new AcDbPolyFaceMesh(
      [
        { x: 0, y: 0, z: 1 },
        { x: 2, y: 3, z: 4 }
      ],
      [[1, 2, 1]]
    )

    const endPoints: AcGePoint3d[] = []
    mesh.subGetOsnapPoints(
      AcDbOsnapMode.EndPoint,
      new AcGePoint3d(),
      new AcGePoint3d(),
      endPoints
    )
    expect(endPoints).toHaveLength(2)
    expect(endPoints[1]).toMatchObject({ x: 2, y: 3, z: 4 })

    const nonEndPoints: AcGePoint3d[] = []
    mesh.subGetOsnapPoints(
      AcDbOsnapMode.MidPoint,
      new AcGePoint3d(),
      new AcGePoint3d(),
      nonEndPoints
    )
    expect(nonEndPoints).toHaveLength(0)
  })

  it('transforms vertices and returns itself for chaining', () => {
    const mesh = new AcDbPolyFaceMesh(
      [
        { x: 0, y: 0, z: 0 },
        { x: 1, y: 2, z: 3 }
      ],
      [[1, 2, 1]]
    )

    const result = mesh.transformBy(
      new AcGeMatrix3d().makeTranslation(5, -1, 2)
    )
    expect(result).toBe(mesh)
    expect(mesh.getVertexAt(0).position).toMatchObject({ x: 5, y: -1, z: 2 })
    expect(mesh.getVertexAt(1).position).toMatchObject({ x: 6, y: 1, z: 5 })
  })

  it('returns geometry properties accessors for vertices and faces', () => {
    const mesh = new AcDbPolyFaceMesh(
      [
        { x: 1, y: 2, z: 3 },
        { x: 4, y: 5, z: 6 }
      ],
      [[1, 2, 1]]
    )

    expect(mesh.properties.type).toBe('PolyFaceMesh')
    const geometryGroup = mesh.properties.groups.find(
      group => group.groupName === 'geometry'
    )
    expect(geometryGroup).toBeDefined()

    const verticesProp = geometryGroup?.properties.find(
      p => p.name === 'vertices'
    )
    const facesProp = geometryGroup?.properties.find(p => p.name === 'faces')

    expect(verticesProp?.accessor.get()).toEqual([
      { x: 1, y: 2, z: 3 },
      { x: 4, y: 5, z: 6 }
    ])
    expect(facesProp?.accessor.get()).toEqual([{ vertexIndices: [1, 2, 1] }])
  })

  it('draws faces as closed edge lines and ignores invalid/short faces', () => {
    const mesh = new AcDbPolyFaceMesh(
      [
        { x: 0, y: 0, z: 0 },
        { x: 1, y: 0, z: 0 },
        { x: 1, y: 1, z: 0 },
        { x: 0, y: 1, z: 0 }
      ],
      [
        [1, 2, 3],
        [1, -3, 4, 99],
        [1, 2]
      ]
    )

    const rendered = { id: 'mesh-rendered' }
    const renderer = {
      lines: jest.fn(() => rendered)
    }

    const result = mesh.subWorldDraw(renderer as never)
    const linesArg = (renderer.lines as jest.Mock).mock
      .calls[0][0] as AcGePoint3d[]

    expect(result).toBe(rendered)
    expect(renderer.lines).toHaveBeenCalledTimes(1)
    // Triangle contributes 3 edges; the second face hides the edge that
    // starts at vertex 3, and index 99 is ignored.
    expect(linesArg).toHaveLength(10)
    expect(linesArg[0]).toMatchObject({ x: 0, y: 0, z: 0 })
    expect(linesArg[1]).toMatchObject({ x: 1, y: 0, z: 0 })
    expect(linesArg[6]).toMatchObject({ x: 0, y: 0, z: 0 })
    expect(linesArg[7]).toMatchObject({ x: 1, y: 1, z: 0 })
  })

  it('draws one filled mesh when shaded and the renderer supports triangleMesh', () => {
    const mesh = new AcDbPolyFaceMesh(
      [
        { x: 0, y: 0, z: 0 },
        { x: 1, y: 0, z: 0 },
        { x: 1, y: 1, z: 0 },
        { x: 0, y: 1, z: 0 }
      ],
      [
        [1, 2, 3],
        // A negative index only hides an edge, and 99 does not exist
        [1, -3, 4, 99],
        [1, 2]
      ]
    )

    const rendered = { id: 'filled' }
    const renderer = {
      // Default display prefers mesh wireframe; force shaded so triangleMesh is used.
      context: { is2dWireframe: false },
      lines: jest.fn(),
      triangleMesh: jest.fn(() => rendered)
    }

    expect(mesh.subWorldDraw(renderer as never)).toBe(rendered)
    expect(renderer.lines).not.toHaveBeenCalled()
    const [positions, indices] = (renderer.triangleMesh as jest.Mock).mock
      .calls[0] as [Float64Array, Uint32Array]
    expect(Array.from(positions)).toEqual([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0])
    expect(Array.from(indices)).toEqual([0, 1, 2, 0, 2, 3])
  })

  it('draws outlines under default wireframe even when triangleMesh exists', () => {
    const mesh = new AcDbPolyFaceMesh(
      [
        { x: 0, y: 0, z: 0 },
        { x: 1, y: 0, z: 0 },
        { x: 1, y: 1, z: 0 }
      ],
      [[1, 2, 3]]
    )
    const renderer = {
      lines: jest.fn(() => ({ id: 'outline' })),
      triangleMesh: jest.fn(() => ({ id: 'filled' }))
    }

    expect(mesh.subWorldDraw(renderer as never)).toEqual({ id: 'outline' })
    expect(renderer.triangleMesh).not.toHaveBeenCalled()
    expect(renderer.lines).toHaveBeenCalledTimes(1)
  })

  it('never hands non-finite coordinates to the renderer', () => {
    const mesh = new AcDbPolyFaceMesh(
      [
        { x: 0, y: 0, z: 0 },
        { x: 1, y: 0, z: 0 },
        { x: 1, y: 1, z: 0 },
        { x: Number.NaN, y: 1, z: 0 },
        { x: 0, y: 1, z: 0 }
      ],
      [
        [1, 2, 3],
        // Uses the NaN vertex, so it must be skipped
        [1, 3, 4],
        [1, 3, 5]
      ]
    )
    const renderer = {
      context: { is2dWireframe: false },
      triangleMesh: jest.fn(() => ({}))
    }

    mesh.subWorldDraw(renderer as never)
    const [positions, indices] = (renderer.triangleMesh as jest.Mock).mock
      .calls[0] as [Float64Array, Uint32Array]
    expect(Array.from(positions).every(Number.isFinite)).toBe(true)
    expect(Array.from(indices)).toEqual([0, 1, 2, 0, 2, 4])
  })

  it('draws outlines when no face has three usable vertices', () => {
    const mesh = new AcDbPolyFaceMesh(
      [
        { x: 0, y: 0, z: 0 },
        { x: 1, y: 0, z: 0 }
      ],
      [[1, 2]]
    )
    const renderer = {
      context: { is2dWireframe: false },
      lines: jest.fn(() => ({})),
      triangleMesh: jest.fn()
    }

    mesh.subWorldDraw(renderer as never)
    expect(renderer.triangleMesh).not.toHaveBeenCalled()
    expect(renderer.lines).toHaveBeenCalledTimes(1)
  })

  it('offsets the largest face boundary using 1-based face indices', () => {
    const mesh = new AcDbPolyFaceMesh(
      [
        { x: 0, y: 0, z: 0 },
        { x: 4, y: 0, z: 0 },
        { x: 4, y: 4, z: 0 },
        { x: 0, y: 4, z: 0 }
      ],
      // The last index equals the vertex count, so it must not be used as a
      // 0-based position
      [[1, 2, 3, 4]]
    )

    expect(mesh.getOffsetCurves(1)).toHaveLength(1)
  })

  it('writes polyface mesh markers and flags in dxfOutFields', () => {
    const db = setupWorkingDatabase()
    const mesh = appendEntityToModelSpace(
      db,
      new AcDbPolyFaceMesh(
        [
          { x: 0, y: 0, z: 0 },
          { x: 1, y: 0, z: 0 },
          { x: 0, y: 1, z: 0 }
        ],
        [[1, 2, 3]]
      )
    )

    const filer = new AcDbDxfFiler()
    const result = mesh.dxfOutFields(filer)
    const dxfText = filer.toString()

    expect(result).toBe(mesh)
    expect(getDxfGroupValues(dxfText, 100)).toContain('AcDbEntity')
    expect(getDxfGroupValues(dxfText, 100)).toContain('AcDbPolyFaceMesh')
    expect(getDxfGroupValues(dxfText, 66)).toContain('1')
    expect(getDxfGroupValues(dxfText, 70)).toContain('64')
  })

  it('writes vertex records, face records and SEQEND in dxfOut', () => {
    const db = setupWorkingDatabase()
    const mesh = appendEntityToModelSpace(
      db,
      new AcDbPolyFaceMesh(
        [
          { x: 1, y: 2, z: 3 },
          { x: 4, y: 5, z: 6 },
          { x: 7, y: 8, z: 9 }
        ],
        [[1, 2, 3, -4]]
      )
    )
    const filer = new AcDbDxfFiler({ database: db })

    const result = mesh.dxfOut(filer)
    const dxfText = filer.toString()

    expect(result).toBe(mesh)
    expect((dxfText.match(/\n0\nVERTEX\n/g) || []).length).toBe(4)
    // Header carries the vertex (71) and face (72) counts
    expect(dxfText).toContain('\n70\n64\n71\n3\n72\n1\n')
    // Point vertices are polyface (128) + mesh vertex (64)
    expect(
      (dxfText.match(/\n100\nAcDbPolyFaceMeshVertex\n/g) || []).length
    ).toBe(3)
    expect((dxfText.match(/\n70\n192\n/g) || []).length).toBe(3)
    expect(dxfText).toContain('\n10\n1\n20\n2\n30\n3\n')
    expect(dxfText).toContain('\n10\n4\n20\n5\n30\n6\n')
    // The face record uses its own subclass and the standard groups 71-74
    expect((dxfText.match(/\n100\nAcDbFaceRecord\n/g) || []).length).toBe(1)
    expect((dxfText.match(/\n70\n128\n/g) || []).length).toBe(1)
    expect(dxfText).toContain('\n70\n128\n71\n1\n72\n2\n73\n3\n74\n-4\n')
    expect(dxfText).not.toContain('\n13\n-4\n')
    expect(dxfText).toContain('\n0\nSEQEND\n')
  })

  it('writes dxfOut with no vertices/faces using default allXdata parameter', () => {
    const db = setupWorkingDatabase()
    const mesh = appendEntityToModelSpace(db, new AcDbPolyFaceMesh([], []))
    const filer = new AcDbDxfFiler({ database: db })

    mesh.dxfOut(filer)
    const dxfText = filer.toString()

    expect(dxfText).not.toContain('\n0\nVERTEX\n')
    expect(dxfText).toContain('\n0\nSEQEND\n')
  })
})
