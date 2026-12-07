import { first, map, type Observable, of } from "rxjs"
import type { SpineLocator } from "../../spine/locator/SpineLocator.ts"
import type { Spine } from "../../spine/Spine.ts"
import type { SpineItemsManager } from "../../spine/SpineItemsManager.ts"
import { SpinePosition } from "../../spine/types.ts"
import { SpineItemPosition } from "../../spineItem/types.ts"
import { getSnappedPosition } from "../consolidation/withSnappedPosition.ts"
import type { NavigationResolver } from "../resolvers/NavigationResolver.ts"
import type { InternalNavigationEntry } from "../types.ts"

export const restoreNavigationForControlledPageTurnMode = ({
  spineLocator,
  navigation,
  navigationResolver,
  spineItemsManager,
  spine,
}: {
  navigation: InternalNavigationEntry
  spineLocator: SpineLocator
  navigationResolver: NavigationResolver
  spineItemsManager: SpineItemsManager
  spine: Spine
}): Observable<SpinePosition> => {
  const spineItem = spineItemsManager.get(navigation.spineItem)

  if (!spineItem) {
    return of(new SpinePosition({ x: 0, y: 0 }))
  }

  return spineItem.isReady$.pipe(
    first(),
    map((isReady) => {
      const spineItemAbsolutePosition =
        spine.getSpineItemSpineLayoutInfo(spineItem)

      const isPositionWithinSpineItem = spineLocator.isPositionWithinSpineItem(
        navigation.position,
        spineItem,
      )

      const spineItemWidthDifference =
        spineItemAbsolutePosition.width - (navigation.spineItemWidth ?? 0)
      const spineItemHeighDifference =
        spineItemAbsolutePosition.height - (navigation.spineItemHeight ?? 0)

      const hasSpineItemGrewOrShrink =
        spineItemWidthDifference !== 0 || spineItemHeighDifference !== 0

      /**
       * The item's size changed, or its document became ready, which can move
       * its elements without changing its size, since the navigation.
       */
      const hasSpineItemResizedOrBecameReady =
        hasSpineItemGrewOrShrink || (isReady && !navigation.spineItemIsReady)

      const { anchor } = navigation

      /**
       * Restoration from the anchor: the place the navigation's target named,
       * or the start of the page it went to.
       *
       * While the item's document is ready, the anchor is resolved after every
       * layout. A layout can move a reflowable item's text to another page and
       * keep the item's size, as a smaller font that keeps the page count does.
       *
       * An anchor that is an element of the page is resolved only once the
       * item resized or became ready: it can start on an earlier page, and
       * resolving it after every layout would take the reader back there.
       *
       * An anchor without a place names only its item: a stand-in, or a page
       * that shows no node. Restoring to it would go to the item's start, and
       * take a turn back into a chapter that just loaded to its first page
       * rather than its last.
       */
      const anchorPlaceToRestoreTo =
        anchor &&
        ((isReady && !anchor.isPageElement) || hasSpineItemResizedOrBecameReady)
          ? anchor.place
          : undefined

      if (anchorPlaceToRestoreTo) {
        const cfiResultPosition = navigationResolver.getNavigationForCfi(
          anchorPlaceToRestoreTo,
        )

        if (cfiResultPosition) {
          return cfiResultPosition
        }
      }

      if (
        isPositionWithinSpineItem &&
        hasSpineItemGrewOrShrink &&
        navigation.directionFromLastNavigation === "backward"
      ) {
        const positionInSpineItemWithDifference = new SpineItemPosition({
          x:
            (navigation.positionInSpineItem?.x ?? 0) + spineItemWidthDifference,
          y:
            (navigation.positionInSpineItem?.y ?? 0) + spineItemHeighDifference,
        })

        return navigationResolver.getNavigationFromSpineItemPosition({
          spineItem,
          spineItemPosition: positionInSpineItemWithDifference,
        })
      }

      return getSnappedPosition({
        navigation,
        spineItem,
        spineLocator,
        navigationResolver,
      })
    }),
  )
}
