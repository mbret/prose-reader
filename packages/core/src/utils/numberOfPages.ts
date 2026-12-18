/**
 * How many pages of `pageLength` a length spans, at least one. A part shorter
 * than a pixel after the last whole page is a rounding of the layout, not a
 * page: `scrollWidth` rounds to a whole pixel, and each page of a spread of an
 * odd width is half a pixel wider than a whole number.
 */
export const getNumberOfPagesAlongAxis = (
  length: number,
  pageLength: number,
) => {
  if (!length || !pageLength) return 1

  return Math.max(1, Math.ceil((length - 1) / pageLength))
}
