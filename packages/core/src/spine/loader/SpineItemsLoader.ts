import { arrayEqual, isShallowEqual } from "@prose-reader/shared"
import {
  BehaviorSubject,
  combineLatest,
  debounceTime,
  distinctUntilChanged,
  filter,
  first,
  map,
  merge,
  type Observable,
  shareReplay,
  switchMap,
  takeUntil,
  withLatestFrom,
} from "rxjs"
import type { BookContext } from "../../book/BookContext.ts"
import type { Context } from "../../context/Context.ts"
import type {
  Navigation,
  NavigationAgainstCurrentLayout,
} from "../../navigation/types.ts"
import type { ReaderSettingsManager } from "../../settings/ReaderSettingsManager.ts"
import type { SpineItemReference } from "../../spineItem/SpineItem.ts"
import { DestroyableClass } from "../../utils/DestroyableClass.ts"
import { isDefined } from "../../utils/isDefined.ts"
import { runWhileSized } from "../../viewport/runWhileSized.ts"
import type { Viewport } from "../../viewport/Viewport.ts"
import { Spine } from "../Spine.ts"
import type { SpineItemsManager } from "../SpineItemsManager.ts"

type SpineItemHold = { readonly spineItemIndex: number }

export class SpineItemsLoader extends DestroyableClass {
  private spineItemHoldsSubject = new BehaviorSubject<
    ReadonlySet<SpineItemHold>
  >(new Set())

  constructor(
    protected context: Context,
    protected bookContext: BookContext,
    protected spineItemsManager: SpineItemsManager,
    protected spine: Spine,
    protected settings: ReaderSettingsManager,
    protected viewport: Viewport,
    /** See `InternalNavigator.navigationAgainstCurrentLayout$`. */
    navigationAgainstCurrentLayout$: Observable<NavigationAgainstCurrentLayout>,
  ) {
    super()

    const heldSpineItemIndexes$ = this.spineItemHoldsSubject.pipe(
      map((holds) => {
        const heldSpineItemIndexes = new Set(
          Array.from(holds, ({ spineItemIndex }) => spineItemIndex),
        )

        return Array.from(heldSpineItemIndexes).sort((a, b) => a - b)
      }),
      distinctUntilChanged(arrayEqual),
      shareReplay({ bufferSize: 1, refCount: true }),
    )

    const { viewportState$, isScrolledByUser$ } = this.bookContext.bridgeEvent

    /**
     * The window is measured from the position of the latest navigation, once
     * the viewport is free and while the navigation holds on the current
     * layout: a navigation's position and the items' places only agree then.
     */
    const navigationToMeasureFrom$ = combineLatest([
      viewportState$,
      navigationAgainstCurrentLayout$,
    ]).pipe(
      map(([viewportState, { navigation, holdsOnCurrentLayout }]) =>
        viewportState === "free" && holdsOnCurrentLayout
          ? navigation
          : undefined,
      ),
      filter(isDefined),
    )

    /**
     * The items in view around which the window is measured, as the screen
     * shows them at the navigation's position, zoom included.
     */
    const getSpineItemsInView = ({ position }: Navigation) => {
      const { beginIndex = 0, endIndex = 0 } =
        spine.locator.getVisibleSpineItemsFromSlice({
          slice: viewport.getVisibleSlice(position),
          threshold: { type: "percentage", value: 0 },
        }) || {}

      return { beginIndex, endIndex }
    }

    /**
     * Zoomed out, the screen shows more items than the navigation holds over,
     * which is what pagination shows: a layout of one of those leaves the
     * navigation holding, yet the places of that item and the ones after it
     * are unknown until the layout is done. So the window also waits for the
     * layout of every item in view, and is measured once its pages are
     * published.
     */
    const spineItemsInViewOnCurrentLayout$ = combineLatest([
      navigationToMeasureFrom$,
      spine.watch(["firstItemIndexAwaitingLayout"]),
    ]).pipe(
      map(([navigation, spineState]) => {
        const spineItemsInView = getSpineItemsInView(navigation)

        return Spine.isLayoutCurrentFor(spineState, spineItemsInView.endIndex)
          ? spineItemsInView
          : undefined
      }),
      filter(isDefined),
    )

    /**
     * The user's scrolling makes a navigation at each move, to where the book
     * is. A layout that waits for the end of the scroll has moved no item yet,
     * so the window does not wait for it.
     */
    const spineItemsInViewOfUserScroll$ = navigationAgainstCurrentLayout$.pipe(
      map(({ navigation }) => getSpineItemsInView(navigation)),
      distinctUntilChanged(isShallowEqual),
    )

    const spineItemsInView$ = isScrolledByUser$.pipe(
      switchMap((isScrolledByUser) =>
        isScrolledByUser
          ? spineItemsInViewOfUserScroll$
          : spineItemsInViewOnCurrentLayout$,
      ),
    )

    /**
     * Every report of the latest navigation is a reason to measure again:
     * every layout ends with the navigation restored onto it, which is when
     * the window can be measured again. Of the moves of the user's scrolling,
     * only the ones that show other items are: a wait that each move starts
     * again would last until the scroll is over.
     */
    const reasonToMeasureAgain$ = isScrolledByUser$.pipe(
      switchMap((isScrolledByUser) =>
        isScrolledByUser
          ? spineItemsInViewOfUserScroll$
          : navigationAgainstCurrentLayout$,
      ),
    )

    const shouldReloadSpineItems$ = merge(
      reasonToMeasureAgain$,
      heldSpineItemIndexes$,
      settings.watch(["numberOfAdjacentSpineItemToPreLoad"]),
    )

    /**
     * Loading and unloading content has two important issues that need to be considered
     * - For reflow book it will un-sync the viewport
     * - Loading / unload is CPU intensive.
     *
     * Because of theses two reason we only load/unload when the adjustment is done. This ensure a smooth transition for the second point.
     * For the first point it avoid having content being un-sync while the transition is happening. That way we avoid a new chapter
     * to suddenly being displayed under the transition. The first issue is only a problem for reflow book as paginated will not
     * un-sync the viewport.
     * The flow for the first point is as follow:
     * [navigate] -> [transition] -> [new position] -> [iframe unload/load] -> (eventual adjustment).
     *
     * It would ne nice to be able to load/unload without having to worry about viewport mis-adjustment but due to the current iframe and viewport
     * layout method we have to take it into consideration.
     */
    const loadSpineItems$ = shouldReloadSpineItems$.pipe(
      // this can be changed by whatever we want and SHOULD not break navigation.
      // Ideally loading faster is better but loading too close to user navigating can
      // be dangerous.
      debounceTime(100),
      // Spine items exist from construction but must not render before mount
      // (their containers are detached and users may still register hooks).
      // Dropping pre-mount events is safe: mounting lays the reader out, and
      // the navigation restored onto that layout fires this stream again.
      filter(() => isDefined(this.context.value.rootElement)),
      /**
       * A document loaded while the viewport has no size has no layout
       * either. The items load and unload once the viewport has a size.
       */
      switchMap(() =>
        runWhileSized(this.viewport, spineItemsInView$).pipe(first()),
      ),
      withLatestFrom(heldSpineItemIndexes$),
      map(([{ beginIndex, endIndex }, heldSpineItemIndexes]) => {
        const { numberOfAdjacentSpineItemToPreLoad } = settings.values

        // we increase the range based on settings
        const beginMaximumIndex =
          numberOfAdjacentSpineItemToPreLoad === Infinity
            ? 0
            : beginIndex - numberOfAdjacentSpineItemToPreLoad
        const endMaximumIndex =
          numberOfAdjacentSpineItemToPreLoad === Infinity
            ? spineItemsManager.items.length - 1
            : endIndex + numberOfAdjacentSpineItemToPreLoad

        const visibleIndexes = Array.from(
          { length: endMaximumIndex - beginMaximumIndex + 1 },
          (_, i) => beginMaximumIndex + i,
        )

        const indexesToLoad = [...heldSpineItemIndexes, ...visibleIndexes]

        spineItemsManager.items.forEach((orderedSpineItem, index) => {
          if (indexesToLoad.includes(index)) {
            orderedSpineItem.load()
          } else {
            orderedSpineItem.unload()
          }
        })
      }),
    )

    loadSpineItems$.pipe(takeUntil(this.destroy$)).subscribe()
  }

  keepLoaded(spineItem: SpineItemReference) {
    const spineItemIndex = this.spineItemsManager.getSpineItemIndex(spineItem)

    if (spineItemIndex === undefined) return () => {}

    const hold: SpineItemHold = { spineItemIndex }

    this.spineItemHoldsSubject.next(
      new Set([...this.spineItemHoldsSubject.value, hold]),
    )

    return () => {
      const holds = new Set(this.spineItemHoldsSubject.value)

      if (!holds.delete(hold)) return

      this.spineItemHoldsSubject.next(holds)
    }
  }

  public destroy(): void {
    super.destroy()

    this.spineItemHoldsSubject.complete()
  }
}
