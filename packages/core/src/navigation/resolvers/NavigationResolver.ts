import type { BookContext } from "../../book/BookContext.ts"
import type { CfiManager, ProseParsedCfi } from "../../cfi/index.ts"
import { Report } from "../../report.ts"
import type { ReaderSettingsManager } from "../../settings/ReaderSettingsManager.ts"
import type { SpineLocator } from "../../spine/locator/SpineLocator.ts"
import type { Spine } from "../../spine/Spine.ts"
import type { SpineItemsManager } from "../../spine/SpineItemsManager.ts"
import { SpinePosition, type UnboundSpinePosition } from "../../spine/types.ts"
import { getSpineItemPositionFromNode } from "../../spineItem/nodeLocation.ts"
import type { SpineItem } from "../../spineItem/SpineItem.ts"
import { SpineItemPosition } from "../../spineItem/types.ts"
import type { Viewport } from "../../viewport/Viewport.ts"
import type { NavigationVisibleArea } from "../types.ts"
import {
  clampRectInSpine,
  getBoundaryForRectInSpine,
} from "./clampRectInSpine.ts"
import { getAdjustedPositionForSpread } from "./getAdjustedPositionForSpread.ts"
import { getNavigationForPosition } from "./getNavigationForPosition.ts"
import { getNavigationForSpineItemPage } from "./getNavigationForSpineItemPage.ts"
import { getNavigationFromSpineItemPosition } from "./getNavigationFromSpineItemPosition.ts"

export const NAMESPACE = `spineNavigator`

export type NavigationResolver = ReturnType<typeof createNavigationResolver>

export const createNavigationResolver = ({
  bookContext,
  spineItemsManager,
  locator,
  settings,
  spine,
  viewport,
  cfi: cfiManager,
}: {
  cfi: CfiManager
  bookContext: BookContext
  spineItemsManager: SpineItemsManager
  locator: SpineLocator
  settings: ReaderSettingsManager
  spine: Spine
  viewport: Viewport
}) => {
  const arePositionsDifferent = (
    a: { x: number; y: number },
    b: { x: number; y: number },
  ) => a.x !== b.x || a.y !== b.y

  /**
   * The position of the page holding a node of a spine item, and offset in it
   * when it is text. Without a node, the start of the item.
   */
  const getNavigationForNode = ({
    spineItem,
    node,
    offset = 0,
  }: {
    spineItem: SpineItem
    node: Node | null
    offset?: number
  }): SpinePosition => {
    const spineItemNavigation = node
      ? getSpineItemPositionFromNode(node, offset, spineItem)
      : new SpineItemPosition({ x: 0, y: 0 })
    const readingPosition = locator.getSpinePositionFromSpineItemPosition({
      spineItemPosition: spineItemNavigation,
      spineItem,
    })

    return getAdjustedPositionForSpread({
      position: readingPosition,
      pageSizeWidth: viewport.pageSize.width,
      visibleAreaRectWidth: viewport.absoluteViewport.width,
    })
  }

  /**
   * The position of the page holding the node a cfi that `parseCfi` read
   * names, or of its item's start when the node cannot be found. It is
   * `undefined` when the book does not have the spine item the cfi names.
   */
  const getNavigationForCfi = (
    parsedCfi: ProseParsedCfi,
  ): SpinePosition | undefined => {
    const { node, offset, spineItem } = cfiManager.resolveCfi(parsedCfi)

    if (!spineItem) {
      Report.warn(
        NAMESPACE,
        `The cfi names spine item ${parsedCfi.itemIndex}, which the book does not have`,
      )

      return undefined
    }

    return getNavigationForNode({ spineItem, node, offset })
  }

  const getNavigationForLastPage = (spineItem: SpineItem): SpinePosition =>
    getNavigationForSpineItemPage({
      pageIndex: spineItem.pageGeometry.numberOfPages - 1,
      spineItemId: spineItem,
      spineItemsManager,
      spineLocator: locator,
      viewport,
    })

  const getNavigationForSpineIndexOrId = (
    indexOrId: number | string | SpineItem,
  ): SpinePosition => {
    const spineItem = spineItemsManager.get(indexOrId)

    if (spineItem) {
      const position = locator.getSpinePositionFromSpineItem(spineItem)

      return getAdjustedPositionForSpread({
        position,
        pageSizeWidth: viewport.pageSize.width,
        visibleAreaRectWidth: viewport.absoluteViewport.width,
      })
    }

    return new SpinePosition({ x: 0, y: 0 })
  }

  /**
   * Useful when you want to get a navigation from a scroll position. It uses trigger points so it will
   * try to get the most visible / relevant element as navigation reference
   */
  const getMostPredominantNavigationForPosition = (
    viewportPosition: SpinePosition,
  ): SpinePosition => {
    const pageTurnDirection = settings.values.computedPageTurnDirection
    // @todo movingForward does not work same with free-scroll, try to find a reliable way to detect
    // const movingForward = navigator.isNavigationGoingForwardFrom(navigation, currentNavigationPosition)
    // const triggerPercentage = movingForward ? 0.7 : 0.3
    const triggerPercentage = 0.5
    const triggerXPosition =
      pageTurnDirection === `horizontal`
        ? viewportPosition.x +
          viewport.absoluteViewport.width * triggerPercentage
        : 0
    const triggerYPosition =
      pageTurnDirection === `horizontal`
        ? 0
        : viewportPosition.y +
          viewport.absoluteViewport.height * triggerPercentage
    const midScreenPositionSafePosition = clampRectInSpine({
      position: new SpinePosition({
        x: triggerXPosition,
        y: triggerYPosition,
      }),
      size: viewport.absoluteViewport,
      spine,
    })

    return getNavigationForPosition({
      spineLocator: locator,
      viewportPosition: midScreenPositionSafePosition,
      viewport,
    })
  }

  const isNavigationGoingForwardFrom = (
    to: SpinePosition,
    from: SpinePosition,
  ) => {
    const pageTurnDirection = settings.values.computedPageTurnDirection

    if (pageTurnDirection === `vertical`) {
      return to.y > from.y
    }

    return to.x > from.x
  }

  return {
    getNavigationForSpineItemPage: (
      params: Omit<
        Parameters<typeof getNavigationForSpineItemPage>[0],
        "spineItemsManager" | "spineLocator" | "viewport"
      >,
    ) =>
      getNavigationForSpineItemPage({
        ...params,
        spineItemsManager,
        spineLocator: locator,
        viewport,
      }),
    getNavigationFromSpineItemPosition: (params: {
      spineItemPosition: SpineItemPosition
      spineItem: SpineItem
    }) =>
      getNavigationFromSpineItemPosition({
        ...params,
        spineLocator: locator,
        viewport,
      }),
    getNavigationForNode,
    getNavigationForCfi,
    getNavigationForLastPage,
    getNavigationForSpineIndexOrId,
    getNavigationForPosition: (
      viewportPosition: SpinePosition | UnboundSpinePosition,
    ) =>
      getNavigationForPosition({
        viewportPosition,
        spineLocator: locator,
        viewport,
      }),
    getMostPredominantNavigationForPosition,
    clampPositionInSpine: (
      position: SpinePosition | UnboundSpinePosition,
      size: NavigationVisibleArea,
    ) => clampRectInSpine({ position, size, spine }),
    getBoundaryForPosition: (
      position: SpinePosition | UnboundSpinePosition,
      size: NavigationVisibleArea = viewport.absoluteViewport,
    ) =>
      getBoundaryForRectInSpine({
        position,
        size,
        isRTL: bookContext.isRTL,
        spine,
      }),
    isNavigationGoingForwardFrom,
    arePositionsDifferent,
    getAdjustedPositionForSpread: (
      position: SpinePosition | UnboundSpinePosition,
    ) =>
      getAdjustedPositionForSpread({
        position,
        pageSizeWidth: viewport.pageSize.width,
        visibleAreaRectWidth: viewport.absoluteViewport.width,
      }),
  }
}
