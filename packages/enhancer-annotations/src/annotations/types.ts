import type { ProseParsedCfi } from "@prose-reader/core"
import type { Annotation } from "../types.ts"

/**
 * An annotation as the enhancer reads it, with the read of its cfi. A cfi that
 * cannot be read names no spine item, so its annotation shows nowhere in the
 * book.
 */
export type RuntimeAnnotation = Annotation & {
  /**
   * The read of `cfi` that `reader.cfi.parseCfi` makes. The enhancer keeps it
   * from the first list that holds `cfi` to the first list that does not, so
   * it keeps what the `cfi.beforeResolve` hooks registered at that first list
   * gave. Pass it to `reader.cfi.resolveCfi` rather than reading `cfi` again.
   * `undefined` when `cfi` cannot be read.
   */
  parsedCfi: ProseParsedCfi | undefined
}
