import {
  type CfiPart,
  collapse,
  isIndirectionOnly,
  isParsedCfiRange,
  parse,
} from "@prose-reader/cfi"

export type ProseParsedCfi = {
  isCfiRange: boolean
  itemIndex: number
}

const hasIndirectionMarker = (part: CfiPart[]) => {
  return part[0]?.index === 6 && part.length > 1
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

const extractIndirectionPart = (point: CfiPart[][]) => {
  const [firstPath] = point

  return firstPath && hasIndirectionMarker(firstPath) ? firstPath : undefined
}

/**
 * Reads the spine item of a cfi, and the character offset it ends at. The
 * spine item of a range is the one it starts in.
 */
export const parseCfi = (cfi: string): ProseParsedCfi & { offset: number } => {
  const parsedCfi = parse(cfi)
  const indirectionPart = extractIndirectionPart(collapse(parsedCfi))
  const itemIndexPart = (indirectionPart ?? [])[1]
  const parsedSpineItemIndex = itemIndexPart?.index ?? 2
  const spineItemIndex = parsedSpineItemIndex / 2 - 1
  const isCfiRange = isParsedCfiRange(parsedCfi)
  const offset = collapse(parsedCfi, { to: "end" }).at(-1)?.at(-1)?.offset

  return {
    isCfiRange,
    itemIndex: spineItemIndex,
    offset: offset ?? 0,
  }
}
