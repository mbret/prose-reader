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

/** An indirection (`!`) between the steps of a path */
const INDIRECTION = "!"

type PathToken = CfiStep | typeof INDIRECTION

/** The steps of a path in one list, with an indirection between documents */
const toPathTokens = (steps: CfiStep[][]): PathToken[] =>
  steps.flatMap((stepsInDocument, index) =>
    index === 0 ? stepsInDocument : [INDIRECTION, ...stepsInDocument],
  )

/** The steps of a path, split at each indirection: the reverse of `toPathTokens` */
function toSteps(tokens: PathToken[]): CfiStep[][] {
  const steps: CfiStep[][] = [[]]

  for (const token of tokens) {
    if (token === INDIRECTION) {
      steps.push([])
    } else {
      steps.at(-1)?.push(token)
    }
  }

  return steps
}

const isSameToken = (a: PathToken | undefined, b: PathToken | undefined) =>
  a === INDIRECTION || b === INDIRECTION
    ? a === b
    : a !== undefined && a.index === b?.index && a.id === b.id

/**
 * The range from one point to another, the reverse of `collapse` (EPUB CFI
 * 3.4): the steps the points share are its parent path, and the rest of each
 * point is its start or its end. The parent path ends at a step, not at an
 * indirection, so the start and the end can begin with one, as in
 * `epubcfi(/6/4,!:1,!:2)`. Only the start can be empty, so when the end would
 * be, the parent path ends earlier. It keeps a step, so a range from the body
 * element to itself, with no spine step, keeps an empty end: `epubcfi(/4,,)`.
 */
export function rangeBetweenPoints(start: CfiPath, end: CfiPath): CfiRange {
  const startTokens = toPathTokens(start.steps)
  const endTokens = toPathTokens(end.steps)
  let sharedTokens = 0

  while (
    sharedTokens < Math.min(startTokens.length, endTokens.length) &&
    isSameToken(startTokens[sharedTokens], endTokens[sharedTokens])
  ) {
    sharedTokens++
  }

  /** The length of the longest parent path of at most `length` tokens */
  const getParentPathLength = (length: number) => {
    let pathLength = Math.max(length, 0)

    while (pathLength > 0 && startTokens[pathLength - 1] === INDIRECTION) {
      pathLength--
    }

    return pathLength
  }

  const longestParentPathLength = getParentPathLength(sharedTokens)
  const isEndEmpty =
    longestParentPathLength === endTokens.length && end.offset === undefined
  const shorterParentPathLength = isEndEmpty
    ? getParentPathLength(longestParentPathLength - 1)
    : longestParentPathLength
  const parentPathLength =
    shorterParentPathLength > 0
      ? shorterParentPathLength
      : longestParentPathLength

  const toPathAfterParent = (
    tokens: PathToken[],
    { offset }: CfiPath,
  ): CfiPath => ({
    steps: toSteps(tokens.slice(parentPathLength)),
    ...(offset && { offset }),
  })

  return {
    parent: toSteps(startTokens.slice(0, parentPathLength)),
    start: toPathAfterParent(startTokens, start),
    end: toPathAfterParent(endTokens, end),
  }
}
