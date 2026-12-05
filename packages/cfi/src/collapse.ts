import { type CfiPath, type ParsedCfi, parse, unwrapCfi } from "./parse.ts"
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
