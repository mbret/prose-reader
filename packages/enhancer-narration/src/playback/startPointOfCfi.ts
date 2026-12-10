import { collapse } from "@prose-reader/cfi"

/**
 * The point a cfi starts at, as a cfi: the start of a range, or the cfi
 * itself when it names a point. `undefined` for a cfi that cannot be read.
 */
export const getStartPointOfCfi = (cfi: string) => {
  try {
    return collapse(cfi)
  } catch {
    return undefined
  }
}
