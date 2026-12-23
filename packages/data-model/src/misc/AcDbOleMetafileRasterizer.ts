/**
 * Rasterizes Windows metafile blobs extracted from OLE frames (WMF / EMF)
 * into browser-decodable PNG images.
 *
 * AutoCAD Excel OLE previews are typically stored as CF_ENHMETAFILE / WMF
 * presentation streams. Browsers cannot decode those formats natively, so
 * viewers must convert them to PNG (or similar) before texturing.
 *
 * Conversion strategy:
 * - **Browser** (canvas available): `emf-converter/lite` — small, canvas-backed.
 * - **Node / headless**: if the host process has `@napi-rs/canvas` (e.g.
 *   regression harness / pdfjs), install a one-shot `OffscreenCanvas`
 *   polyfill from that single native addon, then use lite. Avoid loading a
 *   second copy of the addon from data-model's own tree (dual-load segfaults).
 * - Otherwise (Node only) try full `emf-converter` via `createRequire` so
 *   browser bundlers never see `import('emf-converter')` and cannot emit an
 *   ~800KB full-converter chunk.
 *
 * Lite is loaded with dynamic `import()` on first OLE rasterize so drawings
 * without metafile frames do not pay for it in the initial data-model bundle.
 * The CJS build marks `emf-converter/lite` external.
 */

// Ambient modules for Jest classic resolution; NodeNext builds use package exports.
// eslint-disable-next-line @typescript-eslint/triple-slash-reference
/// <reference path="./emf-converter-lite.d.ts" />
// eslint-disable-next-line @typescript-eslint/triple-slash-reference
/// <reference path="./emf-converter.d.ts" />

import {
  ACDB_OLE_METAFILE_EMF_MIME,
  ACDB_OLE_METAFILE_WMF_MIME,
  acdbIsOleMetafileMimeType,
  acdbLooksLikeEmf,
  acdbLooksLikeWmf
} from './AcDbOleMetafileDetect.js'

type AcDbConvertMetafileToDataUrl = (
  input: ArrayBuffer | ArrayBufferView | Blob,
  options?: {
    maxWidth?: number
    maxHeight?: number
    dpiScale?: number
    maxCanvasDimension?: number
    fontFamilyMap?: Record<string, string>
  }
) => Promise<string | null>

type AcDbConvertMetafileOptions = {
  maxWidth?: number
  maxHeight?: number
  dpiScale?: number
  maxCanvasDimension?: number
  fontFamilyMap?: Record<string, string>
}

type AcDbConvertMetafile = (
  input: ArrayBuffer | ArrayBufferView | Blob,
  options?: AcDbConvertMetafileOptions & {
    format?: 'png' | 'jpeg' | 'webp'
  }
) => Promise<{ data: Uint8Array; mimeType: string } | null>

/** Cached dynamic import of `emf-converter/lite` (cleared on load failure). */
let acdbConvertMetafileToDataUrlPromise:
  | Promise<AcDbConvertMetafileToDataUrl>
  | undefined

/** Cached Node `createRequire` load of full `emf-converter.convertMetafile`. */
let acdbConvertMetafilePromise: Promise<AcDbConvertMetafile | undefined> | undefined

function acdbLoadConvertMetafileToDataUrl(): Promise<AcDbConvertMetafileToDataUrl> {
  if (!acdbConvertMetafileToDataUrlPromise) {
    acdbConvertMetafileToDataUrlPromise = import('emf-converter/lite')
      .then(mod => mod.convertMetafileToDataUrl)
      .catch(error => {
        // Allow a later OLE frame to retry if the first load failed
        // (transient network, missing package during HMR, etc.).
        acdbConvertMetafileToDataUrlPromise = undefined
        throw error
      })
  }
  return acdbConvertMetafileToDataUrlPromise
}

/**
 * True when a browser canvas API is available for `emf-converter/lite`.
 * Node exporters have neither `OffscreenCanvas` nor `document` until
 * {@link acdbWithHostOffscreenCanvas} polyfills from the host's `@napi-rs/canvas`.
 */
function acdbHasBrowserCanvas(): boolean {
  if (typeof OffscreenCanvas !== 'undefined') {
    return true
  }
  return typeof document !== 'undefined' && !!document.createElement
}

/** True in Node (including Electron main). False in browsers / workers. */
function acdbIsNodeRuntime(): boolean {
  return (
    typeof process !== 'undefined' &&
    typeof process.versions === 'object' &&
    typeof process.versions?.node === 'string'
  )
}

type AcDbHostCanvasModule = {
  createCanvas: (w: number, h: number) => {
    getContext: (type: string) => CanvasRenderingContext2D
    toBuffer: (type: string) => Uint8Array
  }
  ImageData?: unknown
  DOMMatrix?: unknown
  Path2D?: unknown
  Image?: unknown
}

type AcDbNodeCreateRequire = (filename: string) => NodeRequire

/** Cached host `@napi-rs/canvas` module (not a permanent OffscreenCanvas install). */
let acdbHostCanvasModulePromise: Promise<AcDbHostCanvasModule | undefined> |
  undefined

/**
 * Dynamic `import()` of a Node builtin without a string-literal `node:…`
 * specifier — dualRuntime forbids those in library source / browser bundles.
 * `webpackIgnore` / Turbopack leave the call as a runtime import so hosts
 * (e.g. Next.js) do not fail with "Can't resolve <dynamic>".
 */
async function acdbImportNodeBuiltin(
  name: string
): Promise<Record<string, unknown>> {
  const specifier = ['node', name].join(':')
  return (await import(/* webpackIgnore: true */ specifier)) as Record<
    string,
    unknown
  >
}

/**
 * Reads `import.meta.url` without a bare `import.meta` token so ts-jest
 * (root `module: es6`) does not fail with TS1343.
 */
function acdbTryGetImportMetaUrl(): string | undefined {
  try {
    // Hide bare `import.meta` from ts-jest (root tsconfig `module: es6` → TS1343).
    const url = new Function('return import.meta.url')() as unknown
    return typeof url === 'string' && url ? url : undefined
  } catch {
    return undefined
  }
}

async function acdbGetNodeCreateRequire(): Promise<AcDbNodeCreateRequire | undefined> {
  if (!acdbIsNodeRuntime()) {
    return undefined
  }
  const nodeModule = await acdbImportNodeBuiltin('module')
  const createRequire = nodeModule.createRequire as
    | AcDbNodeCreateRequire
    | undefined
  const fromDefault = (
    nodeModule.default as { createRequire?: AcDbNodeCreateRequire } | undefined
  )?.createRequire
  return createRequire ?? fromDefault
}

/**
 * Resolves `@napi-rs/canvas` from `process.cwd()` (the host app). Does not
 * permanently replace `OffscreenCanvas` — pdfjs / other host code may need the
 * real global; we only patch for the duration of a lite convert.
 */
async function acdbLoadHostCanvasModule(): Promise<
  AcDbHostCanvasModule | undefined
> {
  if (typeof process === 'undefined') {
    return undefined
  }
  if (typeof process.cwd !== 'function') {
    return undefined
  }
  if (!acdbHostCanvasModulePromise) {
    acdbHostCanvasModulePromise = acdbRequireHostCanvasModule().catch(
      () => undefined
    )
  }
  return acdbHostCanvasModulePromise
}

async function acdbRequireHostCanvasModule(): Promise<
  AcDbHostCanvasModule | undefined
> {
  if (typeof process === 'undefined') {
    return undefined
  }
  const createRequire = await acdbGetNodeCreateRequire()
  if (typeof createRequire !== 'function') {
    return undefined
  }
  // Prefer the host app's addon (harness, exporter CLI) over any transitive
  // copy under data-model — two `@napi-rs/canvas` instances can segfault.
  // Resolve from cwd first, then from the running script (CLI invoked from a
  // monorepo root still finds the exporter's nested dependency via pnpm).
  // Avoid `node:path` — dualRuntime bans Node builtin imports in library src.
  const roots: string[] = [`${process.cwd()}/package.json`]
  const entry = typeof process.argv?.[1] === 'string' ? process.argv[1] : ''
  if (entry) {
    roots.push(entry)
  }
  for (const root of roots) {
    try {
      const hostRequire = createRequire(root)
      return hostRequire('@napi-rs/canvas') as AcDbHostCanvasModule
    } catch {
      // try next root
    }
  }
  return undefined
}

/**
 * Loads full `emf-converter` with `createRequire` only — never
 * `import('emf-converter')`, so Vite/webpack browser graphs stay on lite.
 */
async function acdbLoadConvertMetafile(): Promise<AcDbConvertMetafile | undefined> {
  if (!acdbConvertMetafilePromise) {
    acdbConvertMetafilePromise = acdbRequireConvertMetafile().catch(() => {
      acdbConvertMetafilePromise = undefined
      return undefined
    })
  }
  return acdbConvertMetafilePromise
}

async function acdbRequireConvertMetafile(): Promise<
  AcDbConvertMetafile | undefined
> {
  if (typeof process === 'undefined') {
    return undefined
  }
  const createRequire = await acdbGetNodeCreateRequire()
  if (typeof createRequire !== 'function') {
    return undefined
  }
  const requirers: NodeRequire[] = []
  // Host app first (same as canvas), then this package's nested dep via cwd.
  requirers.push(createRequire(`${process.cwd()}/package.json`))
  try {
    // When running from source / ESM lib, resolve next to this module so pnpm
    // nested `emf-converter` under data-model is visible.
    const metaUrl = acdbTryGetImportMetaUrl()
    if (metaUrl) {
      requirers.push(createRequire(metaUrl))
    }
  } catch {
    // CJS builds may not expose import.meta; cwd require above is enough.
  }

  for (const req of requirers) {
    try {
      const mod = req('emf-converter') as {
        convertMetafile?: AcDbConvertMetafile
      }
      if (typeof mod.convertMetafile === 'function') {
        return mod.convertMetafile.bind(mod)
      }
    } catch {
      // try next resolution root
    }
  }
  return undefined
}

/**
 * Runs `fn` with a temporary host-canvas `OffscreenCanvas` polyfill, then
 * restores the previous global so later pdfjs paints are not affected.
 */
async function acdbWithHostOffscreenCanvas<T>(
  fn: () => Promise<T>
): Promise<T | undefined> {
  const loaded = await acdbLoadHostCanvasModule()
  if (!loaded) {
    return undefined
  }
  const hostCanvas: AcDbHostCanvasModule = loaded
  const createHostCanvas = hostCanvas.createCanvas.bind(hostCanvas)

  const g = globalThis as Record<string, unknown>
  // Only swap OffscreenCanvas for the convert. Leave ImageData / Path2D /
  // DOMMatrix alone — mutating them for the whole process makes later pdfjs
  // paints on the same `@napi-rs/canvas` segfault or throw CanvasFillRule.
  const previousOffscreen = g.OffscreenCanvas
  if (hostCanvas.ImageData && g.ImageData === undefined) {
    g.ImageData = hostCanvas.ImageData
  }

  class NodeOffscreenCanvas {
    width: number
    height: number
    private readonly canvas: ReturnType<AcDbHostCanvasModule['createCanvas']>

    constructor(width: number, height: number) {
      this.width = Math.max(1, Math.floor(width))
      this.height = Math.max(1, Math.floor(height))
      this.canvas = createHostCanvas(this.width, this.height)
    }

    getContext(type: string): CanvasRenderingContext2D | null {
      if (type !== '2d') return null
      return this.canvas.getContext('2d')
    }

    async convertToBlob(opts?: { type?: string }): Promise<Blob> {
      const type = opts?.type ?? 'image/png'
      const buf = this.canvas.toBuffer(
        type === 'image/png' ? 'image/png' : type
      )
      return bytesToBlob(buf, 'image/png')
    }
  }

  g.OffscreenCanvas = NodeOffscreenCanvas
  try {
    return await fn()
  } finally {
    if (previousOffscreen === undefined) {
      delete g.OffscreenCanvas
    } else {
      g.OffscreenCanvas = previousOffscreen
    }
  }
}

/**
 * Default Windows face-name → CSS font-family map for OLE metafile text.
 *
 * Excel table previews frequently embed ExtTextOut runs that name `宋体` /
 * `SimSun`. Without a remapping, browsers that lack that exact face still
 * measure CJK via the default sans fallback in some paths but may fail to
 * paint glyphs inside clipped EMF cells — keep a conservative CJK stack.
 */
const ACDB_OLE_DEFAULT_FONT_FAMILY_MAP: Record<string, string> = {
  宋体: '"SimSun", "NSimSun", "Microsoft YaHei", "Noto Sans SC", "Source Han Sans SC", sans-serif',
  simsun: '"SimSun", "NSimSun", "Microsoft YaHei", "Noto Sans SC", sans-serif',
  nsimsun: '"NSimSun", "SimSun", "Microsoft YaHei", sans-serif',
  黑体: '"SimHei", "Microsoft YaHei", "Noto Sans SC", sans-serif',
  simhei: '"SimHei", "Microsoft YaHei", sans-serif',
  微软雅黑: '"Microsoft YaHei", "Noto Sans SC", sans-serif',
  'microsoft yahei': '"Microsoft YaHei", "Noto Sans SC", sans-serif'
}

export interface AcDbOleMetafileRasterizeOptions {
  /** Maximum output width in pixels. */
  maxWidth?: number
  /** Maximum output height in pixels. */
  maxHeight?: number
  /**
   * DPI scale factor for higher-resolution output.
   * Defaults to `1` for CAD overlays (sharp enough without huge textures).
   */
  dpiScale?: number
  /** Hard cap on canvas width/height. */
  maxCanvasDimension?: number
  /** Optional Windows face-name → CSS font-family map. */
  fontFamilyMap?: Record<string, string>
}

/**
 * Converts a WMF/EMF {@link Blob} (or raw bytes) to a browser-decodable image.
 *
 * Uses `emf-converter/lite` when a canvas is available (browser, or Node after
 * host `@napi-rs/canvas` polyfill). Node-only fallback uses full `emf-converter`
 * via `createRequire` (never a dynamic import — keeps browser bundles on lite).
 * Node prefers opaque JPEG when the full path is used so textures stay visible
 * on dark CAD backgrounds and pdfjs golden rasterizers avoid FlateDecode PNGs.
 *
 * @returns PNG or JPEG blob, or `undefined` when conversion fails.
 */
export async function acdbRasterizeOleMetafile(
  input: Blob | Uint8Array,
  options: AcDbOleMetafileRasterizeOptions = {}
): Promise<Blob | undefined> {
  const bytes =
    input instanceof Uint8Array
      ? input
      : new Uint8Array(await input.arrayBuffer())
  if (!bytes.length) {
    return undefined
  }

  // Prefer the Blob MIME when present; otherwise sniff magic. Lite's
  // convertMetafileToDataUrl auto-detects, but we still skip obviously
  // non-metafile bytes before paying for canvas setup.
  const mime =
    input instanceof Blob && acdbIsOleMetafileMimeType(input.type)
      ? input.type
      : undefined
  const looksMetafile =
    mime === ACDB_OLE_METAFILE_EMF_MIME ||
    mime === ACDB_OLE_METAFILE_WMF_MIME ||
    acdbLooksLikeEmf(bytes) ||
    acdbLooksLikeWmf(bytes)
  if (!looksMetafile) {
    return undefined
  }

  const convertOptions: AcDbConvertMetafileOptions = {
    maxWidth: options.maxWidth,
    maxHeight: options.maxHeight,
    dpiScale: options.dpiScale ?? 1,
    maxCanvasDimension: options.maxCanvasDimension,
    // Excel OLE previews commonly use 宋体/SimSun. Map those face names to a
    // CSS stack so Chromium can fall back when the exact Windows face is
    // missing (otherwise ExtTextOut glyphs silently vanish).
    fontFamilyMap: {
      ...ACDB_OLE_DEFAULT_FONT_FAMILY_MAP,
      ...options.fontFamilyMap
    }
  }

  // Fresh ArrayBuffer — converter accepts views, but OLE extractors often
  // hand a slice of a large DWG buffer; copy to avoid retaining the parent.
  const buffer = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength
  ) as ArrayBuffer

  // Prefer lite + canvas when available so the viewer never needs the full
  // Node converter (and browser bundlers never resolve it).
  if (acdbHasBrowserCanvas()) {
    const dataUrl = await acdbTryLiteConvert(buffer, convertOptions)
    if (dataUrl) {
      return compositePngOntoWhite(dataUrl)
    }
    // Browser: lite is the only path — do not fall through to full converter.
    if (!acdbIsNodeRuntime()) {
      return undefined
    }
  } else if (acdbIsNodeRuntime()) {
    // Node hosts (exporters, harness) often already ship `@napi-rs/canvas`.
    // Patch OffscreenCanvas only for this convert, then restore — a permanent
    // stub breaks later pdfjs rasterization in the same process.
    const hostResult = await acdbWithHostOffscreenCanvas(async () => {
      const dataUrl = await acdbTryLiteConvert(buffer, convertOptions)
      if (!dataUrl) {
        return undefined
      }
      return compositePngOntoWhite(dataUrl)
    })
    if (hostResult) {
      return hostResult
    }
  } else {
    return undefined
  }

  // Full converter (Node + createRequire only): JPEG first (opaque; safer for
  // PDF golden rasterize). Runs after host-canvas restore.
  const jpegBytes = await acdbTryFullConvert(buffer, convertOptions, 'jpeg')
  if (jpegBytes?.length) {
    return bytesToBlob(jpegBytes, 'image/jpeg')
  }

  const pngBytes = await acdbTryFullConvert(buffer, convertOptions, 'png')
  if (!pngBytes?.length) {
    return undefined
  }

  const dataUrl = pngBytesToDataUrl(pngBytes)
  return dataUrl
    ? compositePngOntoWhite(dataUrl)
    : bytesToBlob(pngBytes, 'image/png')
}

/**
 * True when `blob` looks like an OLE metafile that needs canvas rasterization
 * before it can be used as a WebGL texture.
 */
export function acdbOleBlobNeedsMetafileRasterization(blob: Blob): boolean {
  return acdbIsOleMetafileMimeType(blob.type)
}

async function acdbTryLiteConvert(
  buffer: ArrayBuffer,
  options: AcDbConvertMetafileOptions
): Promise<string | null> {
  try {
    const convertMetafileToDataUrl = await acdbLoadConvertMetafileToDataUrl()
    return await convertMetafileToDataUrl(buffer, options)
  } catch {
    return null
  }
}

async function acdbTryFullConvert(
  buffer: ArrayBuffer,
  options: AcDbConvertMetafileOptions,
  format: 'png' | 'jpeg' | 'webp' = 'png'
): Promise<Uint8Array | undefined> {
  try {
    const convertMetafile = await acdbLoadConvertMetafile()
    if (!convertMetafile) {
      return undefined
    }
    const image = await convertMetafile(buffer, {
      format,
      ...options
    })
    return image?.data?.length ? image.data : undefined
  } catch {
    return undefined
  }
}

function pngBytesToDataUrl(pngBytes: Uint8Array): string | undefined {
  try {
    if (typeof Buffer !== 'undefined') {
      return `data:image/png;base64,${Buffer.from(pngBytes).toString('base64')}`
    }
    let binary = ''
    for (let i = 0; i < pngBytes.length; i++) {
      binary += String.fromCharCode(pngBytes[i]!)
    }
    return `data:image/png;base64,${btoa(binary)}`
  } catch {
    return undefined
  }
}

function bytesToBlob(bytes: Uint8Array, type: string): Blob {
  const copy = new ArrayBuffer(bytes.byteLength)
  new Uint8Array(copy).set(bytes)
  return new Blob([copy], { type })
}

function dataUrlToPngBlob(dataUrl: string): Blob | undefined {
  const comma = dataUrl.indexOf(',')
  if (!dataUrl.startsWith('data:') || comma < 0) {
    return undefined
  }
  const meta = dataUrl.slice(5, comma) // after "data:"
  const data = dataUrl.slice(comma + 1)
  const parts = meta.split(';')
  const mime = parts[0] || 'image/png'
  const isBase64 = parts.includes('base64')
  if (isBase64) {
    const binary = atob(data)
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i)
    }
    return new Blob([bytes], { type: mime })
  }
  const decoded = decodeURIComponent(data)
  return new Blob([decoded], { type: mime })
}

/**
 * Draws a PNG data-URL onto an opaque white canvas and re-exports PNG.
 * Falls back to the original data-URL blob when no canvas API is available.
 */
async function compositePngOntoWhite(
  dataUrl: string
): Promise<Blob | undefined> {
  const canvasApi = getCanvasFactory()
  if (!canvasApi) {
    return dataUrlToPngBlob(dataUrl)
  }

  try {
    const image = await canvasApi.decodeImage(dataUrl)
    const width = Math.max(1, image.width)
    const height = Math.max(1, image.height)
    const canvas = canvasApi.createCanvas(width, height)
    const ctx = canvas.getContext('2d') as
      | CanvasRenderingContext2D
      | OffscreenCanvasRenderingContext2D
      | null
    if (!ctx) {
      return dataUrlToPngBlob(dataUrl)
    }
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, width, height)
    ctx.drawImage(image as CanvasImageSource, 0, 0)

    const OffscreenCanvasCtor = (
      globalThis as { OffscreenCanvas?: typeof OffscreenCanvas }
    ).OffscreenCanvas
    if (
      typeof OffscreenCanvasCtor === 'function' &&
      canvas instanceof OffscreenCanvasCtor
    ) {
      return await (canvas as OffscreenCanvas).convertToBlob({
        type: 'image/png'
      })
    }

    const htmlCanvas = canvas as HTMLCanvasElement
    if (typeof htmlCanvas.toBlob === 'function') {
      return await new Promise<Blob | undefined>(resolve => {
        htmlCanvas.toBlob(
          (blob: Blob | null) => resolve(blob || undefined),
          'image/png'
        )
      })
    }
    if (typeof htmlCanvas.toDataURL === 'function') {
      return dataUrlToPngBlob(htmlCanvas.toDataURL('image/png'))
    }
  } catch {
    // Fall through to the raw converter output.
  }

  return dataUrlToPngBlob(dataUrl)
}

interface AcDbDecodedImage {
  width: number
  height: number
}

interface AcDbCanvasFactory {
  createCanvas: (
    width: number,
    height: number
  ) => HTMLCanvasElement | OffscreenCanvas
  decodeImage: (dataUrl: string) => Promise<AcDbDecodedImage>
}

function getCanvasFactory(): AcDbCanvasFactory | undefined {
  if (typeof OffscreenCanvas !== 'undefined') {
    return {
      createCanvas: (w, h) => new OffscreenCanvas(w, h),
      decodeImage: async dataUrl => {
        const response = await fetch(dataUrl)
        const blob = await response.blob()
        const decode = (
          globalThis as { createImageBitmap?: typeof createImageBitmap }
        ).createImageBitmap
        if (typeof decode !== 'function') {
          throw new Error('createImageBitmap is not available in this runtime')
        }
        return decode(blob)
      }
    }
  }

  if (typeof document !== 'undefined' && document.createElement) {
    return {
      createCanvas: (w, h) => {
        const canvas = document.createElement('canvas')
        canvas.width = w
        canvas.height = h
        return canvas
      },
      decodeImage: dataUrl =>
        new Promise((resolve, reject) => {
          const ImageCtor = (globalThis as { Image?: typeof Image }).Image
          if (typeof ImageCtor !== 'function') {
            reject(new Error('Image is not available in this runtime'))
            return
          }
          const image = new ImageCtor()
          image.onload = () => resolve(image)
          image.onerror = () => reject(new Error('Failed to decode PNG'))
          image.src = dataUrl
        })
    }
  }

  return undefined
}