import { findTags, readAttributes } from "../markup.ts"
import { type Kf8Flow, type Kf8Part, readKf8PartMarkups } from "./kf8Layout.ts"
import { findSvgFlowImages } from "./kf8SvgFlows.ts"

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
  /** Whether the document shows an SVG flow, which goes inside it. */
  showsSvgFlow: boolean
}

/**
 * What opening a KF8 book finds out about each of its documents, in reading
 * order.
 * - The header decides the layout of every document when it declares it.
 *   Calibre does not declare it: each page of a fixed-layout book gives its
 *   size in a `viewport` meta tag instead, in the head of the document,
 *   which is in its skeleton. A document gets a fixed layout from its
 *   viewport when the first document has one too.
 * - The documents that show an SVG flow are found only by reading them.
 *
 * So the skeleton of the first document is read, and every document only
 * when it has a viewport or when the book has SVG flows.
 */
export const scanKf8Documents = async ({
  parts,
  declaredFixedLayout,
  svgFlows,
  readBinaryText,
}: {
  parts: readonly Kf8Part[]
  declaredFixedLayout: boolean | undefined
  /** By flow index. */
  svgFlows: ReadonlyMap<number, Kf8Flow>
  /** Reads a range of the decompressed text as a binary string. */
  readBinaryText: (start: number, end: number) => Promise<string>
}): Promise<Kf8DocumentFacts[]> => {
  const hasFirstSkeletonViewport = async () => {
    const [firstPart] = parts

    return (
      firstPart !== undefined &&
      hasViewportDimensions(
        await readBinaryText(
          firstPart.start,
          firstPart.start + firstPart.skeletonLength,
        ),
      )
    )
  }
  const readsEveryDocument =
    svgFlows.size > 0 ||
    (declaredFixedLayout === undefined && (await hasFirstSkeletonViewport()))

  if (!readsEveryDocument) {
    return parts.map(() => ({
      isPrePaginated: declaredFixedLayout ?? false,
      showsSvgFlow: false,
    }))
  }

  const markups = await readKf8PartMarkups(parts, readBinaryText)
  const [firstMarkup] = markups
  const hasFirstDocumentViewport =
    firstMarkup !== undefined && hasViewportDimensions(firstMarkup)

  return markups.map((markup) => ({
    isPrePaginated:
      declaredFixedLayout ??
      (hasFirstDocumentViewport && hasViewportDimensions(markup)),
    showsSvgFlow: findSvgFlowImages(markup, svgFlows).length > 0,
  }))
}
