import type { NodePosition } from "../../../navigation/types.ts"
import type { PageEntry } from "../../../spine/Pages.ts"
import type { SpineItem } from "../../../spineItem/SpineItem.ts"
import { buildChapterInfoFromChain, safeDecode } from "./shared.ts"
import type { ChapterInfo, FlatTocEntry, TocPathEntry } from "./types.ts"

/**
 * Whether a node is one of the DOM's `CharacterData` nodes, whose offsets
 * count characters rather than children.
 */
const isCharacterData = (node: Node): node is CharacterData =>
  node.nodeType === Node.TEXT_NODE ||
  node.nodeType === Node.CDATA_SECTION_NODE ||
  node.nodeType === Node.COMMENT_NODE ||
  node.nodeType === Node.PROCESSING_INSTRUCTION_NODE

/**
 * A collapsed range at a place: before the node itself when the place has no
 * offset, else at its offset, clamped to the node.
 */
const createCollapsedRangeAtPosition = (
  doc: Document,
  position: NodePosition,
) => {
  const { node, offset } = position
  const range = doc.createRange()

  if (offset === undefined && node.parentNode) {
    range.setStartBefore(node)
  } else {
    const maxOffset = isCharacterData(node)
      ? node.length
      : node.childNodes.length

    range.setStart(node, Math.max(0, Math.min(offset ?? 0, maxOffset)))
  }

  range.collapse(true)

  return range
}

const isRangeAtOrBeforeUpperBound = ({
  rangeToTest,
  upperBoundRange,
}: {
  rangeToTest: Range
  upperBoundRange: Range
}) => {
  return (
    rangeToTest.compareBoundaryPoints(Range.START_TO_START, upperBoundRange) < 0
  )
}

const createDocumentEndRange = (doc: Document) => {
  const range = doc.createRange()
  const container = doc.body ?? doc.documentElement

  if (!container) return undefined

  range.selectNodeContents(container)
  range.collapse(false)

  return range
}

const isAnchorAtNextPageBoundary = ({
  anchorNode,
  nextPageNode,
}: {
  anchorNode: Element
  nextPageNode: Node
}) => {
  return anchorNode === nextPageNode || anchorNode.contains(nextPageNode)
}

/**
 * Resolve chapter/subchapter by DOM order instead of layout position.
 *
 * Why:
 * - Avoid `getBoundingClientRect`/layout reads in chapter resolution.
 * - Keep result deterministic from document structure and TOC order.
 *
 * How:
 * - Use the next page first visible node as the upper bound of the current page.
 * - If there is no next page in the same spine item, use document end as upper bound.
 * - Keep the latest anchor candidate whose DOM position is strictly < upper bound.
 * - If no anchor candidate matches, fallback to the latest non-anchor chain.
 *
 * Pitfalls:
 * - Assumes DOM order reflects reading order. In documents with heavy absolute
 *   positioning, visual order can differ from DOM order.
 * - Requires anchors to exist in the loaded document (`getElementById`).
 * - If `nextPageEntry` exists but has no first visible node,
 *   we cannot infer current page upper bound reliably and return `undefined`.
 */
export const resolveChapterInfoFromVisibleNode = ({
  node,
  candidates,
  spineItem,
  nextPageEntry,
}: {
  candidates: FlatTocEntry[]
  node: Node | undefined
  spineItem: SpineItem
  nextPageEntry: PageEntry | undefined
}): ChapterInfo | undefined => {
  if (!node || !spineItem) return undefined
  if (candidates.length === 0) return undefined

  const doc = spineItem.loadedDocument
  if (!doc || node.ownerDocument !== doc) return undefined

  const nextPageFirstVisibleNode = nextPageEntry?.firstVisibleNode
  const nextPageNode = nextPageFirstVisibleNode?.node
  const upperBoundRange = nextPageEntry
    ? nextPageFirstVisibleNode && nextPageNode?.ownerDocument === doc
      ? createCollapsedRangeAtPosition(doc, nextPageFirstVisibleNode)
      : undefined
    : createDocumentEndRange(doc)

  if (!upperBoundRange) return undefined

  const hasUsableNextPageNode =
    nextPageEntry !== undefined &&
    nextPageNode !== undefined &&
    nextPageNode.ownerDocument === doc

  let bestAnchoredChain: TocPathEntry[] | undefined
  let bestAnchoredRange: Range | undefined
  let bestFallbackChain: TocPathEntry[] | undefined

  for (const candidate of candidates) {
    if (!candidate.anchorId) {
      bestFallbackChain = candidate.chain
      continue
    }

    const anchorNode = doc.getElementById(safeDecode(candidate.anchorId))
    if (!anchorNode) continue
    if (
      hasUsableNextPageNode &&
      isAnchorAtNextPageBoundary({
        anchorNode,
        nextPageNode,
      })
    ) {
      continue
    }

    const anchorRange = doc.createRange()
    anchorRange.setStartBefore(anchorNode)
    anchorRange.collapse(true)

    if (
      isRangeAtOrBeforeUpperBound({
        rangeToTest: anchorRange,
        upperBoundRange,
      }) &&
      (!bestAnchoredRange ||
        anchorRange.compareBoundaryPoints(
          Range.START_TO_START,
          bestAnchoredRange,
        ) > 0)
    ) {
      bestAnchoredChain = candidate.chain
      bestAnchoredRange = anchorRange
    }
  }

  const bestChain = bestAnchoredChain ?? bestFallbackChain

  return bestChain ? buildChapterInfoFromChain(bestChain) : undefined
}
