import type { BookContext } from "../../book/BookContext.ts"
import type { CfiManager, ProseParsedCfi } from "../../cfi/index.ts"
import { Report } from "../../report.ts"
import type { ReaderSettingsManager } from "../../settings/ReaderSettingsManager.ts"
import type { SpineLocator } from "../../spine/locator/SpineLocator.ts"
import type { Spine } from "../../spine/Spine.ts"
import type { SpineItemsManager } from "../../spine/SpineItemsManager.ts"
import { SpinePosition, type UnboundSpinePosition } from "../../spine/types.ts"
import {
  getPagePositionInSpineItemFromNode,
  getScrollPositionInSpineItemFromNode,
  isScrolledByLine,
} from "../../spineItem/nodeLocation.ts"
import type { SpineItem } from "../../spineItem/SpineItem.ts"
import { SpineItemPosition } from "../../spineItem/types.ts"
import type { NavigationVisibleArea, NodePosition } from "../types.ts"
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
  cfi: cfiManager,
}: {
  cfi: CfiManager
  bookContext: BookContext
  spineItemsManager: SpineItemsManager
  locator: SpineLocator
  settings: ReaderSettingsManager
  spine: Spine
}) => {
  const arePositionsDifferent = (
    a: { x: number; y: number },
    b: { x: number; y: number },
  ) => a.x !== b.x || a.y !== b.y

  /**
   * Where the reader goes to show a place in a spine item: the page holding
   * it, or its line in a book that scrolls. Without a node, the start of the
   * item.
   */
  const getNavigationForNode = ({
    spineItem,
    node,
    offset,
    spatial,
  }: {
    spineItem: SpineItem
    node: Node | null
  } & Omit<NodePosition, "node">): SpinePosition => {
    const getPositionInSpineItemFromNode = isScrolledByLine(spineItem)
      ? getScrollPositionInSpineItemFromNode
      : getPagePositionInSpineItemFromNode
    const spineItemNavigation = node
      ? getPositionInSpineItemFromNode({ node, offset, spatial }, spineItem)
      : new SpineItemPosition({ x: 0, y: 0 })
    const readingPosition = locator.getSpinePositionFromSpineItemPosition({
      spineItemPosition: spineItemNavigation,
      spineItem,
    })

    return getAdjustedPositionForSpread({
      position: readingPosition,
      layoutInputs: spine.layoutInputs,
    })
  }

  /**
   * Where the reader goes to show the node a cfi that `parseCfi` read names,
   * or its item's start when the node cannot be found. It is `undefined` when
   * the book does not have the spine item the cfi names.
   */
  const getNavigationForCfi = (
    parsedCfi: ProseParsedCfi,
  ): SpinePosition | undefined => {
    const { node, offset, spatial, spineItem } =
      cfiManager.resolveCfi(parsedCfi)

    if (!spineItem) {
      Report.warn(
        NAMESPACE,
        `The cfi names spine item ${parsedCfi.itemIndex}, which the book does not have`,
      )

      return undefined
    }

    return getNavigationForNode({ spineItem, node, offset, spatial })
  }

  const getNavigationForLastPage = (spineItem: SpineItem): SpinePosition =>
    getNavigationForSpineItemPage({
      pageIndex: spineItem.pageGeometry.numberOfPages - 1,
      spineItemId: spineItem,
      spineItemsManager,
      spineLocator: locator,
      layoutInputs: spine.layoutInputs,
    })

  const getNavigationForSpineIndexOrId = (
    indexOrId: number | string | SpineItem,
  ): SpinePosition => {
    const spineItem = spineItemsManager.get(indexOrId)

    if (spineItem) {
      const position = locator.getSpinePositionFromSpineItem(spineItem)

      return getAdjustedPositionForSpread({
        position,
        layoutInputs: spine.layoutInputs,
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
    const { layoutInputs } = spine
    const triggerXPosition =
      pageTurnDirection === `horizontal`
        ? viewportPosition.x +
          layoutInputs.viewportSize.width * triggerPercentage
        : 0
    const triggerYPosition =
      pageTurnDirection === `horizontal`
        ? 0
        : viewportPosition.y +
          layoutInputs.viewportSize.height * triggerPercentage
    const midScreenPositionSafePosition = clampRectInSpine({
      position: new SpinePosition({
        x: triggerXPosition,
        y: triggerYPosition,
      }),
      size: layoutInputs.viewportSize,
      spine,
    })

    return getNavigationForPosition({
      spineLocator: locator,
      viewportPosition: midScreenPositionSafePosition,
      layoutInputs,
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
        "spineItemsManager" | "spineLocator" | "layoutInputs"
      >,
    ) =>
      getNavigationForSpineItemPage({
        ...params,
        spineItemsManager,
        spineLocator: locator,
        layoutInputs: spine.layoutInputs,
      }),
    getNavigationFromSpineItemPosition: (params: {
      spineItemPosition: SpineItemPosition
      spineItem: SpineItem
    }) =>
      getNavigationFromSpineItemPosition({
        ...params,
        spineLocator: locator,
        layoutInputs: spine.layoutInputs,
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
        layoutInputs: spine.layoutInputs,
      }),
    getMostPredominantNavigationForPosition,
    clampPositionInSpine: (
      position: SpinePosition | UnboundSpinePosition,
      size: NavigationVisibleArea,
    ) => clampRectInSpine({ position, size, spine }),
    getBoundaryForPosition: (
      position: SpinePosition | UnboundSpinePosition,
      size: NavigationVisibleArea = spine.layoutInputs.viewportSize,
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
        layoutInputs: spine.layoutInputs,
      }),
  }
}
