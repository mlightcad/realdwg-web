import { AcCmColor } from '@mlightcad/common'
import { AcGiRenderer } from '@mlightcad/graphic-interface'

/**
 * Returns whether MTEXT contents switch to the ByBlock color with `\C0`.
 *
 * An escaped `\\C0`, which is plain text, is reported too. That is harmless:
 * the block of the text only gets a template per color that it does not need.
 *
 * @param contents - MTEXT contents, with inline codes
 */
export function acdbHasInlineByBlockColor(contents: string | undefined) {
  return !!contents && /\\C0+(?!\d)/.test(contents)
}

/**
 * Draws text that belongs to a reference (INSERT, dimension, table, ...) and
 * tells the renderer what an inline ByBlock color stands for.
 *
 * @param renderer - Renderer that draws the text
 * @param color - Resolved color of the reference
 * @param hasInlineColor - Whether the text has an inline ByBlock color.
 *   Otherwise it is just drawn.
 * @param draw - Draws the text
 * @returns The result of `draw`
 */
export function acdbDrawWithByBlockColor<T>(
  renderer: AcGiRenderer,
  color: AcCmColor,
  hasInlineColor: boolean,
  draw: () => T
): T {
  if (!hasInlineColor) return draw()
  const traits = renderer.subEntityTraits
  const previous = traits.byBlockColor
  traits.byBlockColor = color
  try {
    return draw()
  } finally {
    traits.byBlockColor = previous
  }
}
