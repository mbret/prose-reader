import type { NavigationResolver } from "../../../navigation/resolvers/NavigationResolver.ts"
import type { SettingsInterface } from "../../../settings/SettingsInterface.ts"
import type {
  ComputedCoreSettings,
  CoreInputSettings,
} from "../../../settings/types.ts"
import type { LayoutInputs } from "../../../spine/LayoutInputs.ts"
import type { SpineLocator } from "../../../spine/locator/SpineLocator.ts"
import type { SpineItemsManager } from "../../../spine/SpineItemsManager.ts"
import {
  type SpinePosition,
  UnboundSpinePosition,
} from "../../../spine/types.ts"
import type { SpineItem } from "../../../spineItem/SpineItem.ts"
import { SpineItemPosition } from "../../../spineItem/types.ts"

export type PageTurnSide = "leftOrTop" | "rightOrBottom"

/**
 * The position one page from `position` on `side`: the page next to it in
 * its item, or past the item's edge when it has no page there.
 *
 * @important
 * In vertical writing, the page on the right is the one above and the page on
 * the left the one below. With a vertical page turn, an item in horizontal
 * writing one page wide has no page on either side, so a turn goes past its
 * edge: down for a turn to the right, up for a turn to the left.
 */
const getNavigationForSinglePageTurn = ({
  side,
  position,
  navigationResolver,
  computedPageTurnDirection,
  spineItemsManager,
  spineLocator,
  layoutInputs,
}: {
  side: PageTurnSide
  position: SpinePosition | UnboundSpinePosition
  navigationResolver: NavigationResolver
  computedPageTurnDirection: ComputedCoreSettings["computedPageTurnDirection"]
  spineItemsManager: SpineItemsManager
  spineLocator: SpineLocator
  /** The inputs the items were laid out for. */
  layoutInputs: LayoutInputs
}): SpinePosition | UnboundSpinePosition => {
  const sideSign = side === "rightOrBottom" ? 1 : -1
  const spineItem =
    spineLocator.getSpineItemFromPosition(position) || spineItemsManager.get(0)

  if (!spineItem) return position

  const spineItemPosition = spineLocator.getSpineItemPositionFromSpinePosition(
    position,
    spineItem,
  )
  const spineItemPositionOnSide = spineItem.pageGeometry.snapPositionToPageGrid(
    spineItem.isUsingVerticalWriting()
      ? new SpineItemPosition({
          x: spineItemPosition.x,
          y: spineItemPosition.y - sideSign * layoutInputs.pageSize.height,
        })
      : new SpineItemPosition({
          x: spineItemPosition.x + sideSign * layoutInputs.pageSize.width,
          y: spineItemPosition.y,
        }),
  )

  const hasPageOnSide = navigationResolver.arePositionsDifferent(
    spineItemPositionOnSide,
    spineItemPosition,
  )

  if (!hasPageOnSide) {
    return computedPageTurnDirection === `horizontal`
      ? new UnboundSpinePosition({
          x: position.x + sideSign * layoutInputs.pageSize.width,
          y: 0,
        })
      : new UnboundSpinePosition({
          y: position.y + sideSign * layoutInputs.pageSize.height,
          x: 0,
        })
  }

  return spineLocator.getSpinePositionFromSpineItemPosition({
    spineItemPosition: spineItemPositionOnSide,
    spineItem,
  })
}

/**
 * Very naive approach for spread. It could be optimized but by using this approach
 * we do not add complexity to the code and use the current logic to handle it correctly.
 *
 * @important
 * Special case for vertical content, read content
 */
export const getNavigationForPageTurn = ({
  side,
  position,
  spineItem,
  isRTL,
  navigationResolver,
  spineItemsManager,
  spineLocator,
  layoutInputs,
  settings,
}: {
  side: PageTurnSide
  position: SpinePosition | UnboundSpinePosition
  spineItem: SpineItem
  /** Whether the book reads from right to left. */
  isRTL: boolean
  spineItemsManager: SpineItemsManager
  navigationResolver: NavigationResolver
  spineLocator: SpineLocator
  /** The inputs the items were laid out for. */
  layoutInputs: LayoutInputs
  settings: SettingsInterface<
    CoreInputSettings,
    CoreInputSettings & ComputedCoreSettings
  >
}): SpinePosition | UnboundSpinePosition => {
  const sideSign = side === "rightOrBottom" ? 1 : -1
  const { computedPageTurnDirection } = settings.values

  if (
    settings.values.computedPageTurnMode === "scrollable" &&
    computedPageTurnDirection === "vertical"
  ) {
    return new UnboundSpinePosition({
      x: position.x,
      y: position.y + sideSign * layoutInputs.pageSize.height,
    })
  }

  const singlePageTurnParams = {
    side,
    layoutInputs,
    navigationResolver,
    computedPageTurnDirection,
    spineItemsManager,
    spineLocator,
  }
  const navigation = getNavigationForSinglePageTurn({
    ...singlePageTurnParams,
    position,
  })

  // when we move within vertical content, because only y moves, we don't need two navigation
  if (spineItem.isUsingVerticalWriting() && position.x === navigation.x) {
    return navigationResolver.getAdjustedPositionForSpread(navigation)
  }

  if (layoutInputs.isSpread) {
    // in case of spread the entire screen is taken as one real page for vertical content
    // in order to move out from it we add an extra page width.
    // using a single page turn again would keep x as it is and wrongly move y
    // for the next item in case it's also a vertical content
    if (spineItem.isUsingVerticalWriting() && position.x !== navigation.x) {
      const spreadSideSign = isRTL ? -sideSign : sideSign

      return navigationResolver.getAdjustedPositionForSpread(
        new UnboundSpinePosition({
          x: navigation.x + spreadSideSign * layoutInputs.pageSize.width,
          y: navigation.y,
        }),
      )
    }

    /**
     * In case we move vertically and the y is already different, we don't need a second navigation
     * since we already jumped to a new screen
     */
    if (
      computedPageTurnDirection === `vertical` &&
      position.y !== navigation.y
    ) {
      return navigationResolver.getAdjustedPositionForSpread(navigation)
    }

    const doubleNavigation = getNavigationForSinglePageTurn({
      ...singlePageTurnParams,
      position: navigation,
    })

    return navigationResolver.getAdjustedPositionForSpread(doubleNavigation)
  }

  return navigationResolver.getAdjustedPositionForSpread(navigation)
}
