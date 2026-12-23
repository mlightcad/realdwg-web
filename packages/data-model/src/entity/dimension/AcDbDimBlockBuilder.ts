import { AcCmColor } from '@mlightcad/common'
import {
  AcGePoint3d,
  AcGePoint3dLike,
  AcGeVector3d,
  AcGeVector3dLike
} from '@mlightcad/geometry-engine'
import {
  AcGiArrowType,
  AcGiLineWeight,
  AcGiMTextAttachmentPoint
} from '@mlightcad/graphic-interface'

import type { AcDbObject } from '../../base/AcDbObject.js'
import { AcDbBlockTableRecord } from '../../database/AcDbBlockTableRecord.js'
import { AcDbDatabase } from '../../database/AcDbDatabase.js'
import {
  AcDbDimStyleTableRecord,
  AcDbDimTextVertical
} from '../../database/AcDbDimStyleTableRecord.js'
import { ByBlock, ByLayer } from '../../misc/AcDbConstants.js'
import { AcDbDataGenerator } from '../../misc/AcDbDataGenerator.js'
import { acdbDecodeDimStyleColor } from '../../misc/AcDbMLeaderStyleColorCodec.js'
import { AcDbArc } from '../AcDbArc.js'
import { AcDbBlockReference } from '../AcDbBlockReference.js'
import type { AcDbEntity } from '../AcDbEntity.js'
import { AcDbLine } from '../AcDbLine.js'
import { AcDbMText } from '../AcDbMText.js'
import { acdbDimFeatureScale } from './AcDbDimFeatureScale.js'
import { acdbResolveDimensionAnnotation } from './AcDbDimMeasurementFormat.js'

export { acdbDimFeatureScale }

/** Closed filled uses empty dimblk in AutoCAD; we store geometry under this BTR name. */
export const CLOSED_FILLED_ARROW_BLOCK = '_CLOSEDFILLED'

/** Block inserted at the dimension line ends when DIMTSZ asks for ticks. */
export const OBLIQUE_TICK_BLOCK = '_OBLIQUE'

export function acdbResolveArrowBlockName(
  dimblk: string | undefined | null
): string {
  if (
    dimblk == null ||
    dimblk === '' ||
    dimblk === AcGiArrowType.ClosedFilled
  ) {
    return CLOSED_FILLED_ARROW_BLOCK
  }
  if (dimblk === AcGiArrowType.None || dimblk.toUpperCase() === '_NONE') {
    return ''
  }
  return dimblk
}

/**
 * Resolves the block drawn at an end of a linear, radius or diameter
 * dimension line. A non-zero DIMTSZ replaces the arrowheads, including custom
 * arrow blocks, with oblique strokes.
 */
export function acdbResolveDimTerminatorBlockName(
  style: AcDbDimStyleTableRecord,
  dimblk: string | undefined | null
): string {
  return style.dimtsz > 0
    ? OBLIQUE_TICK_BLOCK
    : acdbResolveArrowBlockName(dimblk)
}

export function acdbEnsureDimArrowBlocks(
  db: AcDbDatabase,
  style: AcDbDimStyleTableRecord
) {
  const generator = new AcDbDataGenerator(db)
  const names = new Set<string>()
  if (style.dimsah === 0) {
    names.add(acdbResolveArrowBlockName(style.dimblk))
  } else {
    names.add(acdbResolveArrowBlockName(style.dimblk1))
    names.add(acdbResolveArrowBlockName(style.dimblk2))
  }
  names.add(acdbResolveArrowBlockName(style.dimldrblk))
  if (style.dimtsz > 0) names.add(OBLIQUE_TICK_BLOCK)
  for (const name of names) {
    if (name) generator.ensureArrowBlock(name)
  }
}

/**
 * Maps DIMCLRD / DIMCLRE / DIMCLRT onto {@link AcCmColor}.
 *
 * LibreDWG may hand back a CMC object or a packed CMC int32 rather than a
 * plain ACI; those must be decoded or MTEXT construction throws
 * `ACI not in range [0, 256]` (NaN colorIndex).
 */
function colorFromDimAci(aci: unknown): AcCmColor {
  return acdbDecodeDimStyleColor(aci)
}

/**
 * Line drawn by a dimension. `extension` stands for center marks, which use
 * the extension line color and lineweight but no DIMLTEX1 / DIMLTEX2.
 */
export type AcDbDimLineKind =
  | 'dimension'
  | 'extension'
  | 'extension1'
  | 'extension2'

/**
 * Resolves the linetype and lineweight a dimension style gives to a line.
 *
 * @param style - Effective dimension style
 * @param kind - Line being drawn
 * @returns Linetype name (or `ByLayer` / `ByBlock`) and lineweight
 */
export function acdbResolveDimLineProperties(
  style: AcDbDimStyleTableRecord,
  kind: AcDbDimLineKind = 'dimension'
): { lineType: string; lineWeight: AcGiLineWeight } {
  let lineType = ''
  if (kind === 'dimension') lineType = style.dimltype
  else if (kind === 'extension1') lineType = style.dimltex1
  else if (kind === 'extension2') lineType = style.dimltex2

  const upperName = lineType?.toUpperCase()
  if (!upperName || upperName === 'BYBLOCK') lineType = ByBlock
  else if (upperName === 'BYLAYER') lineType = ByLayer

  const lineWeight = kind === 'dimension' ? style.dimlwd : style.dimlwe
  return { lineType, lineWeight: lineWeight ?? AcGiLineWeight.ByBlock }
}

/**
 * Sets the line properties of an entity in a generated dimension block, so
 * that it does not pick up CELTYPE, CELWEIGHT or CELTSCALE.
 */
function applyDimLineProperties(
  entity: AcDbEntity,
  properties: { lineType: string; lineWeight: AcGiLineWeight }
) {
  entity.lineType = properties.lineType
  entity.lineWeight = properties.lineWeight
  // Replaced by the scale of the dimension once the block is complete.
  entity.linetypeScale = 1
}

export function acdbCreateDimLineEntity(
  start: AcGePoint3dLike,
  end: AcGePoint3dLike,
  style: AcDbDimStyleTableRecord,
  kind: AcDbDimLineKind = 'dimension'
): AcDbLine {
  const line = new AcDbLine(start, end)
  line.layer = '0'
  line.color = colorFromDimAci(
    kind === 'dimension' ? style.dimclrd : style.dimclre
  )
  applyDimLineProperties(line, acdbResolveDimLineProperties(style, kind))
  return line
}

/**
 * Creates the INSERT of an arrowhead or tick. It takes the color and
 * lineweight of the dimension line, but not its linetype.
 */
export function acdbCreateDimArrowInsert(
  pos: AcGePoint3dLike,
  rotation: number,
  scale: number,
  blockName: string,
  style: AcDbDimStyleTableRecord
): AcDbBlockReference | null {
  if (!blockName) return null
  const insert = new AcDbBlockReference(blockName)
  insert.position = pos
  insert.rotation = rotation
  insert.scaleFactors = { x: scale, y: scale, z: scale }
  insert.layer = '0'
  insert.color = colorFromDimAci(style.dimclrd)
  applyDimLineProperties(insert, {
    lineType: ByBlock,
    lineWeight: acdbResolveDimLineProperties(style).lineWeight
  })
  return insert
}

/**
 * Insert scale of the blocks at the ends of linear, radius and diameter
 * dimension lines. DIMTSZ measures half the extent of the oblique stroke,
 * so the unit sized tick block is inserted at twice that size.
 */
export function acdbArrowScaleFromStyle(
  style: AcDbDimStyleTableRecord,
  entity?: AcDbObject
): number {
  if (style.dimtsz > 0) {
    return style.dimtsz * 2 * acdbDimFeatureScale(style, entity)
  }
  return acdbArrowheadScaleFromStyle(style, entity)
}

/**
 * Insert scale of arrowheads on angular and arc length dimensions, which
 * DIMTSZ does not apply to.
 */
export function acdbArrowheadScaleFromStyle(
  style: AcDbDimStyleTableRecord,
  entity?: AcDbObject
): number {
  return style.dimasz * acdbDimFeatureScale(style, entity)
}

export function acdbTextHeightFromStyle(
  style: AcDbDimStyleTableRecord,
  entity?: AcDbObject
): number {
  return style.dimtxt * acdbDimFeatureScale(style, entity)
}

export function acdbCreateDimMText(options: {
  contents: string
  position: AcGePoint3dLike
  rotation: number
  style: AcDbDimStyleTableRecord
  attachmentPoint?: AcGiMTextAttachmentPoint
  entity?: AcDbObject
}): AcDbMText | null {
  if (!options.contents) return null
  const mtext = new AcDbMText()
  mtext.layer = '0'
  mtext.color = colorFromDimAci(options.style.dimclrt)
  applyDimLineProperties(mtext, {
    lineType: ByBlock,
    lineWeight: AcGiLineWeight.ByBlock
  })
  mtext.location = options.position
  mtext.contents = options.contents
  mtext.height = acdbTextHeightFromStyle(options.style, options.entity)
  mtext.direction = {
    x: Math.cos(options.rotation),
    y: Math.sin(options.rotation),
    z: 0
  }
  mtext.styleName = options.style.dimtxsty
  mtext.attachmentPoint =
    options.attachmentPoint ?? attachmentFromDimTad(options.style.dimtad)
  return mtext
}

function attachmentFromDimTad(
  dimtad: AcDbDimTextVertical
): AcGiMTextAttachmentPoint {
  switch (dimtad) {
    case AcDbDimTextVertical.Above:
      return AcGiMTextAttachmentPoint.BottomCenter
    case AcDbDimTextVertical.Below:
      return AcGiMTextAttachmentPoint.TopCenter
    default:
      return AcGiMTextAttachmentPoint.MiddleCenter
  }
}

/**
 * Offset text position along the normal of the dimension line based on dimtad/dimgap.
 */
export function acdbOffsetTextAlongNormal(
  mid: AcGePoint3dLike,
  rotation: number,
  style: AcDbDimStyleTableRecord,
  entity?: AcDbObject
): AcGePoint3d {
  const gap =
    (style.dimgap >= 0 ? style.dimgap : 0) * acdbDimFeatureScale(style, entity)
  const height = acdbTextHeightFromStyle(style, entity)
  let offset = 0
  if (style.dimtad === AcDbDimTextVertical.Above) {
    offset = gap + height * 0.5
  } else if (style.dimtad === AcDbDimTextVertical.Below) {
    offset = -(gap + height * 0.5)
  } else if (style.dimtad === AcDbDimTextVertical.Outside) {
    offset = gap + height * 0.5
  }
  const nx = -Math.sin(rotation)
  const ny = Math.cos(rotation)
  return new AcGePoint3d(mid.x + nx * offset, mid.y + ny * offset, mid.z ?? 0)
}

export function acdbAppendCenterMark(
  block: AcDbBlockTableRecord,
  center: AcGePoint3dLike,
  style: AcDbDimStyleTableRecord,
  entity?: AcDbObject
) {
  const size = style.dimcen * acdbDimFeatureScale(style, entity)
  if (size === 0) return
  const abs = Math.abs(size)
  const c = new AcGePoint3d().copy(center)
  // Mark cross
  block.appendEntity(
    acdbCreateDimLineEntity(
      { x: c.x - abs, y: c.y, z: c.z },
      { x: c.x + abs, y: c.y, z: c.z },
      style,
      'extension'
    )
  )
  block.appendEntity(
    acdbCreateDimLineEntity(
      { x: c.x, y: c.y - abs, z: c.z },
      { x: c.x, y: c.y + abs, z: c.z },
      style,
      'extension'
    )
  )
  // dimcen < 0 also draws circle mark lines to radius (simplified: longer arms)
  if (size < 0) {
    const long = abs * 2
    block.appendEntity(
      acdbCreateDimLineEntity(
        { x: c.x - long, y: c.y, z: c.z },
        { x: c.x + long, y: c.y, z: c.z },
        style,
        'extension'
      )
    )
    block.appendEntity(
      acdbCreateDimLineEntity(
        { x: c.x, y: c.y - long, z: c.z },
        { x: c.x, y: c.y + long, z: c.z },
        style,
        'extension'
      )
    )
  }
}

export function acdbCreateEmptyDimBlock(
  blockName: string
): AcDbBlockTableRecord {
  const block = new AcDbBlockTableRecord()
  block.name = blockName
  return block
}

export function acdbBuildAnnotationText(
  measured: number,
  dimensionText: string | null | undefined,
  style: AcDbDimStyleTableRecord,
  kind: 'linear' | 'angular' | 'radial' | 'diametric'
): string {
  return acdbResolveDimensionAnnotation(measured, dimensionText, style, kind)
}

/**
 * Create a dimension-line arc for angular dimensions.
 */
export function acdbCreateDimArcEntity(
  center: AcGePoint3dLike,
  radius: number,
  startAngle: number,
  endAngle: number,
  style: AcDbDimStyleTableRecord
): AcDbArc {
  const arc = new AcDbArc(center, radius, startAngle, endAngle)
  arc.layer = '0'
  arc.color = colorFromDimAci(style.dimclrd)
  applyDimLineProperties(arc, acdbResolveDimLineProperties(style))
  return arc
}

export function acdbUnitVectorFromAngle(angle: number): AcGeVector3d {
  return new AcGeVector3d(Math.cos(angle), Math.sin(angle), 0)
}

export function acdbAngleOfPoints(
  from: AcGePoint3dLike,
  to: AcGePoint3dLike
): number {
  return Math.atan2(to.y - from.y, to.x - from.x)
}

function acdbNormalizeAngle0To2Pi(angle: number): number {
  let v = angle
  while (v < 0) v += Math.PI * 2
  while (v >= Math.PI * 2) v -= Math.PI * 2
  return v
}

function acdbCcwContainsAngle(
  start: number,
  end: number,
  point: number
): boolean {
  if (start <= end) return point >= start && point <= end
  return point >= start || point <= end
}

/**
 * Resolve the CCW angular sweep from ray1→ray2 that contains `arcPoint`.
 * When the arc point lies on the complementary (major) arc, the start/end
 * rays are swapped so measurement matches drawn geometry.
 */
export function acdbResolveAngularSweep(options: {
  center: AcGePoint3dLike
  xLine1: AcGePoint3dLike
  xLine2: AcGePoint3dLike
  arcPoint: AcGePoint3dLike
}): { start: number; end: number; sweep: number; swapped: boolean } {
  const a1 = acdbAngleOfPoints(options.center, options.xLine1)
  const a2 = acdbAngleOfPoints(options.center, options.xLine2)
  const arcAngle = acdbAngleOfPoints(options.center, options.arcPoint)
  let start = a1
  let end = a2
  const ns = acdbNormalizeAngle0To2Pi(start)
  const ne = acdbNormalizeAngle0To2Pi(end)
  const na = acdbNormalizeAngle0To2Pi(arcAngle)
  const swapped = !acdbCcwContainsAngle(ns, ne, na)
  if (swapped) {
    start = a2
    end = a1
  }
  let sweep = end - start
  while (sweep < 0) sweep += Math.PI * 2
  while (sweep > Math.PI * 2) sweep -= Math.PI * 2
  return { start, end, sweep, swapped }
}

export function acdbPointAt(
  origin: AcGePoint3dLike,
  angle: number,
  distance: number
): AcGePoint3d {
  return new AcGePoint3d(
    origin.x + Math.cos(angle) * distance,
    origin.y + Math.sin(angle) * distance,
    origin.z ?? 0
  )
}

export function acdbMidPoint(
  a: AcGePoint3dLike,
  b: AcGePoint3dLike
): AcGePoint3d {
  return new AcGePoint3d(
    (a.x + b.x) / 2,
    (a.y + b.y) / 2,
    ((a.z ?? 0) + (b.z ?? 0)) / 2
  )
}

/** Arrow blocks that the dimension line runs through to the arrow point. */
const ARROWS_ON_FULL_LINE = new Set([
  '',
  '_ARCHTICK',
  '_DOTSMALL',
  '_INTEGRAL',
  '_NONE',
  '_OBLIQUE',
  '_SMALL'
])

/**
 * Returns the length an arrowhead takes up on the dimension line. AutoCAD
 * ends the line at the back of the arrowhead, except for ticks and other
 * small symbols centered on the arrow point.
 *
 * @param blockName - Resolved arrow block name; empty when there is no arrow
 * @param scale - Insert scale of the arrow block
 */
export function acdbDimArrowLength(blockName: string, scale: number): number {
  return ARROWS_ON_FULL_LINE.has(blockName.toUpperCase()) ? 0 : scale
}

/** One end of a dimension line. */
export interface AcDbDimLineEnd {
  /** Resolved arrow block name. */
  arrow: string
  /** DIMSD1 / DIMSD2: this half of the line and its arrowhead are not drawn. */
  suppressed: boolean
}

/**
 * Appends a straight dimension line with its arrowheads. The line ends at
 * the back of an arrowhead, but runs through ticks.
 *
 * @param extension - Length the line continues beyond ticks (DIMDLE)
 */
export function acdbAppendDimLineWithArrows(
  block: AcDbBlockTableRecord,
  start: AcGePoint3dLike,
  end: AcGePoint3dLike,
  ends: { start: AcDbDimLineEnd; end: AcDbDimLineEnd },
  scale: number,
  style: AcDbDimStyleTableRecord,
  extension = 0
) {
  const from = new AcGePoint3d().copy(start)
  const to = new AcGePoint3d().copy(end)
  const direction = new AcGeVector3d().subVectors(to, from)
  const length = direction.length()
  if (length > 0) direction.multiplyScalar(1 / length)

  const inset = (arrow: string) => {
    const arrowLength = acdbDimArrowLength(arrow, scale)
    return arrowLength > 0 ? arrowLength : -extension
  }
  let startInset = inset(ends.start.arrow)
  let endInset = inset(ends.end.arrow)
  if (Math.max(startInset, 0) + Math.max(endInset, 0) >= length) {
    // The arrowheads overlap, so there is no room for a shorter line.
    startInset = Math.min(startInset, 0)
    endInset = Math.min(endInset, 0)
  }
  const lineStart = from
    .clone()
    .add(direction.clone().multiplyScalar(startInset))
  const lineEnd = to.clone().add(direction.clone().multiplyScalar(-endInset))
  const mid = acdbMidPoint(from, to)
  const addLine = (a: AcGePoint3d, b: AcGePoint3d) =>
    block.appendEntity(acdbCreateDimLineEntity(a, b, style))
  if (!ends.start.suppressed && !ends.end.suppressed) {
    addLine(lineStart, lineEnd)
  } else if (!ends.start.suppressed) {
    addLine(lineStart, mid)
  } else if (!ends.end.suppressed) {
    addLine(mid, lineEnd)
  }

  const angle = Math.atan2(direction.y, direction.x)
  const addArrow = (
    dimEnd: AcDbDimLineEnd,
    position: AcGePoint3d,
    rotation: number
  ) => {
    if (dimEnd.suppressed) return
    const arrow = acdbCreateDimArrowInsert(
      position,
      rotation,
      scale,
      dimEnd.arrow,
      style
    )
    if (arrow) block.appendEntity(arrow)
  }
  addArrow(ends.start, from, angle + Math.PI)
  addArrow(ends.end, to, angle)
}

/**
 * Appends the dimension arc of an angular or arc length dimension with its
 * arrowheads. The arc ends at the back of the arrowheads, which lie on the
 * chord between that point and the arrow point.
 *
 * @param arc - Arc between the arrow points, counterclockwise
 * @param ends - Its ends; `start` belongs to the start angle
 */
export function acdbAppendDimArcWithArrows(
  block: AcDbBlockTableRecord,
  arc: {
    center: AcGePoint3dLike
    radius: number
    start: number
    end: number
    sweep: number
  },
  ends: { start: AcDbDimLineEnd; end: AcDbDimLineEnd },
  scale: number,
  style: AcDbDimStyleTableRecord
) {
  const { center, radius, start, end, sweep } = arc
  const inset = (arrow: string) => {
    const half = acdbDimArrowLength(arrow, scale) / (2 * radius)
    return half < 1 ? 2 * Math.asin(half) : Infinity
  }
  let startInset = inset(ends.start.arrow)
  let endInset = inset(ends.end.arrow)
  if (startInset + endInset >= sweep) {
    startInset = 0
    endInset = 0
  }

  const mid = start + sweep / 2
  const addArc = (from: number, to: number) =>
    block.appendEntity(acdbCreateDimArcEntity(center, radius, from, to, style))
  if (!ends.start.suppressed && !ends.end.suppressed) {
    addArc(start + startInset, end - endInset)
  } else if (!ends.start.suppressed) {
    addArc(start + startInset, mid)
  } else if (!ends.end.suppressed) {
    addArc(mid, end - endInset)
  }

  const addArrow = (
    dimEnd: AcDbDimLineEnd,
    angle: number,
    rotation: number
  ) => {
    if (dimEnd.suppressed) return
    const arrow = acdbCreateDimArrowInsert(
      acdbPointAt(center, angle, radius),
      rotation,
      scale,
      dimEnd.arrow,
      style
    )
    if (arrow) block.appendEntity(arrow)
  }
  addArrow(ends.start, start, start - Math.PI / 2 + startInset / 2)
  addArrow(ends.end, end, end + Math.PI / 2 - endInset / 2)
}

/**
 * Gives the entities of a generated dimension block the linetype scale of the
 * dimension, like AutoCAD, so that changing it changes the dash spacing.
 *
 * @returns The block
 */
export function acdbApplyDimLinetypeScale(
  block: AcDbBlockTableRecord,
  dimension: AcDbEntity
): AcDbBlockTableRecord {
  const scale = dimension.linetypeScale
  for (const entity of block.newIterator()) {
    entity.linetypeScale = scale
  }
  return block
}

/**
 * Allocates the next free anonymous dimension block name (`*D{n}`).
 *
 * @param db - Database whose block table is scanned.
 * @returns A `*D{n}` name one greater than the largest existing one.
 */
export function acdbAllocateDimBlockName(db: AcDbDatabase): string {
  let maxNum = 0
  for (const block of db.tables.blockTable.newIterator()) {
    const name = block.name
    if (!name.startsWith('*D')) continue
    const num = Number(name.slice(2))
    if (Number.isInteger(num) && num > maxNum) maxNum = num
  }
  return `*D${maxNum + 1}`
}

/**
 * Removes an anonymous dimension block and erases its entities.
 *
 * `blockTable.remove` alone leaves the child entities registered in the
 * database, so they are removed from the block record first.
 *
 * @param db - Database owning the block.
 * @param blockName - Name of the block to drop. Missing blocks are ignored.
 */
export function acdbDisposeDimBlock(db: AcDbDatabase, blockName: string) {
  const btr = db.tables.blockTable.getAt(blockName)
  if (!btr) return
  const ids: string[] = []
  for (const entity of btr.newIterator()) {
    ids.push(entity.objectId)
  }
  if (ids.length > 0) btr.removeEntity(ids)
  db.tables.blockTable.remove(blockName)
}

/**
 * Normalizes a text angle into (-π/2, π/2] so dimension text never reads
 * upside down, matching AutoCAD's aligned dimension text.
 */
export function acdbReadableTextAngle(angle: number): number {
  let v = Math.atan2(Math.sin(angle), Math.cos(angle))
  if (v > Math.PI / 2 + 1e-9) v -= Math.PI
  else if (v <= -Math.PI / 2 + 1e-9) v += Math.PI
  return v
}

/**
 * Returns the point where a leader from `from` should stop before reaching
 * dimension text centered at `text`, leaving the DIMGAP clearance.
 */
export function acdbLeaderEndBeforeText(
  from: AcGePoint3dLike,
  text: AcGePoint3dLike,
  style: AcDbDimStyleTableRecord,
  entity?: AcDbObject
): AcGePoint3d {
  const clearance =
    (style.dimgap >= 0 ? style.dimgap : 0) *
      acdbDimFeatureScale(style, entity) +
    acdbTextHeightFromStyle(style, entity) * 0.5
  const end = new AcGePoint3d().copy(text)
  const dir = new AcGeVector3d().subVectors(end, from)
  const length = dir.length()
  if (length <= clearance) return end
  return end.sub(dir.multiplyScalar(clearance / length))
}

/**
 * Re-places the dimension arc point of an angular or arc length dimension
 * so the dimension arc runs under text dragged to `text` (DIMTMOVE 0).
 *
 * @param center - Center of the dimension arc.
 * @param arcPoint - Arc point updated in place.
 * @param text - New text position.
 * @param textRadialOffset - Distance from the arc to the text center.
 */
export function acdbMoveArcPointUnderText(
  center: AcGePoint3dLike,
  arcPoint: AcGePoint3d,
  text: AcGePoint3dLike,
  textRadialOffset: number
) {
  const direction = new AcGeVector3d().subVectors(text, center)
  const distance = direction.length()
  if (distance < 1e-9) return
  const radius = Math.max(distance - textRadialOffset, distance * 0.1)
  arcPoint.copy(center).add(direction.multiplyScalar(radius / distance))
}

/**
 * Appends a leader line from `from` to text placed at a user-defined
 * position (DIMTMOVE 1), when the text is farther than one arrow size away.
 */
export function acdbAppendLeaderToText(
  block: AcDbBlockTableRecord,
  from: AcGePoint3dLike,
  text: AcGePoint3dLike,
  style: AcDbDimStyleTableRecord,
  entity?: AcDbObject
) {
  const start = new AcGePoint3d().copy(from)
  if (start.distanceTo(text) <= acdbArrowScaleFromStyle(style, entity)) return
  block.appendEntity(
    acdbCreateDimLineEntity(
      start,
      acdbLeaderEndBeforeText(start, text, style, entity),
      style
    )
  )
}

/**
 * Appends the dimension line AutoCAD draws for radius and diameter text kept
 * at a user position as horizontal text (DIMTIH / DIMTOH): from the arrowhead
 * along the dimension line to the knee level with the text, then a
 * horizontal landing one arrow size long toward the text.
 *
 * @param block - Dimension block receiving the lines.
 * @param arrowPoint - Arrowhead tip on the measured curve.
 * @param direction - Direction of the dimension line through `arrowPoint`.
 * @param text - User text position.
 * @param style - Effective dimension style.
 * @param entity - Dimension owning the block (annotation scale lookup).
 * @param arrowLength - Length of the arrowhead at `arrowPoint`, which the
 *   line leaves free.
 */
export function acdbAppendRadialTextLanding(
  block: AcDbBlockTableRecord,
  arrowPoint: AcGePoint3dLike,
  direction: AcGeVector3dLike,
  text: AcGePoint3dLike,
  style: AcDbDimStyleTableRecord,
  entity?: AcDbObject,
  arrowLength = 0
) {
  const start = new AcGePoint3d().copy(arrowPoint)
  const dir = new AcGeVector3d(direction.x, direction.y, 0)
  if (dir.lengthSq() < 1e-18) return
  dir.normalize()
  const offset = new AcGeVector3d(text.x - start.x, text.y - start.y, 0)
  // Horizontal text: knee is where the dimension line meets the text height.
  // Near-horizontal lines never reach a different Y, and a tiny dir.y makes
  // offset.y / dir.y explode, so fall back to the orthogonal projection.
  const projected = offset.dot(dir)
  let along = projected
  if (Math.abs(dir.y) > 1e-3) {
    const alongY = offset.y / dir.y
    if (Number.isFinite(alongY) && Math.abs(alongY - projected) < 1e6) {
      along = alongY
    }
  }
  const knee = start.clone().add(dir.clone().multiplyScalar(along))
  if (along > arrowLength) start.add(dir.multiplyScalar(arrowLength))
  if (start.distanceTo(knee) > 1e-9) {
    block.appendEntity(acdbCreateDimLineEntity(start, knee, style))
  }
  const landing = style.dimasz * acdbDimFeatureScale(style, entity)
  const end = new AcGePoint3d(
    knee.x + (text.x >= knee.x ? landing : -landing),
    knee.y,
    knee.z
  )
  block.appendEntity(acdbCreateDimLineEntity(knee, end, style))
}

/**
 * Swings `point` around `center` toward `toward`, keeping its distance from
 * the center (radius and diameter chord grips stay on the circle).
 *
 * @param center - Circle center.
 * @param point - Point on the circle, updated in place.
 * @param toward - Location that sets the new direction from the center.
 */
export function acdbRotatePointAroundCenter(
  center: AcGePoint3dLike,
  point: AcGePoint3d,
  toward: AcGePoint3dLike
) {
  const radius = point.distanceTo(center)
  const direction = new AcGeVector3d().subVectors(toward, center)
  if (radius < 1e-9 || direction.lengthSq() < 1e-18) return
  point.copy(center).add(direction.normalize().multiplyScalar(radius))
}

/**
 * Leader length for radius/diameter text dragged `distance` from the center
 * of a circle of `radius`: zero inside the circle, otherwise the part of the
 * drag beyond the circle minus the horizontal landing drawn before the text.
 */
export function acdbLeaderLengthToText(
  distance: number,
  radius: number,
  style: AcDbDimStyleTableRecord,
  entity?: AcDbObject
): number {
  if (distance <= radius) return 0
  const landing = style.dimasz * acdbDimFeatureScale(style, entity) * 2
  return Math.max(distance - radius - landing, 1e-6)
}
