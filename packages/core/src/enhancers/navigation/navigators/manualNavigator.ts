import type { UserNavigationEntry } from "../../../navigation/types.ts"
import type { Reader } from "../../../reader.ts"
import { SpinePosition } from "../../../spine/types.ts"
import type { SpineItemReference } from "../../../spineItem/SpineItem.ts"
import { navigationReport } from "../report.ts"
import {
  getNavigationForPageTurn,
  type PageTurnSide,
} from "../resolvers/getNavigationForPageTurn.ts"

export class ManualNavigator {
  movingLastDelta = { x: 0, y: 0 }
  movingLastPosition = new SpinePosition({ x: 0, y: 0 })
  unlock: ReturnType<Reader["navigation"]["lock"]> | undefined = undefined

  constructor(protected reader: Reader) {}

  turnRight() {
    return this.turnRightOrBottom()
  }

  turnLeft() {
    return this.turnLeftOrTop()
  }

  turnTop() {
    return this.turnLeftOrTop()
  }

  turnBottom() {
    return this.turnRightOrBottom()
  }

  protected turnTo(side: PageTurnSide) {
    const navigation = this.reader.navigation.getNavigation()
    const spineItem = this.reader.book.spineItemsManager.get(
      navigation.spineItem,
    )

    if (!spineItem) return

    const position = getNavigationForPageTurn({
      side,
      isRTL: this.reader.book.isRTL,
      navigationResolver: this.reader.book.navigator.navigationResolver,
      position: navigation.position,
      spineItem,
      spineItemsManager: this.reader.book.spineItemsManager,
      spineLocator: this.reader.book.spine.locator,
      layoutInputs: this.reader.book.spine.layoutInputs,
      settings: this.reader.settings,
    })

    return this.reader.navigation.navigate({
      target: { type: "position", value: position },
    })
  }

  turnRightOrBottom() {
    return this.turnTo("rightOrBottom")
  }

  turnLeftOrTop() {
    return this.turnTo("leftOrTop")
  }

  goToCfi(cfi: string, options: { animate: boolean } = { animate: true }) {
    return this.reader.navigation.navigate({
      animation: options.animate ? "turn" : false,
      target: { type: "cfi", value: cfi },
    })
  }

  goToSpineItem({
    indexOrId,
    ...rest
  }: { indexOrId: SpineItemReference } & Pick<
    UserNavigationEntry,
    "animation"
  >) {
    const spineItem = this.reader.book.spineItemsManager.get(indexOrId)

    if (spineItem === undefined) {
      navigationReport.warn(
        `goToSpineItem`,
        `Ignore navigation to ${indexOrId} since the item does not exist`,
      )

      return
    }

    this.reader.navigation.navigate({
      target: { type: "spineItem", value: spineItem.index },
      ...rest,
    })
  }

  /** The edges of what shows where the reader is, as pagination reports them. */
  private getVisiblePageEdges() {
    return this.reader.book.spine.locator.getVisiblePageEdgesFromPosition(
      this.reader.navigation.getNavigation().position,
    )
  }

  goToNextSpineItem() {
    const endIndex = this.getVisiblePageEdges()?.end.spineItem.index ?? 0

    this.goToSpineItem({ indexOrId: endIndex + 1 })
  }

  goToPreviousSpineItem() {
    const beginIndex = this.getVisiblePageEdges()?.begin.spineItem.index ?? 0

    this.goToSpineItem({ indexOrId: beginIndex - 1 })
  }

  goToRightSpineItem() {
    if (this.reader.settings.values.computedPageTurnDirection === "vertical") {
      navigationReport.warn(
        `You cannot call this navigation method on vertical direction`,
      )

      return
    }

    if (this.reader.book.isRTL) {
      return this.goToPreviousSpineItem()
    }

    return this.goToNextSpineItem()
  }

  goToRightOrBottomSpineItem() {
    if (this.reader.settings.values.computedPageTurnDirection === "vertical") {
      return this.goToBottomSpineItem()
    }

    return this.goToRightSpineItem()
  }

  goToLeftOrTopSpineItem() {
    if (this.reader.settings.values.computedPageTurnDirection === "vertical") {
      return this.goToTopSpineItem()
    }

    return this.goToLeftSpineItem()
  }

  goToLeftSpineItem() {
    if (this.reader.settings.values.computedPageTurnDirection === "vertical") {
      navigationReport.warn(
        `You cannot call this navigation method on vertical direction`,
      )

      return
    }

    if (this.reader.book.isRTL) {
      return this.goToNextSpineItem()
    }

    return this.goToPreviousSpineItem()
  }

  goToTopSpineItem() {
    if (
      this.reader.settings.values.computedPageTurnDirection === "horizontal"
    ) {
      navigationReport.warn(
        `You cannot call this navigation method on horizontal direction`,
      )

      return
    }

    return this.goToPreviousSpineItem()
  }

  goToBottomSpineItem() {
    if (
      this.reader.settings.values.computedPageTurnDirection === "horizontal"
    ) {
      navigationReport.warn(
        `You cannot call this navigation method on horizontal direction`,
      )

      return
    }

    return this.goToNextSpineItem()
  }

  goToPageOfSpineItem({
    pageIndex,
    spineItemId,
    ...rest
  }: {
    pageIndex: number
    spineItemId: string | number
  } & Pick<UserNavigationEntry, "animation">) {
    const position =
      this.reader.book.navigator.navigationResolver.getNavigationForSpineItemPage(
        {
          pageIndex,
          spineItemId,
        },
      )

    navigationReport.debug(`.goToPageOfSpineItem()`, {
      pageIndex,
      spineItemId,
      ...rest,
      position,
    })

    this.reader.navigation.navigate({
      target: { type: "position", value: position },
      ...rest,
    })
  }

  goToAbsolutePageIndex({
    absolutePageIndex,
    ...rest
  }: { absolutePageIndex: number } & Pick<UserNavigationEntry, "animation">) {
    const foundInfo =
      this.reader.book.spine.pages.fromAbsolutePageIndex(absolutePageIndex)

    navigationReport.debug(`.goToAbsolutePageIndex()`, {
      absolutePageIndex,
      ...rest,
      foundInfo,
    })

    if (foundInfo) {
      const position =
        this.reader.book.navigator.navigationResolver.getNavigationForSpineItemPage(
          {
            pageIndex: foundInfo.pageIndex,
            spineItemId: foundInfo.itemIndex,
          },
        )

      return this.reader.navigation.navigate({
        target: { type: "position", value: position },
        ...rest,
      })
    }
  }
}
