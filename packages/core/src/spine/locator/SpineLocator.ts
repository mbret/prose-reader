import type { NodePosition } from "../../navigation/types.ts"
import * as nodeLocation from "../../spineItem/nodeLocation.ts"
import type { SpineItem } from "../../spineItem/SpineItem.ts"
import { SpineItemPosition } from "../../spineItem/types.ts"
import type { ViewportSlicePosition } from "../../viewport/types.ts"
import type { SpineItemsManager } from "../SpineItemsManager.ts"
import type { SpineLayout } from "../SpineLayout.ts"
import { type SpinePosition, UnboundSpinePosition } from "../types.ts"
import { getItemVisibilityForPosition } from "./getItemVisibilityForPosition.ts"
import { getSpineItemFromPosition } from "./getSpineItemFromPosition.ts"
import { getSpinePositionFromSpineItemPosition } from "./getSpinePositionFromSpineItemPosition.ts"
import {
  getLaidOutViewportSliceAt,
  getVisibleSpineItemsFromPosition,
  getVisibleSpineItemsFromSlice,
} from "./getVisibleSpineItemsFromPosition.ts"
import { isBoxShownBySlice } from "./isBoxShownBySlice.ts"

export type SpineLocator = ReturnType<typeof createSpineLocator>

/** A page of a spine item, by its index in the item. */
export type SpineItemPage = {
  spineItem: SpineItem
  pageIndex: number
}

/** The first and last pages that a position shows, in reading order. */
export type VisiblePageEdges = {
  begin: SpineItemPage
  end: SpineItemPage
}

const VISIBILITY_THRESHOLD: { type: "percentage"; value: number } = {
  type: "percentage",
  value: 0.5,
}

export const createSpineLocator = ({
  spineItemsManager,
  spineLayout,
}: {
  spineItemsManager: SpineItemsManager
  spineLayout: SpineLayout
}) => {
  const getSpineItemPositionFromSpinePosition = (
    position: SpinePosition | UnboundSpinePosition,
    spineItem: SpineItem,
  ): SpineItemPosition => {
    const { left, top } = spineLayout.getSpineItemSpineLayoutInfo(spineItem)

    /**
     * For this case the global offset move from right to left but this specific item
     * reads from left to right. This means that when the offset is at the start of the item
     * it is in fact at his end. This behavior can be observed in `haruko` about chapter.
     * @example
     * <---------------------------------------------------- global offset
     * item offset ------------------>
     * [item2 (page0 - page1 - page2)] [item1 (page1 - page0)] [item0 (page0)]
     */
    // if (context.isRTL() && itemReadingDirection === 'ltr') {
    //   return (end - readingOrderViewOffset) - context.getPageSize().width
    // }

    return new SpineItemPosition({
      /**
       * when using spread the item could be on the right and therefore will be negative
       * @example
       * 400 (position = viewport), page of 200
       * 400 - 600 = -200.
       * However we can assume we are at 0, because we in fact can see the beginning of the item
       */
      x: Math.max(position.x - left, 0),
      y: Math.max(position.y - top, 0),
    })
  }

  const getSpinePositionFromSpineItem = (spineItem: SpineItem) => {
    return getSpinePositionFromSpineItemPosition({
      spineItemPosition: new SpineItemPosition({ x: 0, y: 0 }),
      itemLayout: spineLayout.getSpineItemSpineLayoutInfo(spineItem),
    })
  }

  const getSpineItemFromIframe = (iframe: Element) => {
    return spineItemsManager.items.find((item) => {
      const element = item.renderer.getDocumentFrame()

      return element === iframe
    })
  }

  /**
   * The index of the page holding a node, from `offset` on, in its spine
   * item, or `undefined` when no item has that index.
   */
  function getSpineItemPageIndexFromNode(
    node: Node,
    offset: number | undefined,
    spineItem: SpineItem,
  ): number
  function getSpineItemPageIndexFromNode(
    node: Node,
    offset: number | undefined,
    spineItemIndex: number,
  ): number | undefined
  function getSpineItemPageIndexFromNode(
    node: Node,
    offset: number | undefined,
    spineItemOrIndex: SpineItem | number,
  ) {
    const spineItem = spineItemsManager.get(spineItemOrIndex)

    return spineItem
      ? nodeLocation.getSpineItemPageIndexFromNode(node, offset || 0, spineItem)
      : undefined
  }

  /**
   * The first and last pages of a spine item the absolute viewport shows at
   * a position: what a navigation there shows, whatever a zoom shows around
   * it.
   */
  const getVisiblePagesFromViewportPosition = ({
    position,
    threshold,
    spineItem,
    restrictToScreen,
  }: {
    position: SpinePosition | UnboundSpinePosition
    threshold:
      | { type: "percentage"; value: number }
      | { type: "pixels"; value: number }
    spineItem: SpineItem
    restrictToScreen?: boolean
  }):
    | {
        beginPageIndex: number
        endPageIndex: number
      }
    | undefined => {
    const { pageGeometry } = spineItem
    const { pageSize } = pageGeometry

    const pages = Array.from(Array(pageGeometry.numberOfPages)).map(
      (_, index) => {
        const spineItemPosition = pageGeometry.getPositionFromPageIndex(index)

        const spinePosition = getSpinePositionFromSpineItemPosition({
          spineItemPosition,
          itemLayout: spineLayout.getSpineItemSpineLayoutInfo(spineItem),
        })

        return {
          index,
          absolutePosition: {
            width: pageSize.width,
            height: pageSize.height,
            left: spinePosition.x,
            top: spinePosition.y,
            bottom: spinePosition.y + pageSize.height,
            right: spinePosition.x + pageSize.width,
          },
        }
      },
    )

    const viewportPosition = getLaidOutViewportSliceAt(position, spineLayout)

    const pagesVisible = pages.reduce<number[]>(
      (acc, { absolutePosition, index }) => {
        const { visible } = getItemVisibilityForPosition({
          viewportPosition,
          restrictToScreen,
          threshold,
          itemPosition: absolutePosition,
        })

        if (visible) {
          return [...acc, index]
        }

        return acc
      },
      [],
    )

    const beginPageIndex = pagesVisible[0]
    const endPageIndex = pagesVisible[pagesVisible.length - 1] ?? beginPageIndex

    if (beginPageIndex === undefined || endPageIndex === undefined)
      return undefined

    return {
      beginPageIndex,
      endPageIndex,
    }
  }

  /**
   * The pages of a spine item under the first and last pixels the absolute
   * viewport shows at a position, in reading order. The last pixel is where
   * `getItemVisibilityForPosition` ends the viewport. A pixel outside the
   * item is on the item's nearest page.
   */
  const getPagesUnderViewportCorners = (
    position: SpinePosition | UnboundSpinePosition,
    spineItem: SpineItem,
  ) => {
    const { x, y, width, height } = getLaidOutViewportSliceAt(
      position,
      spineLayout,
    )
    const getPageIndexUnderPixel = (pixel: { x: number; y: number }) =>
      spineItem.pageGeometry.getPageIndexFromPosition(
        getSpineItemPositionFromSpinePosition(
          new UnboundSpinePosition(pixel),
          spineItem,
        ),
      )
    const pageIndexUnderFirstPixel = getPageIndexUnderPixel({ x, y })
    const pageIndexUnderLastPixel = getPageIndexUnderPixel({
      x: x + width - 1,
      y: y + height - 1,
    })

    return {
      beginPageIndex: Math.min(
        pageIndexUnderFirstPixel,
        pageIndexUnderLastPixel,
      ),
      endPageIndex: Math.max(pageIndexUnderFirstPixel, pageIndexUnderLastPixel),
    }
  }

  /**
   * The first and last pages the absolute viewport shows at a position: the
   * begin and end edges of what a navigation there shows. An item or a page
   * counts when half of it is in view, or when it fills half of the
   * viewport. The edges are in the first and last items that count. When no
   * item counts, both are in the item the position is in, or else in the
   * first item.
   *
   * When no page of an edge's item counts, the begin edge is the earlier of
   * the item's pages under the viewport's first and last pixels in reading
   * order, and the end edge the later. That happens when the viewport is
   * split evenly between two pages: `getItemVisibilityForPosition` measures
   * the viewport one pixel short, so neither page shows half of itself.
   */
  const getVisiblePageEdgesFromPosition = (
    position: SpinePosition | UnboundSpinePosition,
  ): VisiblePageEdges | undefined => {
    const { beginIndex, endIndex } =
      getVisibleSpineItemsFromPosition({
        position,
        threshold: VISIBILITY_THRESHOLD,
        spineItemsManager,
        spineLayout,
      }) ?? {}
    const beginSpineItem = spineItemsManager.get(beginIndex)
    const endSpineItem = spineItemsManager.get(endIndex)

    if (!beginSpineItem || !endSpineItem) return undefined

    const getPagesShown = (spineItem: SpineItem) =>
      getVisiblePagesFromViewportPosition({
        position,
        spineItem,
        threshold: VISIBILITY_THRESHOLD,
      }) ?? getPagesUnderViewportCorners(position, spineItem)

    return {
      begin: {
        spineItem: beginSpineItem,
        pageIndex: getPagesShown(beginSpineItem).beginPageIndex,
      },
      end: {
        spineItem: endSpineItem,
        pageIndex: getPagesShown(endSpineItem).endPageIndex,
      },
    }
  }

  /**
   * The first line that a position shows in a book that scrolls, below the
   * top margin of its document, or the first element without contents, such
   * as an image, when that comes before any text.
   *
   * `undefined` when no spine item there has one: their documents are not laid
   * out, they show only blank space, or the reader does not scroll to their
   * lines, as when pages turn.
   */
  const getFirstNodeShownAtPosition = (
    position: SpinePosition | UnboundSpinePosition,
  ): (NodePosition & { spineItem: SpineItem }) | undefined => {
    const visibleSpineItems = getVisibleSpineItemsFromPosition({
      position,
      threshold: { type: "pixels", value: 0 },
      spineItemsManager,
      spineLayout,
    })

    if (!visibleSpineItems) return undefined

    const { beginIndex, endIndex } = visibleSpineItems

    for (const spineItem of spineItemsManager.items.slice(
      beginIndex,
      endIndex + 1,
    )) {
      if (!spineItem.value.isReady || !nodeLocation.isScrolledByLine(spineItem))
        continue

      const nodePosition = nodeLocation.getFirstNodeOnScreenOfSpineItem({
        spineItem,
        top:
          position.y - spineLayout.getSpineItemSpineLayoutInfo(spineItem).top,
        height: spineLayout.layoutInputs.viewportSize.height,
      })

      if (nodePosition) return { ...nodePosition, spineItem }
    }

    return undefined
  }

  /**
   * Whether a position shows some of the content of a range of a spine item,
   * as the document of the item is laid out now: a line of it, or any other
   * box, that is half in view or fills half of the viewport. A range whose
   * content is not rendered is shown nowhere.
   */
  const isRangeShownAtPosition = ({
    range,
    spineItem,
    position,
  }: {
    range: Range
    spineItem: SpineItem
    position: SpinePosition | UnboundSpinePosition
  }) => {
    const { left, top } = spineLayout.getSpineItemSpineLayoutInfo(spineItem)
    const viewportSliceInItem = getLaidOutViewportSliceAt(
      new UnboundSpinePosition({ x: position.x - left, y: position.y - top }),
      spineLayout,
    )

    return nodeLocation
      .getBoxesInSpineItemFromRange(range, spineItem)
      .some((box) => isBoxShownBySlice(box, viewportSliceInItem))
  }

  const isPositionWithinSpineItem = (
    position: ViewportSlicePosition | SpinePosition | UnboundSpinePosition,
    spineItem: SpineItem,
  ) => {
    const { bottom, left, right, top } =
      spineLayout.getSpineItemSpineLayoutInfo(spineItem)

    return (
      position.x >= left &&
      position.x <= right &&
      position.y <= bottom &&
      position.y >= top
    )
  }

  const getSpineItemPagePositionFromSpinePosition = (
    spinePosition: UnboundSpinePosition | SpinePosition,
  ) => {
    const spineItem = getSpineItemFromPosition({
      position: spinePosition,
      spineItemsManager,
      spineLayout,
    })

    if (!spineItem) {
      return undefined
    }

    const spineItemPosition = getSpineItemPositionFromSpinePosition(
      spinePosition,
      spineItem,
    )

    const { pageGeometry } = spineItem
    const spineItemPageIndex =
      pageGeometry.getPageIndexFromPosition(spineItemPosition)
    const spineItemPagePosition = pageGeometry.getPositionInPage(
      spineItemPosition,
      spineItemPageIndex,
    )

    return {
      spineItem,
      spineItemPageIndex,
      spineItemPagePosition,
      pageSize: pageGeometry.pageSize,
    }
  }

  return {
    getSpinePositionFromSpineItemPosition: ({
      spineItem,
      spineItemPosition,
    }: {
      spineItemPosition: SpineItemPosition
      spineItem: SpineItem
    }) => {
      const itemLayout = spineLayout.getSpineItemSpineLayoutInfo(spineItem)

      return getSpinePositionFromSpineItemPosition({
        itemLayout,
        spineItemPosition,
      })
    },
    getSpineItemPagePositionFromSpinePosition,
    getSpinePositionFromSpineItem,
    getSpineItemPositionFromSpinePosition,
    getSpineItemFromPosition: (
      position: SpinePosition | UnboundSpinePosition,
    ) =>
      getSpineItemFromPosition({
        position,
        spineItemsManager,
        spineLayout,
      }),
    getSpineItemFromIframe,
    getSpineItemPageIndexFromNode,
    getFirstNodeShownAtPosition,
    isRangeShownAtPosition,
    getVisibleSpineItemsFromPosition: (
      params: Omit<
        Parameters<typeof getVisibleSpineItemsFromPosition>[0],
        "spineItemsManager" | "spineLayout"
      >,
    ) =>
      getVisibleSpineItemsFromPosition({
        spineItemsManager,
        spineLayout,
        ...params,
      }),
    getVisibleSpineItemsFromSlice: (
      params: Omit<
        Parameters<typeof getVisibleSpineItemsFromSlice>[0],
        "spineItemsManager" | "spineLayout"
      >,
    ) =>
      getVisibleSpineItemsFromSlice({
        spineItemsManager,
        spineLayout,
        ...params,
      }),
    getVisiblePageEdgesFromPosition,
    getVisiblePagesFromViewportPosition,
    isPositionWithinSpineItem,
  }
}
