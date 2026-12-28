import { isElement } from "@prose-reader/cfi"
import { getNextNodeInDocumentOrder, getRangeFromNode } from "../utils/dom.ts"
import { DocumentFramePlacement } from "./DocumentFramePlacement.ts"
import type { SpineItem } from "./SpineItem.ts"

/**
 * The first box a node lays out, from `offset` on: where it starts, on the
 * page it starts on. The rect around all its boxes has its left edge on the
 * last page the node reaches when pages run right to left. `undefined` when
 * the node isn't rendered: `display: none`, or inside it.
 *
 * A rect alone cannot tell a node that isn't rendered from one that is. A
 * node that isn't rendered measures an empty rect at `x === 0`, the same `x`
 * as rendered text at the item's left edge, such as a page's first line
 * without a horizontal margin. Only a rendered node has client rects, whatever
 * their size: an element without one still has its box, a collapsed range in
 * text its line's.
 */
const getRenderedRectOfNode = (node: Node, offset: number) => {
  const range = getRangeFromNode(node, offset)

  /**
   * The boundary after an element's last child, where the range is
   * collapsed, is where the element's contents end.
   */
  if (range?.collapsed && node.hasChildNodes())
    return getRenderedEndOfContents(node)

  const rangeBox = range?.getClientRects()[0]

  if (rangeBox) return rangeBox

  /**
   * A range that selects no box in an element rendered all the same, such
   * as an `img`, which has no contents, or a `video`, whose sources lay out
   * none: the element's own first box is measured.
   */
  return isElement(node) ? node.getClientRects()[0] : undefined
}

/**
 * The last box a node's contents lay out, or, when they lay out none, as a
 * `video`'s sources, the last of its own: where its contents end, pages
 * after where it starts when it spans several.
 */
const getRenderedEndOfContents = (node: Node) => {
  const contents = node.ownerDocument?.createRange()

  contents?.selectNodeContents(node)

  const getLastBox = (boxes: DOMRectList | undefined) =>
    boxes?.item(boxes.length - 1) ?? undefined

  return (
    getLastBox(contents?.getClientRects()) ??
    (isElement(node) ? getLastBox(node.getClientRects()) : undefined)
  )
}

/**
 * The rect of the first content rendered after a node and outside it, in
 * document order: the first text or childless element, such as an `img`,
 * that has a box.
 */
const getRenderedRectAfterNode = (node: Node) => {
  let candidate = getNextNodeInDocumentOrder(node, { skipDescendants: true })

  while (candidate) {
    const isTextOrChildlessElement =
      candidate.nodeType === Node.TEXT_NODE ||
      (isElement(candidate) && !candidate.hasChildNodes())
    const renderedRect = isTextOrChildlessElement
      ? getRenderedRectOfNode(candidate, 0)
      : undefined

    if (renderedRect) return renderedRect

    candidate = getNextNodeInDocumentOrder(candidate, {
      skipDescendants: false,
    })
  }

  return undefined
}

/**
 * Gives the page of an item that a box rendered in its document starts on.
 * It measures where the frame of that document sits in the item once, for
 * all the boxes it is then asked about.
 */
const createPageIndexLookupForRenderedBoxes = (spineItem: SpineItem) => {
  const framePlacement = DocumentFramePlacement.measure({
    itemElement: spineItem.containerElement,
    frameElement: spineItem.renderer.getDocumentFrame(),
  })

  return (renderedBox: DOMRect) =>
    spineItem.pageGeometry.getPageIndexFromPosition(
      framePlacement.toSpineItemPosition(renderedBox),
    )
}

/**
 * The page of its item a node starts on, from `offset` on.
 *
 * A node that isn't rendered, `display: none` or inside it, is where the
 * content after it is: a hidden page-break marker is on the page it breaks
 * to. With nothing rendered after it, it is past everything shown, on the
 * item's last page.
 */
export const getSpineItemPageIndexFromNode = (
  node: Node,
  offset: number,
  spineItem: SpineItem,
) => {
  const renderedBox =
    getRenderedRectOfNode(node, offset) ?? getRenderedRectAfterNode(node)

  if (!renderedBox) return spineItem.pageGeometry.numberOfPages - 1

  return createPageIndexLookupForRenderedBoxes(spineItem)(renderedBox)
}

/**
 * The indexes of the pages of its item that a range starts and ends on, as
 * the document of the item is laid out now: the pages of the first and of the
 * last box that its contents lay out.
 *
 * A box without an area holds no content of the range, as the one of a text
 * node that the range only reaches the edge of: it does not count. A range
 * that lays out no box with an area, such as a collapsed one, is on one page:
 * the one {@link getSpineItemPageIndexFromNode} finds for the point it starts
 * at.
 */
export const getSpineItemPageIndexesFromRange = (
  range: Range,
  spineItem: SpineItem,
) => {
  const boxesWithContent = Array.from(range.getClientRects()).filter(
    ({ width, height }) => width > 0 && height > 0,
  )
  const firstBoxWithContent = boxesWithContent[0]
  const lastBoxWithContent = boxesWithContent[boxesWithContent.length - 1]

  if (!firstBoxWithContent || !lastBoxWithContent) {
    const pageIndexOfStartPoint = getSpineItemPageIndexFromNode(
      range.startContainer,
      range.startOffset,
      spineItem,
    )

    return {
      beginPageIndex: pageIndexOfStartPoint,
      endPageIndex: pageIndexOfStartPoint,
    }
  }

  const getPageIndexOfRenderedBox =
    createPageIndexLookupForRenderedBoxes(spineItem)

  return {
    beginPageIndex: getPageIndexOfRenderedBox(firstBoxWithContent),
    endPageIndex: getPageIndexOfRenderedBox(lastBoxWithContent),
  }
}

/** Where the page a node starts on, from `offset` on, starts in its item. */
export const getSpineItemPositionFromNode = (
  node: Node,
  offset: number,
  spineItem: SpineItem,
) =>
  spineItem.pageGeometry.getPositionFromPageIndex(
    getSpineItemPageIndexFromNode(node, offset, spineItem),
  )
