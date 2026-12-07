import * as nodeLocation from "../../spineItem/nodeLocation.ts"
import type { SpineItem } from "../../spineItem/SpineItem.ts"
import { SpineItemPosition } from "../../spineItem/types.ts"
import { ViewportSlicePosition } from "../../viewport/types.ts"
import type { Viewport } from "../../viewport/Viewport.ts"
import type { SpineItemsManager } from "../SpineItemsManager.ts"
import type { SpineLayout } from "../SpineLayout.ts"
import type { SpinePosition, UnboundSpinePosition } from "../types.ts"
import { getItemVisibilityForPosition } from "./getItemVisibilityForPosition.ts"
import { getSpineItemFromPosition } from "./getSpineItemFromPosition.ts"
import { getSpinePositionFromSpineItemPosition } from "./getSpinePositionFromSpineItemPosition.ts"
import {
  getVisibleSpineItemsFromPosition,
  getVisibleSpineItemsFromSlice,
} from "./getVisibleSpineItemsFromPosition.ts"

export type SpineLocator = ReturnType<typeof createSpineLocator>

/** A page of a spine item, by its index in the item. */
export type SpineItemPage = {
  spineItem: SpineItem
  pageIndex: number
}

/**
 * How much of a page has to be in view for it to count as visible: half of
 * the page, or half of the viewport.
 */
const PAGE_VISIBILITY_THRESHOLD: { type: "percentage"; value: number } = {
  type: "percentage",
  value: 0.5,
}

export const createSpineLocator = ({
  spineItemsManager,
  spineLayout,
  viewport,
}: {
  spineItemsManager: SpineItemsManager
  spineLayout: SpineLayout
  viewport: Viewport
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
    viewport,
  }: {
    position: SpinePosition | UnboundSpinePosition
    threshold:
      | { type: "percentage"; value: number }
      | { type: "pixels"; value: number }
    spineItem: SpineItem
    restrictToScreen?: boolean
    viewport: Viewport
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

    const viewportPosition = ViewportSlicePosition.from(
      position,
      viewport.absoluteViewport,
    )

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
   * The first and last pages the absolute viewport shows at a position: the
   * begin and end edges of what a navigation there shows. They are in the
   * first and last spine items that show enough of themselves to count, and
   * a page counts once half of it, or half of the viewport, shows it.
   *
   * When no page of an edge's item counts, the edge is the page of that item
   * holding the position, or its page nearest the position, as the items
   * fall back to the item the position is in. In a book that scrolls, the
   * pages of an item are as tall as the viewport, at the item's top. Further
   * down, the item fills the viewport and none of its pages counts.
   */
  const getVisiblePageEdgesFromPosition = (
    position: SpinePosition | UnboundSpinePosition,
  ): { begin: SpineItemPage; end: SpineItemPage } | undefined => {
    const { beginIndex, endIndex } =
      getVisibleSpineItemsFromPosition({
        position,
        threshold: PAGE_VISIBILITY_THRESHOLD,
        spineItemsManager,
        spineLayout,
        viewport,
      }) ?? {}
    const beginSpineItem = spineItemsManager.get(beginIndex)
    const endSpineItem = spineItemsManager.get(endIndex)

    if (!beginSpineItem || !endSpineItem) return undefined

    const visiblePagesOfBeginSpineItem = getVisiblePagesFromViewportPosition({
      position,
      spineItem: beginSpineItem,
      threshold: PAGE_VISIBILITY_THRESHOLD,
      viewport,
    })
    const visiblePagesOfEndSpineItem =
      endSpineItem === beginSpineItem
        ? visiblePagesOfBeginSpineItem
        : getVisiblePagesFromViewportPosition({
            position,
            spineItem: endSpineItem,
            threshold: PAGE_VISIBILITY_THRESHOLD,
            viewport,
          })

    const getPageIndexHoldingPosition = (spineItem: SpineItem) =>
      spineItem.pageGeometry.getPageIndexFromPosition(
        getSpineItemPositionFromSpinePosition(position, spineItem),
      )

    return {
      begin: {
        spineItem: beginSpineItem,
        pageIndex:
          visiblePagesOfBeginSpineItem?.beginPageIndex ??
          getPageIndexHoldingPosition(beginSpineItem),
      },
      end: {
        spineItem: endSpineItem,
        pageIndex:
          visiblePagesOfEndSpineItem?.endPageIndex ??
          getPageIndexHoldingPosition(endSpineItem),
      },
    }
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
    getVisibleSpineItemsFromPosition: (
      params: Omit<
        Parameters<typeof getVisibleSpineItemsFromPosition>[0],
        "spineItemsManager" | "spineLayout" | "viewport"
      >,
    ) =>
      getVisibleSpineItemsFromPosition({
        spineItemsManager,
        spineLayout,
        viewport,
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
    getVisiblePagesFromViewportPosition: (
      params: Omit<
        Parameters<typeof getVisiblePagesFromViewportPosition>[0],
        "viewport"
      >,
    ) =>
      getVisiblePagesFromViewportPosition({
        ...params,
        viewport,
      }),
    isPositionWithinSpineItem,
  }
}
