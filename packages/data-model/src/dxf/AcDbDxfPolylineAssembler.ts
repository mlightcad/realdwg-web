import type { AcGePoint3dLike } from '@mlightcad/geometry-engine'

import { AcDbDxfFiler } from '../base/AcDbDxfFiler.js'
import type { AcDbDxfPair } from '../base/AcDbDxfPair.js'
import { AcDb2dPolyline, AcDbPoly2dType } from '../entity/AcDb2dPolyline.js'
import { AcDb3dPolyline, AcDbPoly3dType } from '../entity/AcDb3dPolyline.js'
import type { AcDbEntity } from '../entity/AcDbEntity.js'
import { AcDbPolyFaceMesh } from '../entity/AcDbPolyFaceMesh.js'
import { AcDbPolygonMesh } from '../entity/AcDbPolygonMesh.js'
import {
  AcDbDxfPairArrayReader,
  acdbTypedValueToDxfPair
} from './AcDbDxfPairArrayReader.js'

/** DXF VERTEX flag: spline frame control point (skip when assembling path). */
const VERTEX_SPLINE_CONTROL_POINT = 16
/** DXF VERTEX flag: polyface mesh vertex/face bit. */
const VERTEX_POLYFACE = 128
/** DXF VERTEX flag: polyface mesh coordinate vertex (with POLYFACE). */
const VERTEX_POLYFACE_MESH_VERTEX = 64

/** DXF POLYLINE smooth surface type (group 75). */
const SMOOTH_QUADRATIC = 5
const SMOOTH_CUBIC = 6

interface PolylineVertexScratch {
  x: number
  y: number
  z: number
  bulge: number
  flag: number
  faces: number[]
}

interface PolylineHeaderScratch {
  objectId?: string
  ownerId?: string
  layer: string
  lineType: string
  colorIndex?: number
  trueColor?: number
  flag: number
  elevation: number
  /** Extrusion direction (210/220/230). Only 2D polylines use it. */
  normal: AcGePoint3dLike
  startWidth: number
  endWidth: number
  meshM: number
  meshN: number
  smoothType: number
  /**
   * Group-102 control strings (reactors, extension dictionary) and a bare 360,
   * read by `AcDbObject`.
   */
  controlPairs: AcDbDxfPair[]
  /** Common entity groups that {@link AcDbEntity} reads itself. */
  commonPairs: AcDbDxfPair[]
}

/**
 * Reads a POLYLINE header + following VERTEX entities until SEQEND and builds
 * the matching AcDb 2d/3d/mesh/polyface polyline (parity with
 * `AcDbEntityConverter.convertPolyline`).
 *
 * Expects the filer positioned just after the `(0, POLYLINE)` pair.
 * XData on the POLYLINE header (before VERTEX) is preserved on the result.
 */
export function acdbDxfInPolyline(filer: AcDbDxfFiler): AcDbEntity | null {
  const header = readPolylineHeader(filer)
  const xdataPairs = drainPolylineXDataPairs(filer)
  const vertices = readPolylineVertices(filer)
  const entity = assemblePolyline(header, vertices)
  // AcDbObject reads 102/360 only before the first common entity group.
  replayPolylinePairs(
    entity,
    [...header.controlPairs, ...header.commonPairs, ...xdataPairs],
    filer
  )
  return entity
}

/**
 * Drain XData groups (1000–1071) that sit on the POLYLINE header before the
 * first VERTEX / SEQEND. Without this, `readPolylineVertices` would discard
 * them while skipping non-zero group codes.
 */
function drainPolylineXDataPairs(filer: AcDbDxfFiler): AcDbDxfPair[] {
  const pairs: AcDbDxfPair[] = []
  while (!filer.atEndOfObject && !filer.atEof) {
    const peek = filer.peekItem()
    if (!peek) break
    const code = Number(peek.code)
    if (code === 0) break
    if (code < 1000 || code > 1071) break
    const item = filer.readItem()
    if (!item) break
    pairs.push(acdbTypedValueToDxfPair(item))
  }
  return pairs
}

/**
 * Hands control strings, common entity groups and XData of the header to the
 * reader every other entity uses. Runs even without pairs: `dxfIn` also applies
 * the DXF defaults, e.g. ByLayer when the color group is omitted.
 */
function replayPolylinePairs(
  entity: AcDbEntity,
  pairs: readonly AcDbDxfPair[],
  filer: AcDbDxfFiler
): void {
  const replay = AcDbDxfFiler.forReading(new AcDbDxfPairArrayReader(pairs), {
    database: filer.database
  })
  // The common-field loops stop at the first 1001, then dxfInXData
  // materializes AppId blocks onto the entity.
  entity.dxfIn(replay)
}

function readPolylineHeader(filer: AcDbDxfFiler): PolylineHeaderScratch {
  const header: PolylineHeaderScratch = {
    layer: '0',
    lineType: 'ByLayer',
    flag: 0,
    elevation: 0,
    normal: { x: 0, y: 0, z: 1 },
    startWidth: 0,
    endWidth: 0,
    meshM: 0,
    meshN: 0,
    smoothType: 0,
    controlPairs: [],
    commonPairs: []
  }

  while (!filer.atEndOfObject && !filer.atEof && !filer.atExtendedData) {
    const item = filer.readItem()
    if (!item) break
    const code = Number(item.code)
    const n = Number(item.value)
    switch (code) {
      case 5:
        header.objectId = String(item.value)
        break
      case 330:
        header.ownerId = String(item.value)
        break
      case 102:
        header.controlPairs.push(acdbTypedValueToDxfPair(item))
        readControlString(filer, header.controlPairs)
        break
      case 360:
        header.controlPairs.push(acdbTypedValueToDxfPair(item))
        break
      case 8:
        header.layer = String(item.value)
        break
      case 6:
        header.lineType = String(item.value)
        break
      case 62:
        header.colorIndex = n
        break
      case 420:
        header.trueColor = n
        break
      case 48: // linetype scale
      case 60: // visibility
      case 67: // paper space
      case 284: // shadow mode
      case 347: // material
      case 370: // lineweight
      case 380: // plot style name type
      case 390: // plot style
      case 440: // transparency
        header.commonPairs.push(acdbTypedValueToDxfPair(item))
        break
      case 70:
        header.flag = n
        break
      case 10:
      case 20:
        // Dummy XY for legacy 2d polyline elevation plane.
        break
      case 30:
        header.elevation = n
        break
      case 40:
        header.startWidth = n
        break
      case 41:
        header.endWidth = n
        break
      case 71:
        header.meshM = n
        break
      case 72:
        header.meshN = n
        break
      case 75:
        header.smoothType = n
        break
      case 210:
        header.normal.x = n
        break
      case 220:
        header.normal.y = n
        break
      case 230:
        header.normal.z = n
        break
      case 100:
        // AcDbEntity / AcDb2dPolyline / AcDb3dPolyline / mesh markers
        break
      default:
        // Tolerate unknown POLYLINE fields until the next object.
        break
    }
  }

  return header
}

/**
 * Copies the pairs of a control string whose opening 102 was just read, up to
 * and including the matching closing 102. Its 330 groups are reactors, not the
 * owner.
 */
function readControlString(filer: AcDbDxfFiler, pairs: AcDbDxfPair[]) {
  let depth = 1
  while (depth > 0 && !filer.atEndOfObject && !filer.atEof) {
    const item = filer.readItem()
    if (!item) break
    pairs.push(acdbTypedValueToDxfPair(item))
    if (Number(item.code) === 102) {
      const value = String(item.value)
      depth += value === '}' || value === '' ? -1 : 1
    }
  }
}

function readPolylineVertices(filer: AcDbDxfFiler): PolylineVertexScratch[] {
  const vertices: PolylineVertexScratch[] = []

  while (!filer.atEof) {
    const peek = filer.peekItem()
    if (!peek) break
    if (Number(peek.code) !== 0) {
      // Leftover header/XData pairs should already be consumed; stop rather
      // than discarding unknown groups.
      break
    }

    const name = String(peek.value).toUpperCase()
    if (name === 'SEQEND') {
      filer.readItem()
      filer.skipToEndOfObject()
      break
    }
    if (name === 'ENDSEC' || name === 'ENDBLK' || name === 'EOF') {
      break
    }
    if (name !== 'VERTEX') {
      // Unexpected sibling — leave for the caller.
      break
    }

    filer.readItem() // consume (0, VERTEX)
    vertices.push(readOneVertex(filer))
  }

  return vertices
}

function readOneVertex(filer: AcDbDxfFiler): PolylineVertexScratch {
  const vertex: PolylineVertexScratch = {
    x: 0,
    y: 0,
    z: 0,
    bulge: 0,
    flag: 0,
    faces: []
  }
  // Face indices may arrive as 71–74 (AutoCAD) or 10–13 ints (our dxfOut).
  const faceFrom71: number[] = []
  const faceFrom10: number[] = []

  while (!filer.atEndOfObject && !filer.atEof && !filer.atExtendedData) {
    const item = filer.readItem()
    if (!item) break
    const code = Number(item.code)
    const n = Number(item.value)
    switch (code) {
      case 10:
        vertex.x = n
        faceFrom10[0] = Math.trunc(n)
        break
      case 20:
        vertex.y = n
        break
      case 30:
        vertex.z = n
        break
      case 11:
        faceFrom10[1] = Math.trunc(n)
        break
      case 12:
        faceFrom10[2] = Math.trunc(n)
        break
      case 13:
        faceFrom10[3] = Math.trunc(n)
        break
      case 42:
        vertex.bulge = n
        break
      case 70:
        vertex.flag = n
        break
      case 71:
        faceFrom71[0] = Math.trunc(n)
        break
      case 72:
        faceFrom71[1] = Math.trunc(n)
        break
      case 73:
        faceFrom71[2] = Math.trunc(n)
        break
      case 74:
        faceFrom71[3] = Math.trunc(n)
        break
      default:
        break
    }
  }

  const isFace =
    !!(vertex.flag & VERTEX_POLYFACE) &&
    !(vertex.flag & VERTEX_POLYFACE_MESH_VERTEX)
  if (isFace) {
    const source = faceFrom71.length > 0 ? faceFrom71 : faceFrom10
    vertex.faces = source.filter(v => v !== 0 && v != null)
  }

  return vertex
}

function assemblePolyline(
  header: PolylineHeaderScratch,
  rawVertices: PolylineVertexScratch[]
): AcDbEntity {
  const isClosed = !!(header.flag & 0x01)
  const is3dPolyline = !!(header.flag & 0x08)
  const isPolygonMesh = !!(header.flag & 0x10)
  const isPolyfaceMesh = !!(header.flag & 0x40)
  const isClosedN = !!(header.flag & 0x20)

  const vertices: AcGePoint3dLike[] = []
  const bulges: number[] = []
  const faces: number[][] = []

  for (const vertex of rawVertices) {
    if (vertex.flag & VERTEX_SPLINE_CONTROL_POINT) continue

    if (isPolyfaceMesh && vertex.flag & VERTEX_POLYFACE) {
      if (!(vertex.flag & VERTEX_POLYFACE_MESH_VERTEX)) {
        if (vertex.faces.length >= 3) {
          faces.push([...vertex.faces])
        }
      } else {
        vertices.push({ x: vertex.x, y: vertex.y, z: vertex.z })
        bulges.push(vertex.bulge)
      }
    } else {
      vertices.push({ x: vertex.x, y: vertex.y, z: vertex.z })
      bulges.push(vertex.bulge)
    }
  }

  let entity: AcDbEntity

  if (isPolygonMesh) {
    entity = new AcDbPolygonMesh(
      header.meshM,
      header.meshN,
      vertices,
      isClosed,
      isClosedN
    )
  } else if (isPolyfaceMesh) {
    entity = new AcDbPolyFaceMesh(vertices, faces)
  } else if (is3dPolyline) {
    let polyType = AcDbPoly3dType.SimplePoly
    if (header.flag & 0x04) {
      if (header.smoothType === SMOOTH_CUBIC) {
        polyType = AcDbPoly3dType.CubicSplinePoly
      } else if (header.smoothType === SMOOTH_QUADRATIC) {
        polyType = AcDbPoly3dType.QuadSplinePoly
      }
    }
    entity = new AcDb3dPolyline(polyType, vertices, isClosed)
  } else {
    let polyType = AcDbPoly2dType.SimplePoly
    if (header.flag & 0x02) {
      polyType = AcDbPoly2dType.FitCurvePoly
    } else if (header.flag & 0x04) {
      if (header.smoothType === SMOOTH_CUBIC) {
        polyType = AcDbPoly2dType.CubicSplinePoly
      } else if (header.smoothType === SMOOTH_QUADRATIC) {
        polyType = AcDbPoly2dType.QuadSplinePoly
      }
    }
    const polyline = new AcDb2dPolyline(
      polyType,
      vertices,
      header.elevation,
      isClosed,
      header.startWidth,
      header.endWidth,
      bulges
    )
    const { x, y, z } = header.normal
    if (x * x + y * y + z * z > 0) {
      polyline.normal = header.normal
    }
    entity = polyline
  }

  applyCommon(entity, header)
  return entity
}

function applyCommon(entity: AcDbEntity, header: PolylineHeaderScratch) {
  if (header.objectId) entity.objectId = header.objectId
  if (header.ownerId) entity.ownerId = header.ownerId
  entity.layer = header.layer
  entity.lineType = header.lineType
  if (header.colorIndex != null) entity.color.colorIndex = header.colorIndex
  if (header.trueColor != null) entity.color.setRGBValue(header.trueColor)
}
