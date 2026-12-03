import {
  type CfiOffset,
  type CfiPart,
  type CfiSubpath,
  type ParsedCfi,
  parse,
  unwrapCfi,
} from "./parse.ts"
import { serialize } from "./serialize.ts"
import { isCFI, isParsedCfiRange } from "./utils.ts"

type CollapseOptions = { to?: "start" | "end" }

/**
 * The last step of a parent path, ended by the offset alone of a subpath. The
 * step keeps its own assertion, and the offset adds its own.
 */
const endStepWithOffset = (step: CfiPart, offset: CfiOffset): CfiPart => {
  const extensions =
    step.extensions || offset.extensions
      ? { ...step.extensions, ...offset.extensions }
      : undefined

  return { ...step, ...offset, ...(extensions && { extensions }) }
}

/**
 * The point a start or end subpath of a range is at: the parent path followed
 * by the subpath (EPUB CFI 3.4).
 */
const concatenateSubpath = (
  parent: CfiPart[][],
  subpath: CfiSubpath,
): CfiPart[][] => {
  const parentPathsBeforeLast = parent.slice(0, -1)
  const lastParentPath = parent.at(-1) ?? []

  if (Array.isArray(subpath)) {
    // The first path of the subpath continues the last path of the parent,
    // and each of the others follows an indirection.
    const [continuation = [], ...pathsAfterIndirections] = subpath

    return [
      ...parentPathsBeforeLast,
      [...lastParentPath, ...continuation],
      ...pathsAfterIndirections,
    ]
  }

  const lastParentStep = lastParentPath.at(-1)

  if (!lastParentStep) {
    throw new Error(
      "Expected the parent path of a range to end at a step, for the offset of its start or end",
    )
  }

  return [
    ...parentPathsBeforeLast,
    [
      ...lastParentPath.slice(0, -1),
      endStepWithOffset(lastParentStep, subpath),
    ],
  ]
}

/**
 * Gives the point a range CFI starts at, or the point it ends at with
 * `to: "end"`: its parent path followed by its start or end subpath (EPUB CFI
 * 3.4). A CFI that is not a range is a point already, and comes back as it is.
 *
 * Given the text of a CFI, it gives the text of the point, with the
 * `epubcfi()` around it when the CFI has one. Given a parsed CFI, it gives the
 * parsed point. It reads no document.
 */
export function collapse(cfi: string, options?: CollapseOptions): string
export function collapse(cfi: ParsedCfi, options?: CollapseOptions): CfiPart[][]
export function collapse(
  cfi: string | ParsedCfi,
  { to = "start" }: CollapseOptions = {},
): string | CfiPart[][] {
  if (typeof cfi !== "string") {
    return isParsedCfiRange(cfi) ? concatenateSubpath(cfi.parent, cfi[to]) : cfi
  }

  const parsed = parse(cfi)

  if (!isParsedCfiRange(parsed)) return cfi

  const point = serialize(collapse(parsed, { to }))

  // A CFI can come without its `epubcfi()`: the point comes back the same way.
  return isCFI.test(cfi.trim()) ? point : unwrapCfi(point)
}
