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

const arePositionsLessThanOnePixelApart = (
  a: SpinePosition | UnboundSpinePosition,
  b: SpinePosition | UnboundSpinePosition,
) => Math.abs(a.x - b.x) < 1 && Math.abs(a.y - b.y) < 1

const getRestoredPositionForScrollingPageTurnMode = ({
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

  if (place && positionOfPlace)
    return navigationResolver.clampPositionInSpine(
      new UnboundSpinePosition({
        x: isPositionOfAnotherPageTurnMode
          ? positionOfPlace.x
          : navigation.position.x,
        y: positionOfPlace.y + (place.scrollDistancePastPlace ?? 0),
      }),
      getNavigationVisibleArea(),
    )

  if (isPositionOfAnotherPageTurnMode)
    return navigationResolver.getNavigationForSpineIndexOrId(foundSpineItem)

  if (settings.values.computedPageTurnDirection !== "vertical")
    return navigation.position

  const spineItemLayout = spine.getSpineItemSpineLayoutInfo(foundSpineItem)
  const { height } = spineItemLayout
  const { x, y } =
    navigation.positionInSpineItem ?? new SpineItemPosition({ x: 0, y: 0 })
  const heightGained = height - (navigation.spineItemHeight ?? height)

  /**
   * The spine item has another height, as once its document loads. A reader
   * who came into it from the one after has read nothing above, and keeps the
   * distance from its end. So does one whose place is past its new end. Any
   * other keeps the distance from its start.
   */
  const keepsDistanceFromEnd =
    navigation.directionFromLastNavigation === "backward" || y > height

  return spineLocator.getSpinePositionFromSpineItemPosition({
    spineItemPosition: clampPositionInSpineItem(
      new SpineItemPosition({
        x,
        y: keepsDistanceFromEnd ? y + heightGained : y,
      }),
      spineItemLayout,
    ),
    spineItem: foundSpineItem,
  })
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
    const restoredPosition = getRestoredPositionForScrollingPageTurnMode({
      navigation,
      spineLocator,
      navigationResolver,
      settings,
      spineItemsManager,
      spine,
      getNavigationVisibleArea,
    })

    // A move of less than a pixel is one of rounding.
    return of(
      arePositionsLessThanOnePixelApart(restoredPosition, navigation.position)
        ? navigation.position
        : restoredPosition,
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
