import { collapse } from "./collapse.ts"
import { type CfiPath, type ParsedCfi, parse } from "./parse.ts"

/**
 * The kinds of the parts of a point, in the order of rule 9 of section 3.2: a
 * character offset, then a child step, then a temporal or spatial offset, then
 * an indirection.
 */
const CHARACTER_OFFSET = 0
const CHILD_STEP = 1
const TEMPORAL_OR_SPATIAL_OFFSET = 2
const INDIRECTION = 3

function compareNumbers(a: number, b: number): number {
  return Math.sign(a - b)
}

/**
 * The sort key of a point (EPUB CFI 3.2): its steps, with an indirection
 * between the steps of two documents, then its offset. Each part starts with
 * its kind, and the length of a part is set by its kind, so the parts of two
 * keys line up until two of them differ.
 *
 * A path without an offset sorts as the character offset 0, which section
 * 3.1.4 assumes after a character data step. A temporal or spatial offset sorts
 * by its temporal offset, then by the y and the x of its spatial offset, and a
 * point without one of them comes first (rules 5 to 8).
 */
function toSortKey({ steps, offset }: CfiPath): number[] {
  const stepsKey = steps.flatMap((stepsOfDocument, index) => [
    ...(index > 0 ? [INDIRECTION] : []),
    ...stepsOfDocument.flatMap((step) => [CHILD_STEP, step.index]),
  ])

  if (offset?.temporal === undefined && offset?.spatial === undefined) {
    return [...stepsKey, CHARACTER_OFFSET, offset?.character ?? 0]
  }

  const [x = 0, y = 0] = offset.spatial ?? []

  return [
    ...stepsKey,
    TEMPORAL_OR_SPATIAL_OFFSET,
    offset.temporal === undefined ? 0 : 1,
    offset.temporal ?? 0,
    offset.spatial === undefined ? 0 : 1,
    y,
    x,
  ]
}

function comparePoints(a: CfiPath, b: CfiPath): number {
  const aKey = toSortKey(a)
  const bKey = toSortKey(b)

  for (let index = 0; index < Math.min(aKey.length, bKey.length); index++) {
    const order = compareNumbers(aKey[index] ?? 0, bKey[index] ?? 0)

    if (order !== 0) return order
  }

  return compareNumbers(aKey.length, bKey.length)
}

/**
 * Compare two CFIs according to the EPUB CFI specification sorting rules (section 3.2)
 *
 * A range is compared by the point it starts at, then by the point it ends at
 * (section 3.4). A point is its own start and end. Given the text of a CFI, it
 * throws what `parse` throws.
 * @param a The first CFI
 * @param b The second CFI
 * @returns -1 if a < b, 0 if a = b, 1 if a > b
 */
export function compare(a: ParsedCfi | string, b: ParsedCfi | string): number {
  const aParsed = typeof a === "string" ? parse(a) : a
  const bParsed = typeof b === "string" ? parse(b) : b

  return (
    comparePoints(collapse(aParsed), collapse(bParsed)) ||
    comparePoints(
      collapse(aParsed, { to: "end" }),
      collapse(bParsed, { to: "end" }),
    )
  )
}
