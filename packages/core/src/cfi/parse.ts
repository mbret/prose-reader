import {
  getEpubCfiSpineItemref,
  isIndirectionOnly,
  isParsedCfiRange,
  parse,
} from "@prose-reader/cfi"

export type ProseParsedCfi = {
  isCfiRange: boolean
  itemIndex: number
}

const parseIfReadable = (cfi: string) => {
  try {
    return parse(cfi)
  } catch {
    return undefined
  }
}

/**
 * Root CFI are prose specific CFI that start with /0.
 * They are used when the item is not loaded and we have no other information
 * for the CFI available but still want to generate a CFI. This is the equivalent
 * of a fake CFI.
 */
export const isRootCfi = (cfi: string) => {
  const parsed = parseIfReadable(cfi)

  return !!parsed && isIndirectionOnly(parsed)
}

/**
 * Reads the spine item of a cfi, and whether it is a range. A cfi without a
 * spine itemref step is read as the first spine item. It returns `undefined`
 * for a cfi that cannot be read.
 */
export const parseCfi = (cfi: string): ProseParsedCfi | undefined => {
  const parsedCfi = parseIfReadable(cfi)

  if (!parsedCfi) return undefined

  return {
    isCfiRange: isParsedCfiRange(parsedCfi),
    itemIndex: getEpubCfiSpineItemref(parsedCfi)?.spineIndex ?? 0,
  }
}
