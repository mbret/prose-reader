import type { NodePosition } from "../navigation/types.ts"
import {
  getFirstNodeInBox,
  getNextNodeInDocumentOrder,
  getRangeFromNode,
  isHtmlElement,
} from "../utils/dom.ts"
import { isDefined } from "../utils/isDefined.ts"
import { DocumentFramePlacement } from "./DocumentFramePlacement.ts"
import type { SpineItem } from "./SpineItem.ts"
import { SpineItemPosition } from "./types.ts"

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
  return isHtmlElement(node) ? node.getClientRects()[0] : undefined
}

/** The boxes that a node's contents lay out: none for an `img`. */
const getRenderedRectsOfContents = (node: Node) => {
  const contents = node.ownerDocument?.createRange()

  contents?.selectNodeContents(node)

  return contents?.getClientRects()
}

/**
 * The last box a node's contents lay out, or, when they lay out none, as a
 * `video`'s sources, the last of its own: where its contents end, pages
 * after where it starts when it spans several.
 */
const getRenderedEndOfContents = (node: Node) => {
  const getLastBox = (boxes: DOMRectList | undefined) =>
    boxes?.item(boxes.length - 1) ?? undefined

  return (
    getLastBox(getRenderedRectsOfContents(node)) ??
    (isHtmlElement(node) ? getLastBox(node.getClientRects()) : undefined)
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
      (isHtmlElement(candidate) && !candidate.hasChildNodes())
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

/** The part of an image or a video that is below a place in it. */
const getRectBelowSpatialOffset = (
  { x, y, width, height }: DOMRect,
  [, percentAbove]: NonNullable<NodePosition["spatial"]>,
) => {
  const heightAbove = (height * percentAbove) / 100

  return new DOMRect(x, y + heightAbove, width, height - heightAbove)
}

/**
 * The first box rendered from a place on.
 *
 * A node that isn't rendered, `display: none` or inside it, is where the
 * content after it is: a hidden page-break marker is on the page it breaks
 * to. `undefined` with nothing rendered after it: the node is past everything
 * shown.
 */
const getRenderedRectAtPosition = ({
  node,
  offset = 0,
  spatial,
}: NodePosition) => {
  const rectOfNode = getRenderedRectOfNode(node, offset)

  if (!rectOfNode) return getRenderedRectAfterNode(node)

  return spatial ? getRectBelowSpatialOffset(rectOfNode, spatial) : rectOfNode
}

/** The first box that the contents of a document lay out. */
const getRenderedRectOfFirstContent = ({ loadedDocument }: SpineItem) =>
  loadedDocument && getRenderedRectAfterNode(loadedDocument.head)

/** The margin of its body, which the reader and the enhancers set. */
const getTopMarginOfDocument = ({ loadedDocument }: SpineItem) => {
  const body = loadedDocument?.body
  const style = body && loadedDocument.defaultView?.getComputedStyle(body)

  return Number.parseFloat(style?.marginTop ?? ``) || 0
}

const measureFramePlacement = (spineItem: SpineItem) =>
  DocumentFramePlacement.measure({
    itemElement: spineItem.containerElement,
    frameElement: spineItem.renderer.getDocumentFrame(),
  })

/** The page of its item a place is on: the last one past everything shown. */
export const getSpineItemPageIndexFromNode = (
  position: NodePosition,
  spineItem: SpineItem,
) => {
  const renderedBox = getRenderedRectAtPosition(position)

  if (!renderedBox) return spineItem.pageGeometry.numberOfPages - 1

  return spineItem.pageGeometry.getPageIndexFromPosition(
    measureFramePlacement(spineItem).toSpineItemPosition(renderedBox),
  )
}

/**
 * The boxes that a range lays out, in its item, as the document of the item
 * is laid out now.
 *
 * A box without an area holds no content of the range, as the one of a text
 * node that the range only reaches the edge of: it does not count. A range
 * that lays out no box with an area, such as a collapsed one, has the box of
 * the content at the point it starts at. It has none when nothing is rendered
 * from there on.
 */
export const getBoxesInSpineItemFromRange = (
  range: Range,
  spineItem: SpineItem,
) => {
  const boxesWithContent = Array.from(range.getClientRects()).filter(
    ({ width, height }) => width > 0 && height > 0,
  )
  const renderedBoxes =
    boxesWithContent.length > 0
      ? boxesWithContent
      : [
          getRenderedRectAtPosition({
            node: range.startContainer,
            offset: range.startOffset,
          }),
        ].filter(isDefined)
  const framePlacement = measureFramePlacement(spineItem)

  return renderedBoxes.map((box) => framePlacement.toSpineItemBox(box))
}

/** Where the page a place is on starts in its item. */
export const getPagePositionInSpineItemFromNode = (
  position: NodePosition,
  spineItem: SpineItem,
) =>
  spineItem.pageGeometry.getPositionFromPageIndex(
    getSpineItemPageIndexFromNode(position, spineItem),
  )

/**
 * Whether an item is a page of fixed layout that is on screen as a whole, as
 * it is laid out now. In a book that scrolls, one can be taller than the
 * screen.
 */
export const isFixedPageThatFitsOnScreen = (spineItem: SpineItem) =>
  spineItem.renditionLayout === `pre-paginated` &&
  spineItem.pageGeometry.numberOfPages === 1

/**
 * Whether the reader scrolls to the lines of an item, as it is laid out now.
 * It goes to the pages of the item when pages turn, and in two kinds of
 * document of a book that scrolls. The lines of vertical writing run down its
 * pages. A page of fixed layout that fits on screen is shown whole.
 */
export const isScrolledByLine = (spineItem: SpineItem) =>
  spineItem.layoutInputs?.settings.computedPageTurnMode === `scrollable` &&
  !isFixedPageThatFitsOnScreen(spineItem) &&
  !spineItem.isUsingVerticalWriting()

/**
 * How far down its item to scroll to a place: to its line, or its point of an
 * image, less the margin that the document has before its first line. It then
 * has that margin above it on screen, clear of what the margin makes room
 * for.
 *
 * The first line of a document can have more space than that above it, as a
 * title does. The space is a part of the document, so that line scrolls to the
 * start of the item.
 *
 * It is for an item that {@link isScrolledByLine}.
 */
export const getScrollPositionInSpineItemFromNode = (
  position: NodePosition,
  spineItem: SpineItem,
) => {
  const renderedBox = getRenderedRectAtPosition(position)

  if (!renderedBox)
    return getPagePositionInSpineItemFromNode(position, spineItem)

  const boxOfFirstContent = getRenderedRectOfFirstContent(spineItem)
  const isOnFirstLineOfDocument =
    boxOfFirstContent !== undefined && renderedBox.y <= boxOfFirstContent.y

  if (isOnFirstLineOfDocument) return new SpineItemPosition({ x: 0, y: 0 })

  const { y } = measureFramePlacement(spineItem).toSpineItemPosition({
    x: renderedBox.x,
    y: renderedBox.y - getTopMarginOfDocument(spineItem),
  })

  return new SpineItemPosition({ x: 0, y: Math.max(0, y) })
}

/**
 * The first line that a screen shows of an item, from where the top margin of
 * its document ends on, or the first element without contents, such as an
 * image, when that comes before any text: the place that
 * {@link getScrollPositionInSpineItemFromNode} scrolls the nearest to `top`
 * for. `top` is where the screen starts, down the item.
 *
 * Two kinds of node on the screen are not its first line:
 * - A line that is more than half above that point. A line can also reach into
 *   the box of the line after it, so a screen that starts with a line has the
 *   end of the line before it.
 * - An element that shows only blank space there, as a chapter that ends with
 *   some. Its contents can be far above the screen.
 */
export const getFirstNodeOnScreenOfSpineItem = ({
  spineItem,
  top,
  height,
}: {
  spineItem: SpineItem
  top: number
  height: number
}): NodePosition | undefined => {
  const { loadedDocument } = spineItem

  if (!loadedDocument?.body) return undefined

  const screen = measureFramePlacement(spineItem).toFrameBox({
    left: 0,
    right: spineItem.layoutInfo.width,
    top,
    bottom: top + height,
  })
  const topOfFirstLine = screen.top + getTopMarginOfDocument(spineItem)

  const getFirstNodeFrom = (top: number): NodePosition | undefined => {
    if (top >= screen.bottom) return undefined

    const firstNode = getFirstNodeInBox(loadedDocument, { ...screen, top })

    if (!firstNode) return undefined

    const { node, offset } = firstNode

    if (offset === undefined) {
      const showsOnlyBlankSpace = !!getRenderedRectsOfContents(node)?.length

      return showsOnlyBlankSpace && isHtmlElement(node)
        ? getFirstNodeFrom(node.getBoundingClientRect().bottom)
        : firstNode
    }

    const line = getRenderedRectOfNode(node, offset)
    const isMostlyAboveFirstLine =
      line !== undefined &&
      line.bottom > top &&
      line.top + line.height / 2 < topOfFirstLine

    return isMostlyAboveFirstLine
      ? (getFirstNodeFrom(line.bottom) ?? firstNode)
      : firstNode
  }

  return getFirstNodeFrom(topOfFirstLine)
}
