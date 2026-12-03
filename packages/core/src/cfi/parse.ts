import {
  collapse,
  getEpubCfiSpineItemref,
  isIndirectionOnly,
  isParsedCfiRange,
  parse,
} from "@prose-reader/cfi"

export type ProseParsedCfi = {
  isCfiRange: boolean
  itemIndex: number
}

/**
 * Root CFI are prose specific CFI that start with /0.
 * They are used when the item is not loaded and we have no other information
 * for the CFI available but still want to generate a CFI. This is the equivalent
 * of a fake CFI.
 */
export const isRootCfi = (cfi: string) => {
  const parsed = parse(cfi)

  return isIndirectionOnly(parsed)
}

/**
 * Reads the spine item of a cfi, and the character offset it ends at. A cfi
 * without a spine itemref step is read as the first spine item.
 */
export const parseCfi = (cfi: string): ProseParsedCfi & { offset: number } => {
  const parsedCfi = parse(cfi)
  const offset = collapse(parsedCfi, { to: "end" }).at(-1)?.at(-1)?.offset

  return {
    isCfiRange: isParsedCfiRange(parsedCfi),
    itemIndex: getEpubCfiSpineItemref(parsedCfi)?.spineIndex ?? 0,
    offset: offset ?? 0,
  }
}
