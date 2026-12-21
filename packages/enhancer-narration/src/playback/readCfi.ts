import { collapse } from "@prose-reader/cfi"
import type { ProseParsedCfi, ReaderBook } from "@prose-reader/core"

/** What the narration reads of a cfi. */
export type ReadOfCfi = {
  /** The cfi as `reader.book.cfi.parseCfi()` reads it. */
  parsedCfi: ProseParsedCfi
  /**
   * The point the cfi starts at, as a cfi: the start of a range, or the cfi
   * itself when it names a point.
   */
  startPointCfi: string
}

/** `undefined` for a text that is not a cfi. */
const getStartPointOfCfi = (cfi: string) => {
  try {
    return collapse(cfi)
  } catch {
    return undefined
  }
}

/** `undefined` for a cfi that cannot be read. */
export const readCfi = (
  book: ReaderBook,
  cfi: string,
): ReadOfCfi | undefined => {
  const parsedCfi = book.cfi.parseCfi(cfi)
  // The start point comes from the text, not from `parsedCfi`: the
  // `cfi.beforeResolve` hooks may have changed `parsedCfi`, and the reader
  // runs them again on the cfi it is asked to go to.
  const startPointCfi = getStartPointOfCfi(cfi)

  return parsedCfi && startPointCfi !== undefined
    ? { parsedCfi, startPointCfi }
    : undefined
}
