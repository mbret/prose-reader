import type { ProseParsedCfi } from "@prose-reader/core"
import type { Annotation } from "../types.ts"

/**
 * An annotation as the enhancer gives it, with its parsed cfi. A cfi that
 * cannot be parsed names no spine item, so its annotation shows nowhere in the
 * book.
 */
export type RuntimeAnnotation = Annotation & {
  /**
   * `cfi` as `reader.book.cfi.parseCfi` parses it. The enhancer parses `cfi` at
   * the first list that holds it, with the `cfi.beforeResolve` hooks that are
   * registered then, and keeps the result until the first list that does not
   * hold it, or until the reader shows another book. Pass it to
   * `reader.book.cfi.resolveCfi` rather than parsing `cfi` again. `undefined`
   * when `cfi` cannot be parsed.
   */
  parsedCfi: ProseParsedCfi | undefined
}
