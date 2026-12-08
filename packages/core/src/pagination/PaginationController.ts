import {
  concat,
  EMPTY,
  filter,
  first,
  map,
  merge,
  mergeMap,
  type Observable,
  of,
  scan,
  switchMap,
  take,
  takeUntil,
} from "rxjs"
import type { CfiManager } from "../cfi/index.ts"
import type { Context } from "../context/Context.ts"
import type { NavigationAgainstCurrentLayout } from "../navigation/types.ts"
import type { SpineItemPage } from "../spine/locator/SpineLocator.ts"
import type { Spine } from "../spine/Spine.ts"
import type { SpineItem, SpineItemState } from "../spineItem/SpineItem.ts"
import { DestroyableClass } from "../utils/DestroyableClass.ts"
import { withoutSettlement } from "./edges.ts"
import type { Pagination } from "./Pagination.ts"
import type {
  PaginationEdge,
  PaginationInfo,
  SettledPaginationEdge,
} from "./types.ts"

type VisiblePageEdges = { begin: SpineItemPage; end: SpineItemPage }

type ResolvedEdges = {
  begin: SettledPaginationEdge<PaginationEdge>
  end: SettledPaginationEdge<PaginationEdge>
}

/**
 * Whether an item shows what it is going to: ready, or failed to load, which
 * it stays until it is unloaded.
 */
const isSpineItemSettled = ({ isReady, loadStatus }: SpineItemState) =>
  isReady || loadStatus === "error"

export class PaginationController extends DestroyableClass {
  constructor(
    protected context: Context,
    protected pagination: Pagination,
    protected spine: Spine,
    /** See `InternalNavigator.navigationAgainstCurrentLayout$`. */
    navigationAgainstCurrentLayout$: Observable<NavigationAgainstCurrentLayout>,
    protected isNavigationLocked$: Observable<boolean>,
    protected cfi: CfiManager,
  ) {
    super()

    /**
     * A navigation resolves a new result, which settles only if the
     * navigation holds on the current layout (see
     * `InternalNavigator.navigationAgainstCurrentLayout$`). The navigator restores the
     * current navigation onto every layout that lands, even when the position
     * stays the same: until it has, the viewport still shows the position as
     * it was on the layout replaced, so the restoration is what resolves a
     * result over a new layout. A layout request that can change what the
     * navigation shows voids it, and reports the same navigation again: it
     * only withdraws, and cancels whatever was pending, which was resolved
     * over the layout being replaced. One that cannot leaves the result as it
     * is.
     *
     * Every report drops settlement first, and cancels whatever the previous
     * one left pending, so a superseded result never reaches the reader. A
     * result can only settle before the next report, so the navigation it
     * resolves still holds as reported.
     */
    navigationAgainstCurrentLayout$
      .pipe(
        scan<
          NavigationAgainstCurrentLayout,
          {
            navigationAgainstCurrentLayout: NavigationAgainstCurrentLayout
            isVoiding: boolean
          },
          undefined
        >(
          (previous, navigationAgainstCurrentLayout) => ({
            navigationAgainstCurrentLayout,
            isVoiding:
              navigationAgainstCurrentLayout.navigation ===
              previous?.navigationAgainstCurrentLayout.navigation,
          }),
          undefined,
        ),
        map(({ navigationAgainstCurrentLayout, isVoiding }) =>
          isVoiding ? EMPTY : this.resolve$(navigationAgainstCurrentLayout),
        ),
        switchMap((work$) =>
          concat(of(withoutSettlement(this.pagination.value)), work$),
        ),
        takeUntil(this.destroy$),
      )
      .subscribe((result) => {
        this.pagination.update(result)
      })
  }

  /**
   * Resolves a result for a navigation in two steps: cheap metrics once the
   * navigator is free, then positions once the viewport is free.
   */
  private resolve$({
    navigation,
    holdsOnCurrentLayout,
  }: NavigationAgainstCurrentLayout): Observable<PaginationInfo> {
    /**
     * @important
     *
     * Metrics are resolved immediately so user feedback (navigation buttons)
     * is not delayed. Nothing there is heavier than a layout lookup.
     *
     * We wait for the navigator to be unlocked first, which avoids resolving
     * while the user is panning for example. A locked navigator is an
     * unfinished navigation.
     */
    return this.isNavigationLocked$.pipe(
      filter((isLocked) => !isLocked),
      take(1),
      mergeMap(() => {
        const visiblePageEdges =
          this.spine.locator.getVisiblePageEdgesFromPosition(
            navigation.position,
          )

        /**
         * Only a spine without items has no edges. The result stays as the
         * report left it, without settlement.
         */
        if (!visiblePageEdges) return EMPTY

        const metrics = this.resolveMetrics(visiblePageEdges)

        return concat(
          of(metrics),
          /**
           * Heavy operation: resolving a cfi can cost a lot, so it waits for a
           * free viewport.
           *
           * @todo add more optimization, comparing item before, after with
           * position, etc
           */
          this.context.bridgeEvent.viewportFree$.pipe(
            first(),
            switchMap(() =>
              this.resolvePositions({
                visiblePageEdges,
                metrics,
                holdsOnCurrentLayout,
              }),
            ),
          ),
        )
      }),
    )
  }

  /**
   * Cheap pass: which items and pages are visible. Positions are carried over
   * from the previous result, or fall back to the item start, and are only
   * resolved properly by {@link resolvePositions}.
   */
  private resolveMetrics(visiblePageEdges: VisiblePageEdges): PaginationInfo {
    const previous = this.pagination.value

    return {
      isSettled: false,
      begin: this.resolveEdgeMetrics(visiblePageEdges.begin, previous.begin),
      end: this.resolveEdgeMetrics(visiblePageEdges.end, previous.end),
    }
  }

  /**
   * The previous cfi is kept while it still describes this edge: it exists,
   * and the item has not changed. Otherwise the item start stands in until
   * {@link resolvePositions} resolves the real page. A previous cfi that
   * names only the item is already that item start.
   */
  private resolveEdgeMetrics(
    { spineItem, pageIndex }: SpineItemPage,
    previous: PaginationEdge,
  ): PaginationEdge {
    const canCarryOverCfi =
      previous.cfi !== undefined && previous.spineItemIndex === spineItem.index

    return {
      cfi: canCarryOverCfi
        ? previous.cfi
        : this.cfi.generateRootCfi(spineItem.item),
      spineItemIndex: spineItem.index,
      pageIndexInSpineItem: pageIndex,
      numberOfPagesInSpineItem: spineItem.pageGeometry.numberOfPages,
    }
  }

  /**
   * Resolves the positions of the metrics it is given, rather than of whatever
   * the reader happens to hold by the time the viewport frees up. A newer
   * report cancels this one, so the result is for the latest navigation.
   *
   * It settles only if the navigation it resolves holds on the current
   * layout, and the visible items are settled: ready, or failed to load.
   * An item that is loaded and laid out may legitimately resolve to its root
   * cfi; an unloaded one is not settled merely because a root cfi can be
   * generated for it.
   */
  private resolvePositions({
    visiblePageEdges,
    metrics,
    holdsOnCurrentLayout,
  }: {
    visiblePageEdges: VisiblePageEdges
    metrics: PaginationInfo
    holdsOnCurrentLayout: boolean
  }): Observable<PaginationInfo> {
    const resolved: ResolvedEdges = {
      begin: {
        ...metrics.begin,
        cfi: this.generateCfiOfPage(visiblePageEdges.begin),
      },
      end: {
        ...metrics.end,
        cfi: this.generateCfiOfPage(visiblePageEdges.end),
      },
    }
    const items = [
      ...new Set([
        visiblePageEdges.begin.spineItem,
        visiblePageEdges.end.spineItem,
      ]),
    ]

    const settles =
      holdsOnCurrentLayout &&
      items.every((item) => isSpineItemSettled(item.value))

    if (!settles) return of({ isSettled: false, ...resolved })

    return this.settledUntilAnItemIsNoLongerSettled(resolved, items)
  }

  /**
   * Settled until a visible item is no longer settled, which only an unload
   * does. The navigation being voided is reported on its own, which cancels
   * this result.
   */
  private settledUntilAnItemIsNoLongerSettled(
    resolved: ResolvedEdges,
    items: SpineItem[],
  ): Observable<PaginationInfo> {
    const settled: PaginationInfo = { isSettled: true, ...resolved }

    return concat(
      of(settled),
      merge(
        ...items.map((item) =>
          item.pipe(
            map(isSpineItemSettled),
            filter((isSettled) => !isSettled),
          ),
        ),
      ).pipe(
        // An item destroyed with the reader completes without dropping.
        take(1),
        map(() => withoutSettlement(settled)),
      ),
    )
  }

  /**
   * Where a page starts, or the start of its item while the page has no
   * entry.
   */
  // @todo only update long cfi if the item layout change but specifically its content
  private generateCfiOfPage({ spineItem, pageIndex }: SpineItemPage) {
    const pageEntry = this.spine.pages.fromSpineItemPageIndex(
      spineItem,
      pageIndex,
    )

    return pageEntry
      ? this.cfi.generateCfiForPage(spineItem.item, pageEntry)
      : this.cfi.generateRootCfi(spineItem.item)
  }
}
