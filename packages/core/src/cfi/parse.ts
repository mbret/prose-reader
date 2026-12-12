import {
  getEpubCfiSpineItemref,
  isIndirectionOnly,
  isParsedCfiRange,
  type ParsedCfi,
  parse,
} from "@prose-reader/cfi"

/** A cfi as core reads it: its parsed form, and what core reads from it. */
export type ProseParsedCfi = {
  /** The cfi as `parse` of `@prose-reader/cfi` reads it. */
  parsed: ParsedCfi
  /**
   * The index of the spine item the cfi names. A cfi without a spine itemref
   * step names the first spine item.
   */
  itemIndex: number
  /** Whether the cfi is a range. */
  isCfiRange: boolean
  /**
   * Whether the cfi names only its spine item, as a root cfi does: it stands
   * for the start of the item.
   */
  isRootCfi: boolean
}

const parseIfReadable = (cfi: string) => {
  try {
    return parse(cfi)
  } catch {
    return undefined
  }
}

/**
 * Reads a cfi. It returns `undefined` for a cfi that cannot be read, such as
 * a stored string that is not a cfi.
 */
export const parseCfi = (cfi: string): ProseParsedCfi | undefined => {
  const parsed = parseIfReadable(cfi)

  if (!parsed) return undefined

  return {
    parsed,
    itemIndex: getEpubCfiSpineItemref(parsed)?.spineIndex ?? 0,
    isCfiRange: isParsedCfiRange(parsed),
    isRootCfi: isIndirectionOnly(parsed),
  }
}
