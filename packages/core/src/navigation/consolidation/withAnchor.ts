import { map, type Observable } from "rxjs"
import type { BookContext } from "../../book/BookContext.ts"
import type { CfiManager } from "../../cfi/index.ts"
import type { ProseParsedCfi } from "../../cfi/parse.ts"
import {
  getProgressionInSpineItem,
  getSpineItemProgression,
} from "../../pagination/progression.ts"
import type { Spine } from "../../spine/Spine.ts"
import {
  getScrollPositionInSpineItemFromNode,
  isScrolledByLine,
} from "../../spineItem/nodeLocation.ts"
import type { SpineItem } from "../../spineItem/SpineItem.ts"
import type {
  InternalNavigationAnchor,
  InternalNavigationAnchorPlace,
  InternalNavigationEntry,
  InternalNavigationInput,
  NodePosition,
} from "../types.ts"

type Navigation = {
  navigation: InternalNavigationInput | InternalNavigationEntry
  awaitsDocument: boolean
  /**
   * The navigation that a navigation of the user replaces. A restoration
   * replaces none: it restores its own.
   */
  previousNavigation?: InternalNavigationEntry
}

type PlaceShown = {
  spineItem: SpineItem
  /** `undefined` for a page that shows no node. */
  nodePosition: NodePosition | undefined
  shareOfSpineItemBefore: number
  scrollDistancePastPlace: InternalNavigationAnchorPlace["scrollDistancePastPlace"]
}

const getShareOfSpineItemBeforePage = (
  { pageGeometry: { numberOfPages } }: SpineItem,
  pageIndex: number,
) => (numberOfPages > 0 ? pageIndex / numberOfPages : 0)

/** None when the distance is above the item, where the item before it is. */
const getShareOfSpineItemAbove = (
  { layoutInfo: { height } }: SpineItem,
  distanceDownSpineItem: number,
) => (height > 0 ? Math.max(0, distanceDownSpineItem) / height : 0)

/**
 * The navigation's anchor: where it takes the reader in the text, as a cfi,
 * and how far into the book that is, refined as the reader finds out. The
 * reader exposes it as its reading position. Once it is a place, restoration
 * returns to it after a relayout.
 *
 * - A target that names a place in the text, a cfi or what a selector found,
 *   comes with it once its document shows the place: its resolver sets it,
 *   and this step makes it final once the page holding it is laid out. That
 *   page is not the one at the navigation's position, which is a spread's
 *   first page while the anchor can be on the second.
 * - Otherwise it is the first character of the begin edge of what shows at
 *   the navigation's position, the page pagination reports first, final as
 *   soon as that page is laid out. That includes a target whose document
 *   shows it names nothing. Where no text shows first on that page, it is the
 *   element that does, which can start on an earlier page: `isPageElement`
 *   says so.
 * - In a book that scrolls, a page can start anywhere on screen or above it.
 *   The first line on screen takes the place of the first character of the
 *   page, for the items whose lines the reader scrolls to.
 * - Until then it stands in: the start of the item the navigation goes to.
 *   Restoration works from the navigation's position, and the first
 *   restoration that lands on a layout with the page finds it.
 * - While the target awaits its document it stands in too: the page at its
 *   position can belong to another item, and a final anchor would stop the
 *   target from being resolved again.
 * - While `lock()` is held, as by a pan, the navigation is unfinished: its
 *   position is the lock holder's, and the page that shows the most there
 *   need not be the one it lands on once released, which can snap to the
 *   next page before that one shows the most. It keeps the anchor of the
 *   navigation it replaces, where the reader still is as far as it knows,
 *   through its restorations too; the release finds its own.
 * - Once the item the navigation goes to has failed to load, no page of it
 *   can be found: the anchor ends in error, where it stood in or at the
 *   target's place. A failed load lays the spine out, which restores the
 *   navigation, so this step sees it.
 *
 * A final anchor, or one in error, is kept for the rest of the navigation.
 * Restorations land on the page holding a final one; taking that page's own
 * first character instead would restore to the page before at the next
 * relayout, and every resize would walk the reader back.
 */
export const withAnchor =
  ({
    spine,
    cfi,
    bookContext,
  }: {
    spine: Spine
    cfi: CfiManager
    bookContext: BookContext
  }) =>
  <N extends Navigation>(stream: Observable<N>): Observable<N> => {
    /**
     * What the reader shows first at the navigation's position: the page that
     * pagination reports as the begin edge, or the first line on screen when
     * the reader scrolls to the lines of that page's item. A page of fixed
     * layout can be on screen above the first line.
     */
    const getPlaceShown = ({
      position,
    }: N["navigation"]): PlaceShown | undefined => {
      if (!position) return undefined

      /**
       * Pagination reports the same begin edge for the position. The
       * navigation's own item can be a sliver at the top of a scrolled
       * viewport, with no page of it visible enough to count.
       */
      const begin =
        spine.locator.getVisiblePageEdgesFromPosition(position)?.begin

      /**
       * The pages describe the item as the reader last laid it out, and still
       * do while a pending layout can only change items after it, as a later
       * item loading does. A page has a first visible node only once its item
       * is ready.
       */
      if (
        !begin ||
        !spine.isLayoutCurrentFor(begin.spineItem) ||
        !begin.spineItem.value.isReady
      )
        return undefined

      const line = isScrolledByLine(begin.spineItem)
        ? spine.locator.getFirstNodeShownAtPosition(position)
        : undefined

      if (line) {
        if (!spine.isLayoutCurrentFor(line.spineItem)) return undefined

        const { spineItem, node, offset } = line
        const { top } = spine.getSpineItemSpineLayoutInfo(spineItem)
        const topOfScreenInSpineItem = position.y - top

        return {
          spineItem,
          nodePosition: { node, offset },
          shareOfSpineItemBefore: getShareOfSpineItemAbove(
            spineItem,
            topOfScreenInSpineItem,
          ),
          scrollDistancePastPlace:
            topOfScreenInSpineItem -
            getScrollPositionInSpineItemFromNode(node, offset ?? 0, spineItem)
              .y,
        }
      }

      const page = spine.pages.fromSpineItemPageIndex(
        begin.spineItem,
        begin.pageIndex,
      )

      return (
        page && {
          spineItem: begin.spineItem,
          nodePosition: page.firstVisibleNode,
          shareOfSpineItemBefore: getShareOfSpineItemBeforePage(
            begin.spineItem,
            page.pageIndex,
          ),
          scrollDistancePastPlace:
            begin.spineItem.layoutInputs?.settings.computedPageTurnMode ===
            "scrollable"
              ? undefined
              : 0,
        }
      )
    }

    /**
     * How far into the book the place a target names is, once its item is
     * ready on a current layout: where its line is in a book that scrolls, and
     * otherwise where the page holding it starts. Its item is the one the read
     * of the cfi names, which an enhancer can map onto another. Every node has
     * a page, one that isn't rendered that of the content after it.
     */
    const getProgressionOfTargetPlace = (
      parsedTargetPlaceCfi: ProseParsedCfi,
    ): number | undefined => {
      const {
        node,
        offset = 0,
        spineItem,
      } = cfi.resolveCfi(parsedTargetPlaceCfi)

      /**
       * A node is measured in the item's document, which a pending layout
       * lays out again only if it can change the item: one of items after it
       * leaves the document as it is.
       */
      if (
        !spineItem ||
        !spine.isLayoutCurrentFor(spineItem) ||
        !spineItem.value.isReady
      )
        return undefined

      const getShareOfSpineItemBefore = (node: Node) =>
        isScrolledByLine(spineItem)
          ? getShareOfSpineItemAbove(
              spineItem,
              getScrollPositionInSpineItemFromNode(node, offset, spineItem).y,
            )
          : getShareOfSpineItemBeforePage(
              spineItem,
              spine.locator.getSpineItemPageIndexFromNode(
                node,
                offset,
                spineItem,
              ),
            )

      return getProgression(
        spineItem,
        node ? getShareOfSpineItemBefore(node) : 0,
      )
    }

    const getProgression = (
      spineItem: SpineItem,
      shareOfSpineItemBefore: number,
    ) =>
      getProgressionInSpineItem({
        manifest: bookContext.manifest,
        spineItemIndex: spineItem.index,
        shareOfSpineItem: shareOfSpineItemBefore,
      })

    /**
     * The start of the item the navigation goes to, while no place is known.
     * A navigation without a spine item goes nowhere yet, and has no anchor.
     */
    const getStandInAnchor = (
      navigation: N["navigation"],
    ): InternalNavigationAnchor | undefined => {
      const spineItem = spine.spineItemsManager.get(navigation.spineItem)

      if (!spineItem) return undefined

      return {
        cfi: cfi.generateRootCfi(spineItem.item),
        percentageEstimateOfBook: getSpineItemProgression(
          bookContext.manifest,
          spineItem.index,
        ).start,
        state: "standIn",
        place: undefined,
      }
    }

    const getAnchorOfPlaceShown = ({
      spineItem,
      nodePosition,
      shareOfSpineItemBefore,
      scrollDistancePastPlace,
    }: PlaceShown): InternalNavigationAnchor => {
      const placeCfi = cfi.generateCfiForPage(spineItem.item, {
        firstVisibleNode: nodePosition,
      })
      const parsedCfi = cfi.parseCfi(placeCfi)

      return {
        cfi: placeCfi,
        percentageEstimateOfBook: getProgression(
          spineItem,
          shareOfSpineItemBefore,
        ),
        state: "final",
        place:
          parsedCfi && !parsedCfi.isRootCfi
            ? {
                parsedCfi,
                isPageElement:
                  nodePosition?.node.nodeType === Node.ELEMENT_NODE,
                scrollDistancePastPlace,
              }
            : undefined,
      }
    }

    /**
     * An anchor whose page is not found yet, in error once the item the
     * navigation goes to has failed to load: none of its pages ever will be.
     */
    const endInErrorOnLoadFailure = (
      anchor: InternalNavigationAnchor | undefined,
      navigation: N["navigation"],
    ): InternalNavigationAnchor | undefined =>
      anchor &&
      spine.spineItemsManager.get(navigation.spineItem)?.value.loadStatus ===
        "error"
        ? { ...anchor, state: "error" }
        : anchor

    const getAnchor = (
      navigation: N["navigation"],
      awaitsDocument: N["awaitsDocument"],
    ): InternalNavigationAnchor | undefined => {
      const { anchor } = navigation

      if (anchor?.state === "final" || anchor?.state === "error") return anchor

      if (anchor?.state === "targetPlace") {
        const percentageEstimateOfBook = getProgressionOfTargetPlace(
          anchor.place.parsedCfi,
        )

        return percentageEstimateOfBook === undefined
          ? endInErrorOnLoadFailure(anchor, navigation)
          : { ...anchor, percentageEstimateOfBook, state: "final" }
      }

      const placeShown = awaitsDocument ? undefined : getPlaceShown(navigation)

      return placeShown
        ? getAnchorOfPlaceShown(placeShown)
        : endInErrorOnLoadFailure(getStandInAnchor(navigation), navigation)
    }

    return stream.pipe(
      map(
        (params) =>
          // Only the anchor is set, so the caller's shape still holds, as for
          // the other consolidation steps.
          ({
            ...params,
            navigation: {
              ...params.navigation,
              anchor: params.navigation.awaitsLockRelease
                ? (params.previousNavigation ?? params.navigation).anchor
                : getAnchor(params.navigation, params.awaitsDocument),
            },
          }) as N,
      ),
    )
  }
