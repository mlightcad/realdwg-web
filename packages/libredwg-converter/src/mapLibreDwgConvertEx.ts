import type {
  DwgDatabase,
  DwgEntity,
  DwgMTextEntity,
  DwgSplineEntity
} from '@mlightcad/libredwg-web'
import { LibreDwg } from '@mlightcad/libredwg-web'

type LibreDwgInstance = NonNullable<Awaited<ReturnType<typeof LibreDwg.create>>>

/** CMC method bytes (high byte of a packed colour). */
const CMC_BYLAYER = 0xc0
const CMC_BYBLOCK = 0xc1
const CMC_BYCOLOR = 0xc2
const CMC_BYACI = 0xc3
const CMC_FOREGROUND = 0xc5
const CMC_NONE = 0xc8

/** LibreDWG R2013+ splineflags: bit 0 = fit-point method. */
const SPLINEFLAGS_FIT_METHOD = 1

/** knotparam 15 forces a control-point spline, matching dwg-converter. */
const KNOTPARAM_CONTROL_POINTS = 15

/**
 * LibreDWG spline fields used to rebuild the same `flags` value that
 * commercial `dwg-converter` `parseSpline` writes.
 */
export interface AcDbLibreDwgSplineFlagFields {
  flag?: number | null
  splineflags?: number | null
  knotparam?: number | null
  scenario?: number | null
  closed_b?: number | boolean | null
  periodic?: number | boolean | null
  rational?: number | boolean | null
  weighted?: number | boolean | null
}

/** Packed CMC as returned by LibreDWG dynapi `bg_fill_color`. */
export interface AcDbLibreDwgCmcColor {
  index?: number | null
  rgb?: number | null
  method?: number | null
}

function bitSet(value: number | boolean | null | undefined): boolean {
  return value === true || Number(value ?? 0) !== 0
}

function resolveDwgSplineScenario(
  fields: AcDbLibreDwgSplineFlagFields
): number {
  let scenario = Number(fields.scenario ?? 0)
  const splineflags = Number(fields.splineflags ?? 0) >>> 0
  const knotparam = Number(fields.knotparam ?? 0)
  // Same sequential overrides as dwg-converter parseSpline.
  if ((splineflags & SPLINEFLAGS_FIT_METHOD) !== 0) scenario = 2
  if (knotparam === KNOTPARAM_CONTROL_POINTS) scenario = 1
  return scenario
}

/**
 * Builds the SPLINE `flags` value used by commercial `parseSpline`.
 *
 * Fit-point splines are `flags = 8`. Control-point splines use
 * `8 | rational<<2 | closed | periodic<<1`, plus `0x10` when weights exist.
 *
 * @param fields - Dynapi SPLINE scenario / closed / weight fields.
 * @returns Flag bits consumed by `AcDbSpline.fromDwgSpline`.
 */
export function acdbLibreDwgSplineDwgFlag(
  fields: AcDbLibreDwgSplineFlagFields
): number {
  const scenario = resolveDwgSplineScenario(fields)
  if (scenario === 2) return 8

  const closed = bitSet(fields.closed_b)
  const periodic = bitSet(fields.periodic)
  const rational = bitSet(fields.rational)
  const weighted = bitSet(fields.weighted)
  let flags = 8 | (rational ? 4 : 0) | (closed ? 1 : 0) | (periodic ? 2 : 0)
  if (weighted) flags |= 0x10
  return flags >>> 0
}

/**
 * Restores DXF SPLINE group 70 after convertEx copies `splineflags` into
 * `flag`. DXF already stores group 70, so SqrtChord (`2048`) is kept.
 *
 * @param fields - Dynapi SPLINE flag / closed fields.
 * @returns DXF-compatible group 70 bits (closed = bit 0).
 */
export function acdbLibreDwgSplineDxfFlag(
  fields: AcDbLibreDwgSplineFlagFields
): number {
  const libFlag = Number(fields.flag ?? 0) >>> 0
  const splineflags = Number(fields.splineflags ?? 0) >>> 0
  const scenario = Number(fields.scenario ?? 0)
  const closedB = bitSet(fields.closed_b)
  const fitMethod =
    scenario === 2 || (splineflags & SPLINEFLAGS_FIT_METHOD) !== 0
  const closed =
    (libFlag & 0x01) !== 0 || closedB || (fitMethod && (splineflags & 4) !== 0)

  let dxfFlag = libFlag
  if (closed) dxfFlag |= 0x01
  else dxfFlag &= ~0x01
  return dxfFlag >>> 0
}

/**
 * Decodes a LibreDWG MTEXT CMC into the numeric fill commercial
 * `applyMTextBackgroundMask` stores: ACI `1..255` or 24-bit RGB.
 *
 * Method `0xC2` prefers a usable ACI index, otherwise the low 24-bit RGB.
 * Method `0xC3` is compact ACI when the payload is a single byte, otherwise
 * true colour.
 *
 * @param color - Dynapi CMC, or `undefined` when the field is absent.
 * @returns ACI or RGB, or `undefined` when the mask has no explicit colour.
 */
export function acdbDecodeLibreDwgMTextBackgroundFillColor(
  color: AcDbLibreDwgCmcColor | undefined | null
): number | undefined {
  if (color == null) return undefined

  const rgb = color.rgb == null ? undefined : color.rgb >>> 0
  const methodNum = color.method == null ? 0 : Number(color.method)
  const method =
    methodNum !== 0 ? methodNum : rgb != null ? (rgb >>> 24) & 0xff : 0
  const index = color.index == null ? undefined : Number(color.index)
  const rgb24 = rgb == null ? undefined : rgb & 0xffffff

  if (method === CMC_BYLAYER || method === CMC_BYBLOCK || method === CMC_NONE) {
    return undefined
  }
  if (method === CMC_FOREGROUND) return 7

  if (method === CMC_BYCOLOR) {
    if (index != null && index >= 1 && index <= 255) return index
    if (rgb24 != null && rgb24 !== 0) return rgb24
    return undefined
  }

  if (method === CMC_BYACI) {
    if (rgb24 != null && rgb24 > 0 && rgb24 <= 0xff) return rgb24
    if (rgb24 != null && rgb24 !== 0) return rgb24
    if (index != null && index >= 1 && index <= 255) return index
    return undefined
  }

  if (index != null && index >= 1 && index <= 255) return index
  if (index === 0 || index === 256) return undefined
  if (rgb24 != null && rgb24 !== 0) return rgb24
  return undefined
}

/**
 * Completes convertEx SPLINE / MTEXT records so they carry the same flag and
 * mask-colour values commercial `dwg-converter` feeds to its entity converter.
 *
 * Must run before `dwg_free`, while the WASM object table is still alive.
 *
 * @param libredwg - Live LibreDWG instance.
 * @param dwgDataPtr - Pointer returned by `dwg_read_data`.
 * @param database - Database produced by `convertEx`.
 * @param fromDwg - `true` for DWG payloads; DXF keeps group 70.
 */
export function acdbMapLibreDwgConvertEx(
  libredwg: LibreDwgInstance,
  dwgDataPtr: number,
  database: DwgDatabase,
  fromDwg: boolean
) {
  const visited = new Set<DwgEntity>()
  const visit = (entities?: DwgEntity[]) => {
    if (!entities) return
    for (const entity of entities) {
      if (visited.has(entity)) continue
      visited.add(entity)
      if (entity.type === 'SPLINE') {
        mapSpline(libredwg, dwgDataPtr, entity as DwgSplineEntity, fromDwg)
      } else if (entity.type === 'MTEXT') {
        mapMText(libredwg, dwgDataPtr, entity as DwgMTextEntity)
      }
    }
  }

  visit(database.entities)
  for (const btr of database.tables?.BLOCK_RECORD?.entries ?? []) {
    visit(btr.entities)
  }
}

function mapSpline(
  libredwg: LibreDwgInstance,
  dwgDataPtr: number,
  spline: DwgSplineEntity,
  fromDwg: boolean
) {
  const tio = entityTio(libredwg, dwgDataPtr, spline.handle)
  if (!tio) return
  try {
    const fields: AcDbLibreDwgSplineFlagFields = {
      flag: libredwg.dwg_dynapi_entity_data<number>(tio, 'flag'),
      splineflags: libredwg.dwg_dynapi_entity_data<number>(tio, 'splineflags'),
      knotparam: libredwg.dwg_dynapi_entity_data<number>(tio, 'knotparam'),
      scenario: libredwg.dwg_dynapi_entity_data<number>(tio, 'scenario'),
      closed_b: libredwg.dwg_dynapi_entity_data<number>(tio, 'closed_b'),
      periodic: libredwg.dwg_dynapi_entity_data<number>(tio, 'periodic'),
      rational: libredwg.dwg_dynapi_entity_data<number>(tio, 'rational'),
      weighted: libredwg.dwg_dynapi_entity_data<number>(tio, 'weighted')
    }
    spline.flag = fromDwg
      ? acdbLibreDwgSplineDwgFlag(fields)
      : acdbLibreDwgSplineDxfFlag(fields)
  } catch {
    // Keep the convertEx flag when dynapi cannot read this spline.
  }
}

function mapMText(
  libredwg: LibreDwgInstance,
  dwgDataPtr: number,
  mtext: DwgMTextEntity
) {
  if (mtext.backgroundFill !== 1) return
  const tio = entityTio(libredwg, dwgDataPtr, mtext.handle)
  if (!tio) return
  try {
    const decoded = acdbDecodeLibreDwgMTextBackgroundFillColor(
      libredwg.dwg_dynapi_entity_data<AcDbLibreDwgCmcColor>(
        tio,
        'bg_fill_color'
      )
    )
    if (decoded != null) mtext.backgroundFillColor = decoded
  } catch {
    // Keep the convertEx colour when dynapi cannot read the CMC.
  }
}

function entityTio(
  libredwg: LibreDwgInstance,
  dwgDataPtr: number,
  handle: string
) {
  if (!handle || !/^[0-9A-F]+$/i.test(handle)) return undefined
  try {
    const obj = libredwg.dwg_resolve_handle(dwgDataPtr, BigInt('0x' + handle))
    if (!obj) return undefined
    return libredwg.dwg_object_to_entity_tio(obj)
  } catch {
    return undefined
  }
}
