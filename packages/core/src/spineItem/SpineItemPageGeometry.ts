import type { Context } from "../context/Context.ts"
import type { ReaderSettingsManager } from "../settings/ReaderSettingsManager.ts"
import type { Viewport } from "../viewport/Viewport.ts"
import { SpineItemPosition, UnboundSpineItemPagePosition } from "./types.ts"

type Size = { width: number; height: number }

export type SpineItemPageGeometryParams = {
  itemSize: Size
  /** The size of a page of the viewport: half its width in a spread. */
  viewportPageSize: Size
  /**
   * Called only by the methods that need it, at most once: reading the
   * writing mode of a loaded document reads its computed style.
   */
  isUsingVerticalWriting: () => boolean
  isRTL: boolean
  pageTurnDirection: "horizontal" | "vertical"
}

export const clampPositionInSpineItem = (
  position: SpineItemPosition,
  itemSize: Size,
) =>
  new SpineItemPosition({
    x: Math.min(Math.max(0, position.x), itemSize.width),
    y: Math.min(Math.max(0, position.y), itemSize.height),
  })

/**
 * A page for each page length of the item, the last one ending with the item.
 * A part shorter than a pixel after the last whole page is a rounding of the
 * layout, not a page.
 */
const getNumberOfPagesAlongAxis = (itemLength: number, pageLength: number) => {
  if (!itemLength || !pageLength) return 1

  return Math.max(1, Math.ceil((itemLength - 1) / pageLength))
}

/**
 * Where a page starts. Each page starts a page length after the one before,
 * except the last, which ends with the item: in an item that is not a whole
 * number of pages long, it overlaps the page before it.
 */
const getPageStartAlongAxis = (
  pageIndex: number,
  pageLength: number,
  itemLength: number,
) => Math.max(0, Math.min(itemLength - pageLength, pageIndex * pageLength))

/**
 * The page holding an offset: the page that starts last at or before it. Where
 * the last page overlaps the page before it, that is the last page.
 */
const getPageIndexAlongAxis = (
  offset: number,
  pageLength: number,
  itemLength: number,
) => {
  const lastPageIndex = getNumberOfPagesAlongAxis(itemLength, pageLength) - 1

  if (offset >= getPageStartAlongAxis(lastPageIndex, pageLength, itemLength))
    return lastPageIndex

  return Math.max(0, Math.floor(offset / pageLength))
}

/**
 * How a spine item divides into pages of `pageSize`, and where a position in
 * the item falls among them.
 *
 * Pages are placed from the top down for vertical writing and for a vertical
 * page turn, and across the item otherwise, from its right edge in a
 * right-to-left book. The last page ends with the item. Positions are in the
 * item's own coordinates, from its top-left corner.
 */
export class SpineItemPageGeometry {
  private isUsingVerticalWritingValue: boolean | undefined

  constructor(private readonly params: SpineItemPageGeometryParams) {}

  private get isUsingVerticalWriting() {
    this.isUsingVerticalWritingValue ??= this.params.isUsingVerticalWriting()

    return this.isUsingVerticalWritingValue
  }

  /**
   * Whether the pages go down the item rather than across it. A book that
   * scrolls has a vertical page turn, so an item taller than the viewport has
   * a page for each viewport of its height.
   */
  private get arePagesDownTheItem() {
    return (
      this.params.pageTurnDirection === "vertical" ||
      this.isUsingVerticalWriting
    )
  }

  /**
   * At least one. It counts a blank page laid out before or after the item
   * in a spread.
   */
  get numberOfPages() {
    const { itemSize, viewportPageSize } = this.params

    return this.arePagesDownTheItem
      ? getNumberOfPagesAlongAxis(itemSize.height, viewportPageSize.height)
      : getNumberOfPagesAlongAxis(itemSize.width, viewportPageSize.width)
  }

  /**
   * The size of each page of the item. A page of vertical writing is as wide
   * as the item: in a spread, its lines fill both halves.
   */
  get pageSize(): Size {
    const { itemSize, viewportPageSize } = this.params

    return this.isUsingVerticalWriting
      ? { width: itemSize.width, height: viewportPageSize.height }
      : viewportPageSize
  }

  /**
   * The index of the page holding a position: of the pages it is on, the one
   * whose top-left corner is last at or before it, up or to its left. A
   * position outside the item is on its nearest page.
   */
  getPageIndexFromPosition(position: SpineItemPosition) {
    const { itemSize, viewportPageSize, isRTL } = this.params
    const positionInItem = clampPositionInSpineItem(position, itemSize)

    if (this.arePagesDownTheItem) {
      return getPageIndexAlongAxis(
        positionInItem.y,
        viewportPageSize.height,
        itemSize.height,
      )
    }

    if (!isRTL) {
      return getPageIndexAlongAxis(
        positionInItem.x,
        viewportPageSize.width,
        itemSize.width,
      )
    }

    const lastPageIndex = this.numberOfPages - 1

    if (lastPageIndex === 0) return 0

    /**
     * The pages go from the item's right edge: their left edges are a page
     * width apart, leftward from `itemSize.width - pageWidth`, and the last
     * page's left edge is the item's.
     */
    const { width: pageWidth } = viewportPageSize
    const pageIndexOfNearestLeftEdgeAtOrBefore = Math.ceil(
      (itemSize.width - pageWidth - positionInItem.x) / pageWidth,
    )

    return Math.min(
      lastPageIndex,
      Math.max(0, pageIndexOfNearestLeftEdgeAtOrBefore),
    )
  }

  /**
   * Where a page starts in the item: its top-left corner. A page index after
   * the last page gives the last page.
   */
  getPositionFromPageIndex(pageIndex: number) {
    const { itemSize, viewportPageSize, isRTL } = this.params

    if (this.arePagesDownTheItem) {
      return new SpineItemPosition({
        x: 0,
        y: getPageStartAlongAxis(
          pageIndex,
          viewportPageSize.height,
          itemSize.height,
        ),
      })
    }

    const pageStartFromLeft = getPageStartAlongAxis(
      pageIndex,
      viewportPageSize.width,
      itemSize.width,
    )

    /**
     * In a right-to-left book, the reader places an item at the right edge of
     * its page. The page of an item narrower than a page then starts before
     * the item's left edge, at a negative x.
     */
    return new SpineItemPosition({
      x: isRTL
        ? itemSize.width - pageStartFromLeft - viewportPageSize.width
        : pageStartFromLeft,
      y: 0,
    })
  }

  /** A position relative to the top-left corner of a page. */
  getPositionInPage(position: SpineItemPosition, pageIndex: number) {
    const pageStart = this.getPositionFromPageIndex(pageIndex)

    return new UnboundSpineItemPagePosition({
      x: position.x - pageStart.x,
      y: position.y - pageStart.y,
    })
  }

  /**
   * Each axis of a position moved back to the start of the page holding it
   * along that axis, and held within the item: a grid of pages laid from the
   * item's top-left corner, whatever the writing mode. A navigation to the
   * position shows the item from there.
   */
  snapPositionToPageGrid(position: SpineItemPosition) {
    const { itemSize, viewportPageSize } = this.params
    const snapAlongAxis = (
      offset: number,
      pageLength: number,
      itemLength: number,
    ) =>
      getPageStartAlongAxis(
        getPageIndexAlongAxis(offset, pageLength, itemLength),
        pageLength,
        itemLength,
      )

    return new SpineItemPosition({
      x: snapAlongAxis(position.x, viewportPageSize.width, itemSize.width),
      y: snapAlongAxis(position.y, viewportPageSize.height, itemSize.height),
    })
  }
}

export const createSpineItemPageGeometry = ({
  itemSize,
  isUsingVerticalWriting,
  context,
  settings,
  viewport,
}: {
  itemSize: Size
  isUsingVerticalWriting: () => boolean
  context: Context
  settings: ReaderSettingsManager
  viewport: Viewport
}) =>
  new SpineItemPageGeometry({
    itemSize,
    viewportPageSize: viewport.pageSize,
    isUsingVerticalWriting,
    isRTL: context.isRTL(),
    pageTurnDirection: settings.values.computedPageTurnDirection,
  })
