import type { Annotation } from "../types.ts"

/**
 * An annotation as the enhancer reads it, with what its cfi says. A cfi that
 * cannot be read names no spine item, so its annotation shows nowhere in the
 * book.
 */
export type RuntimeAnnotation = Annotation &
  (
    | {
        /** The index of the spine item the cfi names. */
        itemIndex: number
        /** Whether the cfi is a range, as a highlight's is, and not a page's. */
        isCfiRange: boolean
      }
    | {
        /** The cfi cannot be read. */
        itemIndex: undefined
        /** The cfi cannot be read. */
        isCfiRange: undefined
      }
  )
