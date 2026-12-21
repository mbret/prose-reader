import { type Observable, of } from "rxjs"
import type { ReaderSettingsManager } from "../../settings/ReaderSettingsManager.ts"
import type { SpineLocator } from "../../spine/locator/SpineLocator.ts"
import type { Spine } from "../../spine/Spine.ts"
import type { SpineItemsManager } from "../../spine/SpineItemsManager.ts"
import { SpinePosition, UnboundSpinePosition } from "../../spine/types.ts"
import { clampPositionInSpineItem } from "../../spineItem/SpineItemPageGeometry.ts"
import { SpineItemPosition } from "../../spineItem/types.ts"
import type { NavigationResolver } from "../resolvers/NavigationResolver.ts"
import type {
  InternalNavigationEntry,
  NavigationVisibleArea,
} from "../types.ts"
import { restoreNavigationForControlledPageTurnMode } from "./restoreNavigationForControlledPageTurnMode.ts"

const restoreNavigationForScrollingPageTurnMode = ({
  navigation,
  spineLocator,
  spineItemsManager,
  settings,
  navigationResolver,
  spine,
  getNavigationVisibleArea,
}: {
  spineItemsManager: SpineItemsManager
  spineLocator: SpineLocator
  settings: ReaderSettingsManager
  navigationResolver: NavigationResolver
  navigation: InternalNavigationEntry
  spine: Spine
  getNavigationVisibleArea: () => NavigationVisibleArea
}): InternalNavigationEntry["position"] => {
  const { spineItem } = navigation
  const foundSpineItem = spineItemsManager.get(spineItem)

  if (!foundSpineItem) return new SpinePosition({ x: 0, y: 0 })

  /**
   * The pages of a chapter are side by side where they turn, and one below
   * the other where they scroll. A position in one of the two layouts is
   * another place of the text in the other, or none, so only the anchor says
   * where the reader is.
   *
   * The rendering layer changes, and restores the navigation, before the
   * layout for the new mode. The navigation still fits the layout then.
   */
  const isPositionOfAnotherPageTurnMode =
    navigation.layoutInputs !== undefined &&
    navigation.layoutInputs.settings.computedPageTurnMode !==
      spine.layoutInputs.settings.computedPageTurnMode

  /**
   * The place that the anchor names, and how far past it the navigation is,
   * say where the reader is on any layout of the document that holds it. While
   * `lock()` is held, as by the user's scrolling, the anchor is the one of the
   * navigation before.
   */
  const place = navigation.anchor?.place
  const isPlaceOfNavigationLaidOut =
    !navigation.awaitsLockRelease &&
    place?.scrollDistancePastPlace !== undefined &&
    spineItemsManager.get(place.parsedCfi.itemIndex)?.value.isReady === true
  const positionOfPlace =
    place && (isPlaceOfNavigationLaidOut || isPositionOfAnotherPageTurnMode)
      ? navigationResolver.getNavigationForCfi(place.parsedCfi)
      : undefined

  if (place && positionOfPlace) {
    const restoredPosition = navigationResolver.clampPositionInSpine(
      new UnboundSpinePosition({
        x: isPositionOfAnotherPageTurnMode
          ? positionOfPlace.x
          : navigation.position.x,
        y: positionOfPlace.y + (place.scrollDistancePastPlace ?? 0),
      }),
      getNavigationVisibleArea(),
    )
    const hasMoved =
      Math.abs(restoredPosition.x - navigation.position.x) >= 1 ||
      Math.abs(restoredPosition.y - navigation.position.y) >= 1

    return hasMoved ? restoredPosition : navigation.position
  }

  if (isPositionOfAnotherPageTurnMode)
    return navigationResolver.getNavigationForSpineIndexOrId(foundSpineItem)

  const spineItemLayout = spine.getSpineItemSpineLayoutInfo(foundSpineItem)
  const { height, top } = spineItemLayout

  const isPositionWithinSpineItem = spineLocator.isPositionWithinSpineItem(
    navigation.position,
    foundSpineItem,
  )

  const positionInSpineItem =
    navigation.positionInSpineItem ??
    new SpineItemPosition({
      y: 0,
      x: 0,
    })

  /**
   * - vertical scroll
   */
  if (settings.values.computedPageTurnDirection === "vertical") {
    /**
     * - item did not shift
     * - item same height
     * - we are still within the item
     */
    if (
      top === navigation.spineItemTop &&
      height === navigation.spineItemHeight &&
      isPositionWithinSpineItem
    ) {
      /**
       * -> nothing
       */
      return navigation.position
    }

    /**
     * vertical scroll
     * - item did not shift
     * - item same height
     * - not within item
     */
    if (
      top === navigation.spineItemTop &&
      height === navigation.spineItemHeight &&
      !isPositionWithinSpineItem
    ) {
      /**
       * -> fallback to beginning of item
       */
      return navigationResolver.getNavigationForSpineIndexOrId(foundSpineItem)
    }

    /**
     * - item shifted
     */
    if (top !== navigation.spineItemTop) {
      /**
       * -> fallback to position we were in spine item
       */
      const positionInSpineItem = clampPositionInSpineItem(
        navigation.positionInSpineItem ??
          new SpineItemPosition({
            x: 0,
            y: 0,
          }),
        spineItemLayout,
      )

      return spineLocator.getSpinePositionFromSpineItemPosition({
        spineItemPosition: positionInSpineItem,
        spineItem: foundSpineItem,
      })
    }

    /**
     * - item did not shift
     * - height changed
     */
    if (
      top === navigation.spineItemTop &&
      height !== navigation.spineItemHeight
    ) {
      const positionYfromBottomPreviousNavigation =
        (navigation.spineItemHeight ?? positionInSpineItem.y) -
        positionInSpineItem.y

      const positionInspineItem = new SpineItemPosition({
        y:
          navigation.directionFromLastNavigation === "backward"
            ? height - positionYfromBottomPreviousNavigation
            : positionInSpineItem.y,
        x: navigation.position.x,
      })

      /**
       * - position within item
       *
       * @problems
       * - position may be wrong since the item changed its content
       *
       * @restoration
       * We try to get as much as info as possible from previous navigation
       * so we can find the best accurate spot the user was
       */
      if (isPositionWithinSpineItem) {
        /**
         * - we navigate to the closest valid position
         */
        const positionInSpineItem = clampPositionInSpineItem(
          positionInspineItem,
          spineItemLayout,
        )

        return spineLocator.getSpinePositionFromSpineItemPosition({
          spineItemPosition: positionInSpineItem,
          spineItem: foundSpineItem,
        })
      }

      /**
       * - position not within item anymore
       */
      if (!isPositionWithinSpineItem) {
        const positionIsBeforeItem = navigation.position.y < top

        /**
         * In case the navigation is too far down, we try to anchor back to
         * the spine item but we also try to keep the same previous offset
         * we had, the point is not to just anchor back to the begining or the
         * exact end of the spine item.
         * example:
         * - we are at 100px from bottom of a 300px height item
         * - layout happens and item becomes 200px height
         * - we are now at the end of item, we need to go back by 100px
         */
        if (!positionIsBeforeItem) {
          const positionInItem = new SpineItemPosition({
            y: height - positionYfromBottomPreviousNavigation,
            x: navigation.position.x,
          })

          return spineLocator.getSpinePositionFromSpineItemPosition({
            spineItemPosition: clampPositionInSpineItem(
              positionInItem,
              spineItemLayout,
            ),
            spineItem: foundSpineItem,
          })
        }

        /**
         * - we anchor back to begining of item
         */
        return navigationResolver.getNavigationForSpineIndexOrId(foundSpineItem)
      }
    }
  }

  return navigation.position
}

export const restorePosition = ({
  navigation,
  spineItemsManager,
  settings,
  spineLocator,
  navigationResolver,
  spine,
  getNavigationVisibleArea,
}: {
  spineLocator: SpineLocator
  settings: ReaderSettingsManager
  navigationResolver: NavigationResolver
  navigation: InternalNavigationEntry
  spineItemsManager: SpineItemsManager
  spine: Spine
  getNavigationVisibleArea: () => NavigationVisibleArea
}): Observable<SpinePosition | UnboundSpinePosition> => {
  if (settings.values.computedPageTurnMode === "scrollable") {
    return of(
      restoreNavigationForScrollingPageTurnMode({
        navigation,
        spineLocator,
        navigationResolver,
        settings,
        spineItemsManager,
        spine,
        getNavigationVisibleArea,
      }),
    )
  }

  return restoreNavigationForControlledPageTurnMode({
    navigation,
    spineLocator,
    navigationResolver,
    spineItemsManager,
    spine,
  })
}
