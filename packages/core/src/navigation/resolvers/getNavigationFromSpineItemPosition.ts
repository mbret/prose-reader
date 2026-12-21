import type { LayoutInputs } from "../../spine/LayoutInputs.ts"
import type { SpineLocator } from "../../spine/locator/SpineLocator.ts"
import type { SpineItem } from "../../spineItem/SpineItem.ts"
import type { SpineItemPosition } from "../../spineItem/types.ts"
import { getAdjustedPositionForSpread } from "./getAdjustedPositionForSpread.ts"

export const getNavigationFromSpineItemPosition = ({
  spineItem,
  spineItemPosition,
  spineLocator,
  layoutInputs,
}: {
  spineItemPosition: SpineItemPosition
  spineItem: SpineItem
  spineLocator: SpineLocator
  /** The inputs the items were laid out for. */
  layoutInputs: LayoutInputs
}) => {
  const navigationInSpineItem =
    spineItem.pageGeometry.snapPositionToPageGrid(spineItemPosition)

  const spinePosition = spineLocator.getSpinePositionFromSpineItemPosition({
    spineItemPosition: navigationInSpineItem,
    spineItem,
  })

  return getAdjustedPositionForSpread({
    position: spinePosition,
    layoutInputs,
  })
}
