import type { ProseParsedCfi } from "@prose-reader/core"
import type { Annotation } from "../types.ts"

/**
 * An annotation as the enhancer reads it, with the read of its cfi. A cfi that
 * cannot be read names no spine item, so its annotation shows nowhere in the
 * book.
 */
export type RuntimeAnnotation = Annotation & {
  /**
   * The read of `cfi` that `reader.cfi.parseCfi` makes when `cfi` first
   * reaches the enhancer. The next lists keep it while they hold `cfi`. Pass
   * it to `reader.cfi.resolveCfi` rather than reading `cfi` again.
   * `undefined` when `cfi` cannot be read.
   */
  parsedCfi: ProseParsedCfi | undefined
}
