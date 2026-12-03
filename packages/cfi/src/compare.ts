import { collapse } from "./collapse.ts"
import { type CfiOffset, type CfiPath, type ParsedCfi, parse } from "./parse.ts"

/**
 * What comes after the steps two points share, in the order of rule 9 of
 * section 3.2: a character offset, then a child step, then a temporal or
 * spatial offset, then an indirection. A path that ends at a step has the
 * character offset 0 (section 3.1.4).
 */
const CHARACTER_OFFSET = 0
const CHILD_STEP = 1
const TEMPORAL_OR_SPATIAL_OFFSET = 2
const INDIRECTION = 3

function compareNumbers(a: number, b: number): number {
  return Math.sign(a - b)
}

/**
 * Compare two temporal or spatial offsets: a point without one comes first,
 * then the temporal offset decides, then the spatial offset, by its y and then
 * its x (rules 5 to 8 of section 3.2).
 */
function compareTemporalOrSpatialOffsets(a: CfiOffset, b: CfiOffset): number {
  if (a.temporal !== b.temporal) {
    if (a.temporal === undefined) return -1
    if (b.temporal === undefined) return 1

    return compareNumbers(a.temporal, b.temporal)
  }

  if (!a.spatial || !b.spatial) {
    return compareNumbers(a.spatial ? 1 : 0, b.spatial ? 1 : 0)
  }

  return (
    compareNumbers(a.spatial[1], b.spatial[1]) ||
    compareNumbers(a.spatial[0], b.spatial[0])
  )
}

/**
 * Compare two points (EPUB CFI 3.2): by their steps, and where the steps they
 * share end, by what comes after them.
 */
function comparePoints(a: CfiPath, b: CfiPath): number {
  const whatComesAfter = (
    point: CfiPath,
    stepsIndex: number,
    stepIndex: number,
  ) => {
    if (point.steps[stepsIndex]?.[stepIndex]) return CHILD_STEP
    if (stepsIndex < point.steps.length - 1) return INDIRECTION
    if (
      point.offset?.temporal !== undefined ||
      point.offset?.spatial !== undefined
    ) {
      return TEMPORAL_OR_SPATIAL_OFFSET
    }

    return CHARACTER_OFFSET
  }

  for (let stepsIndex = 0; ; stepsIndex++) {
    const aSteps = a.steps[stepsIndex] ?? []
    const bSteps = b.steps[stepsIndex] ?? []

    for (let stepIndex = 0; ; stepIndex++) {
      const aStep = aSteps[stepIndex]
      const bStep = bSteps[stepIndex]

      if (aStep && bStep) {
        const order = compareNumbers(aStep.index, bStep.index)

        if (order !== 0) return order

        continue
      }

      const aNext = whatComesAfter(a, stepsIndex, stepIndex)
      const bNext = whatComesAfter(b, stepsIndex, stepIndex)

      if (aNext !== bNext) return compareNumbers(aNext, bNext)
      if (aNext === INDIRECTION) break
      if (aNext === TEMPORAL_OR_SPATIAL_OFFSET) {
        return compareTemporalOrSpatialOffsets(a.offset ?? {}, b.offset ?? {})
      }

      return compareNumbers(a.offset?.character ?? 0, b.offset?.character ?? 0)
    }
  }
}

/**
 * Compare two CFIs according to the EPUB CFI specification sorting rules (section 3.2)
 *
 * A range is compared by the point it starts at, then by the point it ends at
 * (section 3.4). A point is its own start and end.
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
