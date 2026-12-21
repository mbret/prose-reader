import type { Box } from "../../utils/dom.ts"
import type { ViewportSlicePosition } from "../../viewport/types.ts"

type Extent = { start: number; end: number }

const isExtentShown = (box: Extent, viewport: Extent) => {
  const isPoint = box.start === box.end

  if (isPoint) return box.start >= viewport.start && box.start < viewport.end

  const lengthShown =
    Math.min(box.end, viewport.end) - Math.max(box.start, viewport.start)
  const lengthThatFits = Math.min(
    box.end - box.start,
    viewport.end - viewport.start,
  )

  return lengthShown > 0 && lengthShown >= lengthThatFits / 2
}

/**
 * Whether a viewport shows a box: on each axis, half of the box is in view, or
 * the box fills half of the viewport. A box without a width or a height, such
 * as the one of the end of a text, is in view where it is a point. Both are in
 * the same coordinates.
 */
export const isBoxShownBySlice = (
  { left, right, top, bottom }: Box,
  { x, y, width, height }: ViewportSlicePosition,
) =>
  isExtentShown({ start: left, end: right }, { start: x, end: x + width }) &&
  isExtentShown({ start: top, end: bottom }, { start: y, end: y + height })
