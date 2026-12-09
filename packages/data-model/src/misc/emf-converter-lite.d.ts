/**
 * Ambient types for `emf-converter/lite`.
 *
 * Package builds use NodeNext and resolve this via `exports`. Root Jest still
 * typechecks with classic `moduleResolution: "node"`, which cannot see
 * package exports subpaths (TS2307) without this declaration.
 */
declare module 'emf-converter/lite' {
  export function convertMetafileToDataUrl(
    input: ArrayBuffer | ArrayBufferView | Blob,
    options?: {
      maxWidth?: number
      maxHeight?: number
      dpiScale?: number
      maxCanvasDimension?: number
      fontFamilyMap?: Record<string, string>
    }
  ): Promise<string | null>
}
