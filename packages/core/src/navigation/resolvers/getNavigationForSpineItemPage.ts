import type { LayoutInputs } from "../../spine/LayoutInputs.ts"
import type { SpineLocator } from "../../spine/locator/SpineLocator.ts"
import type { SpineItemsManager } from "../../spine/SpineItemsManager.ts"
import { SpinePosition } from "../../spine/types.ts"
import type { SpineItem } from "../../spineItem/SpineItem.ts"
import { getAdjustedPositionForSpread } from "./getAdjustedPositionForSpread.ts"
import { getNavigationForPosition } from "./getNavigationForPosition.ts"

export const getNavigationForSpineItemPage = ({
  pageIndex,
  spineItemsManager,
  spineItemId,
  spineLocator,
  layoutInputs,
}: {
  pageIndex: number
  spineItemId: SpineItem | number | string
  spineItemsManager: SpineItemsManager
  spineLocator: SpineLocator
  /** The inputs the items were laid out for. */
  layoutInputs: LayoutInputs
}): SpinePosition => {
  const spineItem = spineItemsManager.get(spineItemId)

  // lookup for entire book
  // This is reliable for pre-paginated, do not use it for reflowable book
  if (!spineItem) {
    const xPositionForPageIndex = pageIndex * layoutInputs.pageSize.width
    return getNavigationForPosition({
      viewportPosition: new SpinePosition({ x: xPositionForPageIndex, y: 0 }),
      spineLocator,
      layoutInputs,
    })
  }

  const spineItemNavigation =
    spineItem.pageGeometry.getPositionFromPageIndex(pageIndex)

  const readingOffset = spineLocator.getSpinePositionFromSpineItemPosition({
    spineItemPosition: spineItemNavigation,
    spineItem,
  })

  return getAdjustedPositionForSpread({
    position: readingOffset,
    layoutInputs,
  })
}
