import type { LayoutInputs } from "../../spine/LayoutInputs.ts"
import type { SpineLocator } from "../../spine/locator/SpineLocator.ts"
import { SpinePosition, type UnboundSpinePosition } from "../../spine/types.ts"
import { getNavigationFromSpineItemPosition } from "./getNavigationFromSpineItemPosition.ts"

export const getNavigationForPosition = ({
  viewportPosition,
  spineLocator,
  layoutInputs,
}: {
  viewportPosition: SpinePosition | UnboundSpinePosition
  spineLocator: SpineLocator
  /** The inputs the items were laid out for. */
  layoutInputs: LayoutInputs
}) => {
  const spineItem = spineLocator.getSpineItemFromPosition(viewportPosition)

  if (!spineItem) return new SpinePosition({ x: 0, y: 0 })

  return getNavigationFromSpineItemPosition({
    spineItem,
    spineItemPosition: spineLocator.getSpineItemPositionFromSpinePosition(
      viewportPosition,
      spineItem,
    ),
    spineLocator,
    layoutInputs,
  })
}
