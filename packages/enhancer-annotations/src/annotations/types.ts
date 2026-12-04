import type { Annotation } from "../types.ts"

/** An annotation as the enhancer reads it, with what its cfi says. */
export interface RuntimeAnnotation extends Annotation {
  /** The index of the spine item the cfi names. */
  itemIndex: number
  /** Whether the cfi is a range, as a highlight's is, and not a page's. */
  isCfiRange: boolean
}
