import { first, map, withLatestFrom } from "rxjs"
import type { ReaderBook } from "../../book/createBookSession.ts"
import { getSpineItemProgression } from "../../pagination/progression.ts"
import type { Reader } from "../../reader.ts"
import type { SpineItem } from "../../spineItem/SpineItem.ts"
import type { LayoutEnhancerOutput } from "../layout/layoutEnhancer.ts"

/**
 * How much of a spine item is above the bottom of the viewport, from 0 to 1:
 * the part that the user has scrolled through.
 */
const getShareOfItemScrolledThrough = (
  book: ReaderBook,
  currentPosition: { x: number; y: number },
  currentItem: SpineItem,
) => {
  const { height } = currentItem.layoutInfo
  const { top } = book.spine.getSpineItemSpineLayoutInfo(currentItem)
  const { viewportSize } = book.spine.layoutInputs

  return Math.max(
    0,
    Math.min(1, (currentPosition.y - top + viewportSize.height) / height),
  )
}

export const getPercentageEstimate = (
  reader: Reader & LayoutEnhancerOutput,
  book: ReaderBook,
  currentSpineIndex: number,
  pageIndex: number,
  currentPosition: { x: number; y: number },
  currentItem: SpineItem,
) => {
  const { manifest } = book

  return currentItem.isReady$.pipe(
    first(),
    withLatestFrom(reader.layoutInfo$),
    map(([itemIsReady, layout]) => {
      const readingOrderLength = manifest.spineItems.length || 0
      const { start: estimateBeforeThisItem, weight: currentItemWeight } =
        getSpineItemProgression(manifest, currentSpineIndex)
      const itemIndexNumber =
        book.spineItemsManager.getSpineItemIndex(currentItem) ?? 0

      const spineItemNumberOfPages =
        layout.pages.filter((page) => page.itemIndex === itemIndexNumber)
          .length ?? 0

      /**
       * A reflowable item takes the size of its content once it is ready. A
       * share of it before that would be a share of a placeholder, and the
       * progress would go back as the item loads.
       */
      const isSizeOfItemKnown =
        itemIsReady ||
        manifest.renditionLayout === `pre-paginated` ||
        currentItem.renditionLayout === `pre-paginated`
      const isScrolled =
        layout.layoutInputs.settings.computedPageTurnMode === `scrollable`
      const shareOfItemRead = isScrolled
        ? getShareOfItemScrolledThrough(book, currentPosition, currentItem)
        : (pageIndex + 1) / spineItemNumberOfPages
      const totalProgress =
        estimateBeforeThisItem +
        (isSizeOfItemKnown ? currentItemWeight * shareOfItemRead : 0)

      // because the rounding of weight use a lot of decimals we will end up with
      // something like 0.999878 for the last page
      if (
        currentSpineIndex === readingOrderLength - 1 &&
        pageIndex === spineItemNumberOfPages - 1 &&
        totalProgress > 0.99
      ) {
        return 1
      }

      return totalProgress
    }),
  )
}
