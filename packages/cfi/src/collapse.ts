import {
  type CfiPath,
  type CfiRange,
  type CfiStep,
  type ParsedCfi,
  parse,
  unwrapCfi,
} from "./parse.ts"
import { serialize } from "./serialize.ts"
import { isCFI, isParsedCfiRange } from "./utils.ts"

type CollapseOptions = { to?: "start" | "end" }

/**
 * Gives the point a range CFI starts at, or the point it ends at with
 * `to: "end"`: its parent path followed by its start or end path (EPUB CFI
 * 3.4). A CFI that is not a range is a point already, and comes back as it is.
 *
 * Given the text of a CFI, it gives the text of the point, with the
 * `epubcfi()` around it when the CFI has one. Given a parsed CFI, it gives the
 * parsed point. It reads no document.
 */
export function collapse(cfi: string, options?: CollapseOptions): string
export function collapse(cfi: ParsedCfi, options?: CollapseOptions): CfiPath
export function collapse(
  cfi: string | ParsedCfi,
  { to = "start" }: CollapseOptions = {},
): string | CfiPath {
  if (typeof cfi !== "string") {
    if (!isParsedCfiRange(cfi)) return cfi

    const {
      steps: [stepsBeforeIndirection = [], ...stepsAfterIndirections],
      offset,
    } = cfi[to]

    return {
      steps: [
        ...cfi.parent.slice(0, -1),
        [...(cfi.parent.at(-1) ?? []), ...stepsBeforeIndirection],
        ...stepsAfterIndirections,
      ],
      ...(offset && { offset }),
    }
  }

  const parsed = parse(cfi)

  if (!isParsedCfiRange(parsed)) return cfi

  const point = serialize(collapse(parsed, { to }))

  return isCFI.test(cfi.trim()) ? point : unwrapCfi(point)
}

const isSameStep = (a: CfiStep | undefined, b: CfiStep | undefined) =>
  a !== undefined && a.index === b?.index && a.id === b.id

/**
 * The range from one point to another, the reverse of `collapse`: the steps
 * the points share are its parent path, and the rest of each point is its
 * start or end path (EPUB CFI 3.4). Only the start of a range can be empty,
 * so when the end would be, the parent path ends one step earlier. It keeps a
 * step, because a path starts with one and an indirection leads to one: a
 * range from the body element to itself keeps an empty end.
 */
export function rangeBetweenPoints(start: CfiPath, end: CfiPath): CfiRange {
  let sharedSegments = 0

  while (
    sharedSegments < Math.min(start.steps.length, end.steps.length) - 1 &&
    start.steps[sharedSegments]?.length === end.steps[sharedSegments]?.length &&
    start.steps[sharedSegments]?.every((step, index) =>
      isSameStep(step, end.steps[sharedSegments]?.[index]),
    )
  ) {
    sharedSegments++
  }

  const startSegment = start.steps[sharedSegments] ?? []
  const endSegment = end.steps[sharedSegments] ?? []
  let sharedSteps = 0

  while (isSameStep(startSegment[sharedSteps], endSegment[sharedSteps])) {
    sharedSteps++
  }

  const isEndEmpty =
    sharedSteps === endSegment.length &&
    end.steps.length === sharedSegments + 1 &&
    end.offset === undefined

  if (isEndEmpty && sharedSteps > 1) sharedSteps--

  const toPathAfterParent = ({ steps, offset }: CfiPath): CfiPath => ({
    steps: [
      (steps[sharedSegments] ?? []).slice(sharedSteps),
      ...steps.slice(sharedSegments + 1),
    ],
    ...(offset && { offset }),
  })

  return {
    parent: [
      ...start.steps.slice(0, sharedSegments),
      startSegment.slice(0, sharedSteps),
    ],
    start: toPathAfterParent(start),
    end: toPathAfterParent(end),
  }
}
