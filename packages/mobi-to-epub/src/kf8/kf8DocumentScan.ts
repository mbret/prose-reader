import { findTags, readAttributes } from "../markup.ts"
import { type Kf8Part, readKf8PartMarkups } from "./kf8Layout.ts"

/** A `width` or a `height` key with a number, in the content of a viewport. */
const VIEWPORT_WIDTH = /(?:^|[,;])\s*width\s*=\s*\d/i
const VIEWPORT_HEIGHT = /(?:^|[,;])\s*height\s*=\s*\d/i

/**
 * Whether the head of a document has a `viewport` meta tag with a width and
 * a height, as each page of a fixed-layout book has.
 */
const hasViewportDimensions = (markup: string) => {
  for (const tag of findTags(markup)) {
    if (tag.isEndTag) continue

    if (tag.name === "body") return false

    if (tag.name !== "meta") continue

    const attributes = readAttributes(tag)

    if (attributes.get("name")?.toLowerCase() === "viewport") {
      const content = attributes.get("content") ?? ""

      return VIEWPORT_WIDTH.test(content) && VIEWPORT_HEIGHT.test(content)
    }
  }

  return false
}

/** What opening a KF8 book finds out about a document. */
export type Kf8DocumentFacts = {
  /** Whether the document has a fixed layout. */
  isPrePaginated: boolean
}

/**
 * What opening a KF8 book finds out about each of its documents, in reading
 * order. The header decides the layout of every document when it declares
 * it. Calibre does not declare it: each page of a fixed-layout book gives
 * its size in a `viewport` meta tag instead, in the head of the document,
 * which is in its skeleton. The skeleton of the first document is read, and
 * every document only when it has one.
 */
export const scanKf8Documents = async ({
  parts,
  declaredFixedLayout,
  readBinaryText,
}: {
  parts: readonly Kf8Part[]
  declaredFixedLayout: boolean | undefined
  /** Reads a range of the decompressed text as a binary string. */
  readBinaryText: (start: number, end: number) => Promise<string>
}): Promise<Kf8DocumentFacts[]> => {
  if (declaredFixedLayout !== undefined) {
    return parts.map(() => ({ isPrePaginated: declaredFixedLayout }))
  }

  const [firstPart] = parts
  const firstSkeleton =
    firstPart &&
    (await readBinaryText(
      firstPart.start,
      firstPart.start + firstPart.skeletonLength,
    ))

  if (firstSkeleton === undefined || !hasViewportDimensions(firstSkeleton)) {
    return parts.map(() => ({ isPrePaginated: false }))
  }

  return (await readKf8PartMarkups(parts, readBinaryText)).map((markup) => ({
    isPrePaginated: hasViewportDimensions(markup),
  }))
}
