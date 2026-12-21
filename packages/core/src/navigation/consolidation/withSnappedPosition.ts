import { map, type Observable } from "rxjs"
import type { ReaderSettingsManager } from "../../settings/ReaderSettingsManager.ts"
import type { SpineLocator } from "../../spine/locator/SpineLocator.ts"
import type { Spine } from "../../spine/Spine.ts"
import { SpinePosition } from "../../spine/types.ts"
import type { SpineItem } from "../../spineItem/SpineItem.ts"
import { SpineItemPageGeometry } from "../../spineItem/SpineItemPageGeometry.ts"
import type { NavigationResolver } from "../resolvers/NavigationResolver.ts"
import type { InternalNavigationEntry } from "../types.ts"

/**
 * The navigable position of the page a navigation is on.
 */
export const getSnappedPosition = ({
  navigation,
  spineItem,
  spineLocator,
  navigationResolver,
}: {
  navigation: InternalNavigationEntry
  spineItem: SpineItem
  spineLocator: SpineLocator
  navigationResolver: NavigationResolver
}): SpinePosition => {
  /**
   * - position in spine item known
   * - dimensions of item known
   * - we can retrieve the desired page index
   * - we get navigation for same page on current item
   */
  if (
    navigation.positionInSpineItem &&
    navigation.spineItemHeight &&
    navigation.spineItemWidth &&
    navigation.layoutInputs
  ) {
    const pageGeometryOfNavigatedLayout = new SpineItemPageGeometry({
      itemSize: {
        width: navigation.spineItemWidth,
        height: navigation.spineItemHeight,
      },
      viewportPageSize: navigation.layoutInputs.pageSize,
      isUsingVerticalWriting: () =>
        !!navigation.spineItemIsUsingVerticalWriting,
      isRTL: spineItem.bookContext.isRTL,
      pageTurnDirection:
        navigation.layoutInputs.settings.computedPageTurnDirection,
    })
    const pageIndex = pageGeometryOfNavigatedLayout.getPageIndexFromPosition(
      navigation.positionInSpineItem,
    )

    return navigationResolver.getNavigationForSpineItemPage({
      pageIndex,
      spineItemId: spineItem,
    })
  }

  /**
   * - position is within spine item
   * - position is somewhat trustable
   * - we will retrieve the closest valid navigation
   */
  if (spineLocator.isPositionWithinSpineItem(navigation.position, spineItem)) {
    return navigationResolver.getNavigationForPosition(navigation.position)
  }

  /**
   * - position is not within spine item
   * - position is not trustable
   * - fallback to default navigation for spine item
   */
  return navigationResolver.getNavigationForSpineIndexOrId(spineItem)
}

/**
 * Scrollable mode has no page to snap to, and a navigation made while
 * `lock()` is held, as by a pan, snaps once it is released: until then the
 * position is the lock holder's.
 */
export const withSnappedPosition =
  ({
    navigationResolver,
    settings,
    spine,
  }: {
    navigationResolver: NavigationResolver
    settings: ReaderSettingsManager
    spine: Spine
  }) =>
  <
    N extends {
      navigation: InternalNavigationEntry
      snapToPage: boolean
      awaitsLockRelease: boolean
    },
  >(
    stream: Observable<N>,
  ) =>
    stream.pipe(
      map((params) => {
        if (
          !params.snapToPage ||
          settings.values.computedPageTurnMode === "scrollable" ||
          params.awaitsLockRelease
        )
          return params

        const spineItem = spine.spineItemsManager.get(
          params.navigation.spineItem,
        )

        return {
          ...params,
          navigation: {
            ...params.navigation,
            position: spineItem
              ? getSnappedPosition({
                  navigation: params.navigation,
                  spineItem,
                  spineLocator: spine.locator,
                  navigationResolver,
                })
              : new SpinePosition({ x: 0, y: 0 }),
          },
        }
      }),
    )
