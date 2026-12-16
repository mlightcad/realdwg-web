import { AcGeMatrix3d } from '@mlightcad/geometry-engine'

import {
  acdbAcisWireframeSegmentsFromGeometry,
  acdbDecodeAcisModel,
  acdbExtractAcisGeometry,
  acdbTessellateAcisGeometry
} from '../src/acis/index.js'
import { AcDb3dSolid } from '../src/entity/AcDb3dSolid.js'
import { AcDbRegion } from '../src/entity/AcDbRegion.js'
import { AcDbSurface } from '../src/entity/AcDbSurface.js'

jest.mock('../src/acis/index.js', () => ({
  ...jest.requireActual('../src/acis/index.js'),
  acdbDecodeAcisModel: jest.fn(),
  acdbExtractAcisGeometry: jest.fn(),
  acdbAcisWireframeSegmentsFromGeometry: jest.fn(),
  acdbTessellateAcisGeometry: jest.fn()
}))

/** Minimal model stub — SURFACE isolines call the real extractor on this. */
const emptyAcisModel = {
  bodies: [],
  nodes: [],
  nodesOfType: () => [],
  pointLocations: () => [],
  typeCounts: new Map(),
  header: {}
} as never

const emptyAcisGeometry = {
  vertices: [],
  edges: [],
  faces: [],
  bbox: null,
  diagnostics: []
} as never

describe('AcDb3dSolid SAB rendering', () => {
  beforeEach(() => {
    jest.mocked(acdbDecodeAcisModel).mockReturnValue(emptyAcisModel)
    jest.mocked(acdbExtractAcisGeometry).mockReturnValue(emptyAcisGeometry)
    jest
      .mocked(acdbAcisWireframeSegmentsFromGeometry)
      .mockReturnValue(new Float32Array([0, 0, 0, 1, 0, 0]))
    jest.mocked(acdbTessellateAcisGeometry).mockReturnValue({
      faces: [],
      triangles: [
        {
          surfaceType: 'plane',
          positions: [
            [0, 0, 0],
            [1, 0, 0],
            [0, 2, 0]
          ],
          triangles: [[0, 1, 2]]
        }
      ],
      diagnostics: []
    })
  })

  it('draws supported triangles in shaded mode and transforms their extents', () => {
    const solid = new AcDb3dSolid({ sabBytes: new Uint8Array([1]) })
    solid.transformBy(new AcGeMatrix3d().makeTranslation(3, 4, 5))

    const triangleMesh = jest.fn(
      (_positions: Float64Array, _indices: Uint32Array) => ({})
    )
    const lineSegments = jest.fn()
    solid.subWorldDraw({
      context: { is2dWireframe: false },
      triangleMesh,
      lineSegments
    } as never)

    expect(triangleMesh).toHaveBeenCalledTimes(1)
    expect(Array.from(triangleMesh.mock.calls[0]![0])).toEqual([
      3, 4, 5, 4, 4, 5, 3, 6, 5
    ])
    expect(Array.from(triangleMesh.mock.calls[0]![1])).toEqual([0, 1, 2])
    expect(lineSegments).not.toHaveBeenCalled()
    expect(solid.geometricExtents.max).toMatchObject({ x: 4, y: 6, z: 5 })
  })

  it('uses the wireframe for wireframe mode or unsupported faces', () => {
    const renderer = {
      context: { is2dWireframe: true },
      triangleMesh: jest.fn(),
      lineSegments: jest.fn()
    }
    new AcDb3dSolid({ sabBytes: new Uint8Array([1]) }).subWorldDraw(
      renderer as never
    )
    expect(renderer.triangleMesh).not.toHaveBeenCalled()
    expect(renderer.lineSegments).toHaveBeenCalledTimes(1)

    jest.mocked(acdbTessellateAcisGeometry).mockReturnValue({
      faces: [],
      triangles: [],
      diagnostics: ['unsupported face']
    })
    renderer.context.is2dWireframe = false
    new AcDb3dSolid({ sabBytes: new Uint8Array([1]) }).subWorldDraw(
      renderer as never
    )
    expect(renderer.triangleMesh).not.toHaveBeenCalled()
    expect(renderer.lineSegments).toHaveBeenCalledTimes(2)
  })

  it('draws REGION meshes and wireframes without treating them as solids', () => {
    const region = new AcDbRegion({ sabBytes: new Uint8Array([1]) })
    expect(region).not.toBeInstanceOf(AcDb3dSolid)
    expect(region.type).toBe('Region')
    expect(region.dxfTypeName).toBe('REGION')
    region.transformBy(new AcGeMatrix3d().makeTranslation(3, 4, 5))

    const renderer = {
      context: { is2dWireframe: false },
      triangleMesh: jest.fn(
        (_positions: Float64Array, _indices: Uint32Array) => ({})
      ),
      lineSegments: jest.fn()
    }
    region.subWorldDraw(renderer as never)
    expect(Array.from(renderer.triangleMesh.mock.calls[0]![0])).toEqual([
      3, 4, 5, 4, 4, 5, 3, 6, 5
    ])
    expect(region.geometricExtents.max).toMatchObject({ x: 4, y: 6, z: 5 })

    renderer.context.is2dWireframe = true
    region.subWorldDraw(renderer as never)
    expect(renderer.triangleMesh).toHaveBeenCalledTimes(1)
    expect(renderer.lineSegments).toHaveBeenCalledTimes(1)
  })

  it('uses a REGION wireframe when a face is unsupported', () => {
    jest.mocked(acdbTessellateAcisGeometry).mockReturnValue({
      faces: [],
      triangles: [],
      diagnostics: ['unsupported face']
    })
    const renderer = {
      context: { is2dWireframe: false },
      triangleMesh: jest.fn(),
      lineSegments: jest.fn()
    }
    new AcDbRegion({ sabBytes: new Uint8Array([1]) }).subWorldDraw(
      renderer as never
    )
    expect(renderer.triangleMesh).not.toHaveBeenCalled()
    expect(renderer.lineSegments).toHaveBeenCalledTimes(1)
  })

  it('draws SURFACE meshes and falls back to wireframes', () => {
    const surface = new AcDbSurface({ sabBytes: new Uint8Array([1]) })
    const renderer = {
      context: { is2dWireframe: false },
      triangleMesh: jest.fn(),
      lineSegments: jest.fn()
    }

    surface.subWorldDraw(renderer as never)
    expect(renderer.triangleMesh).toHaveBeenCalledTimes(1)
    expect(renderer.lineSegments).not.toHaveBeenCalled()

    jest.mocked(acdbTessellateAcisGeometry).mockReturnValue({
      faces: [],
      triangles: [],
      diagnostics: ['unsupported face']
    })
    const unsupported = new AcDbSurface({ sabBytes: new Uint8Array([1]) })
    unsupported.subWorldDraw(renderer as never)
    expect(renderer.lineSegments).toHaveBeenCalledTimes(1)
  })
})
