/**
 * Ambient types for the full `emf-converter` entry (Node / software canvas).
 *
 * Root Jest still typechecks with classic `moduleResolution: "node"`, which
 * cannot see package exports without this declaration.
 */
declare module 'emf-converter' {
  export interface ConvertedImage {
    data: Uint8Array
    mimeType: string
    width: number
    height: number
  }

  export function convertMetafile(
    input: ArrayBuffer | ArrayBufferView | Blob,
    options?: {
      format?: 'png' | 'jpeg' | 'webp'
      maxWidth?: number
      maxHeight?: number
      dpiScale?: number
      maxCanvasDimension?: number
      fontFamilyMap?: Record<string, string>
    }
  ): Promise<ConvertedImage | null>
}
