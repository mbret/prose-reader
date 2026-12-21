import {
  asapScheduler,
  BehaviorSubject,
  catchError,
  defer,
  filter,
  first,
  map,
  merge,
  NEVER,
  Observable,
  observeOn,
  of,
  Subject,
  skip,
  startWith,
  switchMap,
  switchScan,
  takeUntil,
  takeWhile,
  tap,
  timer,
} from "rxjs"
import type { BookContext } from "../book/BookContext.ts"
import { reportRecoveredError } from "../report.ts"
import type { ReaderSettingsManager } from "../settings/ReaderSettingsManager.ts"
import type { DocumentLoadStatus } from "../spineItem/renderer/DocumentRenderer.ts"
import type { SpineItem } from "../spineItem/SpineItem.ts"
import type { SpineItemLayoutParams } from "../spineItem/SpineItemLayout.ts"
import { DestroyableClass } from "../utils/DestroyableClass.ts"
import { isShallowEqual } from "../utils/objects.ts"
import type { Viewport } from "../viewport/Viewport.ts"
import {
  createLayoutInputsBeforeFirstLayout,
  type LayoutInputs,
} from "./LayoutInputs.ts"
import type { SpineItemsManager } from "./SpineItemsManager.ts"
import type { SpineItemsObserver } from "./SpineItemsObserver.ts"
import { shouldUseSpreadModeForViewport } from "./spreadMode.ts"
import { SpineBoundingBox, SpineItemSpineLayout } from "./types.ts"

/**
 * Whether a change of an item's load status ends a load: its document
 * loaded, failed to load, or was released. Its content changed, and so can
 * its size and the positions after it.
 *
 * An unload of an item in error ends nothing: its failure released it
 * already, and nothing changes.
 */
const endsALoad = ({
  previousLoadStatus,
  loadStatus,
}: {
  previousLoadStatus: DocumentLoadStatus
  loadStatus: DocumentLoadStatus
}) => {
  const hasLoadFinished =
    previousLoadStatus === "loading" &&
    (loadStatus === "loaded" || loadStatus === "error")
  const hasDocumentBeenReleased =
    previousLoadStatus === "unloading" && loadStatus === "idle"

  return hasLoadFinished || hasDocumentBeenReleased
}

export type SpineLayoutOptions = {
  immediate?: boolean
}

type SpineLayoutRequest = {
  options: SpineLayoutOptions
  /**
   * The item whose load ended, for a layout that its load asks for. It is
   * dirty from the request on, and a pass lays it out wherever it is.
   * `undefined` for a layout of the reader, which `layout()` requests: its
   * pass creates new inputs, and lays every item out with them. Any other
   * item is laid out only if it is still dirty, it moves, or its last layout
   * had other inputs.
   */
  itemWhoseLoadEnded: SpineItem | undefined
}

type SpineItemEndOffset = { horizontalOffset: number; verticalOffset: number }

/**
 * An item as a pass laid it out: its place in the spine, and where the item
 * after it starts.
 */
type LaidOutSpineItem = {
  /**
   * @todo use absolute position for all direction.
   * translation of position should be done elsewhere
   */
  layout: SpineItemSpineLayout
  endOffset: SpineItemEndOffset
}

/** Where the first item starts, with no item ending before it. */
const spineStartOffset: SpineItemEndOffset = {
  horizontalOffset: 0,
  verticalOffset: 0,
}

/**
 * What the last completed pass gave: the items as it laid them out, and the
 * inputs it laid them out for. No inputs before the first pass completes.
 */
type CompletedLayout = {
  laidOutItems: readonly LaidOutSpineItem[]
  layoutInputs: LayoutInputs | undefined
}

/**
 * What a request leaves to the pass that lays it out, or to the pass of the
 * request that cancels it.
 */
type PendingLayout = {
  /**
   * The first item the pass can lay out: the items before it keep their
   * layouts. It is the first one any request since the last completed pass
   * affects, since a request cancels a pass still running for an older one,
   * which may not have laid its items out.
   */
  firstItemIndexAwaitingLayout: number
  /**
   * The layout of the reader requested since the last completed pass, if
   * any, with the inputs of its pass once that pass starts to lay the items
   * out. A pass that the load of an item asks for, and that cancels it, lays
   * the items out for these inputs, so the items that the cancelled pass laid
   * out keep their layouts. Without them, it measures the viewport and
   * creates new inputs.
   */
  pendingLayoutOfReader: { layoutInputs: LayoutInputs | undefined } | undefined
}

/**
 * The layout as each request, each pass that starts and each completed pass
 * leave it. The items keep the layouts the last completed pass gave them until
 * the next one completes, which replaces them all at once, so readers always
 * see one coherent layout.
 */
type SpineLayoutState =
  | ({
      stage: "requested"
      /**
       * The last of the items whose loads ask for the next pass: the pass
       * waits until that item is free to change size. While the user scrolls,
       * the pass can then also resize an earlier item, whose load ended just
       * before they scrolled past it. The reader keeps what they read in
       * place, and no chapter they come to stays blank for the rest of the
       * scroll. `undefined` when the pass does not wait: a layout of the
       * reader is pending, or a pass has started since the last completed one.
       */
      itemIndexThatNextPassWaitsFor: number | undefined
    } & CompletedLayout &
      PendingLayout)
  | ({
      stage: "layingOut"
      /** The inputs that the running pass lays the items out for. */
      layoutInputsOfPass: LayoutInputs
    } & CompletedLayout &
      PendingLayout)
  | ({ stage: "laidOut" } & CompletedLayout)

/**
 * What the pass of an item's load waits for, see `SpineLayoutState`. A pass
 * that follows one that started and did not complete does not wait. That pass
 * may have moved some items, and they stay there until a pass completes.
 */
const getItemIndexThatNextPassWaitsFor = (
  previousState: SpineLayoutState,
  itemWhoseLoadEnded: SpineItem,
) => {
  if (previousState.stage === "laidOut") return itemWhoseLoadEnded.index

  const itemIndexAlreadyWaitedFor =
    previousState.stage === "requested"
      ? previousState.itemIndexThatNextPassWaitsFor
      : undefined

  return itemIndexAlreadyWaitedFor === undefined
    ? undefined
    : Math.max(itemIndexAlreadyWaitedFor, itemWhoseLoadEnded.index)
}

/**
 * A layout requested, with the first item its pass can lay out, then its
 * pass starting to lay the items out, then the same layout done, each with
 * the inputs of the pass. The items before that first one keep their layouts,
 * and so can the ones after it.
 */
export type SpineLayoutLifecycleEvent =
  | { stage: "requested"; firstItemIndexAwaitingLayout: number }
  | { stage: "layingOut"; layoutInputs: LayoutInputs }
  | { stage: "laidOut"; layoutInputs: LayoutInputs }

export class SpineLayout extends DestroyableClass {
  protected externalLayoutTrigger = new Subject<SpineLayoutOptions>()

  /** Before the first request, nothing is pending and no item laid out. */
  protected stateSubject = new BehaviorSubject<SpineLayoutState>({
    stage: "laidOut",
    laidOutItems: [],
    layoutInputs: undefined,
  })

  /**
   * The inputs until the first pass completes, which no item was laid out
   * for: a viewport of 1 by 1 without spread, and the settings when the spine
   * was created.
   */
  private readonly layoutInputsBeforeFirstPass: LayoutInputs

  /**
   * The inputs that the latest layout of the reader created when it measured
   * the viewport, whether its pass completed or not.
   */
  private layoutInputsOfLatestLayoutOfReader: LayoutInputs

  private boundingBoxOfLaidOutItems:
    | {
        laidOutItems: readonly LaidOutSpineItem[]
        boundingBox: SpineBoundingBox | undefined
      }
    | undefined

  /**
   * Each layout request as it is made, from `layout()` or from an item loading
   * or unloading, then its pass starting to lay the items out, then its
   * completion. A request is announced before anything is done for it,
   * measuring the viewport included, and a newer request cancels whatever is
   * still running for an older one, so a completion always belongs to the
   * latest request. A request whose pass fails has no completion: the layout
   * stays requested until a later request completes.
   */
  public readonly lifecycle$: Observable<SpineLayoutLifecycleEvent> =
    this.stateSubject.pipe(
      // the state as it is, before the next request, start or completion
      skip(1),
      map((state): SpineLayoutLifecycleEvent => {
        switch (state.stage) {
          case "requested":
            return {
              stage: "requested",
              firstItemIndexAwaitingLayout: state.firstItemIndexAwaitingLayout,
            }
          case "layingOut":
            return {
              stage: "layingOut",
              layoutInputs: state.layoutInputsOfPass,
            }
          case "laidOut":
            return {
              stage: "laidOut",
              layoutInputs:
                state.layoutInputs ?? this.layoutInputsBeforeFirstPass,
            }
        }
      }),
    )

  /**
   * Emits as a pass starts to lay the items out, once the wait of its request
   * is over and before it moves the first of them. From here until the pass
   * completes, it lays out one after the other the items that are dirty or
   * that move, while `getSpineItemSpineLayoutInfo` still gives the layouts of
   * the last completed pass.
   *
   * A pass that stops and starts again, as when the viewport loses its size,
   * emits again: some items are then already where it moved them.
   *
   * It emits the inputs that the pass lays the items out for.
   */
  public readonly layoutStart$: Observable<LayoutInputs> = this.lifecycle$.pipe(
    filter((event) => event.stage === "layingOut"),
    map(({ layoutInputs }) => layoutInputs),
  )

  /** Emits the inputs of each pass that completes. */
  public readonly layout$: Observable<LayoutInputs> = this.lifecycle$.pipe(
    filter((event) => event.stage === "laidOut"),
    map(({ layoutInputs }) => layoutInputs),
  )

  constructor(
    protected spineItemsManager: SpineItemsManager,
    protected spineItemsObserver: SpineItemsObserver,
    protected bookContext: BookContext,
    protected settings: ReaderSettingsManager,
    protected viewport: Viewport,
  ) {
    super()

    this.layoutInputsBeforeFirstPass = createLayoutInputsBeforeFirstLayout(
      settings.values,
    )
    this.layoutInputsOfLatestLayoutOfReader = this.layoutInputsBeforeFirstPass

    /**
     * A layout is also what restores the navigation and settles pagination,
     * on an item in error as on a loaded one.
     *
     * It is requested once the item's new status has reached all of its
     * subscribers: requesting it marks the item dirty, and done while the status is still being delivered, that dirty state
     * would reach the item's later subscribers before the status itself, and
     * they would end on a state the item had left.
     */
    const spineItemNeedsLayout$ = spineItemsObserver.itemLoadStatusChange$.pipe(
      filter((loadStatusChange) => endsALoad(loadStatusChange)),
      observeOn(asapScheduler),
      map(
        ({ item }): SpineLayoutRequest => ({
          options: { immediate: false },
          itemWhoseLoadEnded: item,
        }),
      ),
    )

    /**
     * A layout requested through `layout()` is a layout of the reader, whose
     * viewport and settings may have changed, so its pass lays every item out
     * again. One started because an item's load ended changes that item only.
     *
     * An item's place only depends on the items before it, whatever the
     * reading direction, so a layout started by an item's load ending keeps
     * the ones before it as the last completed pass laid them out, unless it
     * cancels a pass that had yet to lay them out: no hook, no renderer
     * layout, no dirty flag. Each one after it is laid out again only if it is
     * still dirty or it moves, see `layOutItem`.
     */
    const request$: Observable<SpineLayoutRequest> = merge(
      this.externalLayoutTrigger.pipe(
        map(
          (options): SpineLayoutRequest => ({
            options,
            itemWhoseLoadEnded: undefined,
          }),
        ),
      ),
      spineItemNeedsLayout$,
    )

    request$
      .pipe(
        /**
         * A request starts from the state the previous one left: the one a
         * completed pass gave or, when it cancels a pass still running, the
         * one of the request it replaces, which holds the first item that
         * pass had yet to lay out.
         */
        switchScan(
          (previousState, request) =>
            this.runLayoutPass(previousState, request),
          this.stateSubject.value,
        ),
        takeUntil(this.destroy$),
      )
      // Passes run whether or not anything listens.
      .subscribe(this.stateSubject)

    this.watchForVerticalWritingUpdate()
  }

  /**
   * The states a request takes the layout through: requested at once, laying
   * out once its wait is over, then laid out once its pass completes, unless
   * a newer request cancels it first.
   */
  private runLayoutPass(
    previousState: SpineLayoutState,
    { options, itemWhoseLoadEnded }: SpineLayoutRequest,
  ): Observable<SpineLayoutState> {
    const isLayoutOfReader = itemWhoseLoadEnded === undefined
    const firstAffectedItemIndex = itemWhoseLoadEnded?.index ?? 0

    /**
     * A request whose pass this one cancels still counts: that pass may not
     * have laid out the items it affects.
     */
    const firstItemIndexAffectedSinceLastPass =
      previousState.stage === "laidOut"
        ? firstAffectedItemIndex
        : Math.min(
            previousState.firstItemIndexAwaitingLayout,
            firstAffectedItemIndex,
          )

    /**
     * The items before it keep their layouts, as far as a completed pass gave
     * them: before the first pass completes, there are none to keep.
     */
    const itemsKeptFromLastCompletedPass = previousState.laidOutItems.slice(
      0,
      firstItemIndexAffectedSinceLastPass,
    )
    const firstItemIndexAwaitingLayout = itemsKeptFromLastCompletedPass.length
    const pendingLayoutOfReader: PendingLayout["pendingLayoutOfReader"] =
      isLayoutOfReader
        ? { layoutInputs: undefined }
        : previousState.stage === "laidOut"
          ? undefined
          : previousState.pendingLayoutOfReader
    const completedLayout: CompletedLayout = {
      laidOutItems: previousState.laidOutItems,
      layoutInputs: previousState.layoutInputs,
    }
    const pendingLayout: PendingLayout = {
      firstItemIndexAwaitingLayout,
      pendingLayoutOfReader,
    }

    /**
     * The delay sits inside the switch rather than before it, so a request
     * cancels a pass already running for an older one instead of letting it
     * finish while the delay of the new request runs. Requests still coalesce,
     * since each one restarts the delay.
     *
     * Immediate only skips this artificial delay. Item layout itself can still
     * complete asynchronously depending on the renderer.
     */
    const delayOfRequest$: Observable<unknown> = options.immediate
      ? of(undefined)
      : timer(50)

    /**
     * A pass that only the loads of items ask for can move the items after
     * them, which can be the ones on screen. So it starts once the item it
     * waits for has stayed free to change size for the delay of the request:
     * not while a page turns or a lock is held, nor while the user scrolls,
     * if that would move what they read. A request from a load is never
     * immediate, so the pass starts in a task of its own, not in the task that
     * frees the item.
     */
    const itemStaysFreeToResizeForDelayOfRequest = (
      itemIndex: number,
    ): Observable<unknown> =>
      this.bookContext.bridgeEvent.isFreeToResize$(itemIndex).pipe(
        switchMap((isFreeToResize) =>
          isFreeToResize ? delayOfRequest$ : NEVER,
        ),
        first(),
      )

    /**
     * A pass runs while the viewport has a size. Hidden, the viewport measures
     * 0 by 0 and the items' documents have no layout, so a pass would put
     * every item at the start of the spine and the reader on its first page.
     * If the viewport loses its size during a pass, the pass stops, and starts
     * again from the measurement once the viewport has a size again. It ends
     * once the items are laid out.
     *
     * A pass starts from the state that the one before it left, so one that
     * starts again after it had started waits for no item.
     */
    const layOutWhileSized = (
      stateBeforePass: SpineLayoutState,
    ): Observable<SpineLayoutState> =>
      this.viewport.isSized$.pipe(
        switchScan(
          (stateLeftByLastPass, isSized) =>
            isSized ? passStartingFrom(stateLeftByLastPass) : NEVER,
          stateBeforePass,
        ),
        takeWhile(({ stage }) => stage !== "laidOut", true),
      )

    /**
     * The start is announced before the first item moves, the way the request
     * is before anything is done for it: whatever needs the items as they are
     * before the pass, such as what the scroll shows, reads it then.
     */
    const layOutItemsFor = (
      layoutInputs: LayoutInputs,
    ): Observable<SpineLayoutState> =>
      this.layOutItems(itemsKeptFromLastCompletedPass, layoutInputs).pipe(
        map(
          (laidOutItems): SpineLayoutState => ({
            stage: "laidOut",
            laidOutItems,
            layoutInputs,
          }),
        ),
        startWith<SpineLayoutState>({
          stage: "layingOut",
          layoutInputsOfPass: layoutInputs,
          ...completedLayout,
          ...pendingLayout,
          pendingLayoutOfReader: pendingLayoutOfReader && { layoutInputs },
        }),
      )

    /**
     * The inputs are those of the layout of the reader that the pass lays
     * out: the pending one, or else the one of the last completed pass. If
     * no pass of it has created them yet, the pass creates them, before the
     * wait. A resize or a change of the settings during the wait requests a
     * layout of its own, which cancels this pass.
     */
    const passStartingFrom = (
      stateBeforePass: SpineLayoutState,
    ): Observable<SpineLayoutState> =>
      defer(() => {
        const layoutInputs =
          (pendingLayoutOfReader
            ? pendingLayoutOfReader.layoutInputs
            : completedLayout.layoutInputs) ?? this.createLayoutInputs()
        const itemIndexToWaitFor =
          stateBeforePass.stage === "requested"
            ? stateBeforePass.itemIndexThatNextPassWaitsFor
            : undefined
        const wait$ =
          itemIndexToWaitFor === undefined
            ? delayOfRequest$
            : itemStaysFreeToResizeForDelayOfRequest(itemIndexToWaitFor)

        return wait$.pipe(map(() => layoutInputs))
      }).pipe(
        /**
         * The browser reports a hide at its next rendering update, which can
         * come after the wait. A pass that finds no size here starts again on
         * a new subscription, which observes the viewport afresh and, for a
         * layout of the reader, measures it again.
         */
        switchMap((layoutInputs) =>
          this.viewport.hasSize()
            ? layOutItemsFor(layoutInputs)
            : layOutWhileSized(stateBeforePass),
        ),
      )

    /**
     * The request is announced before anything is done for it: nothing above
     * runs until the pass is subscribed, and `startWith` delivers the
     * announcement to every listener first. Measuring the viewport notifies
     * synchronously, and whatever it notifies may navigate, so everything
     * tracking whether the layout is current must already know it is not.
     *
     * The pass of a layout of the reader waits for no item: the viewport or
     * the settings may have changed, and the items may no longer fit them.
     */
    const requestedState: SpineLayoutState = {
      stage: "requested",
      ...completedLayout,
      ...pendingLayout,
      itemIndexThatNextPassWaitsFor:
        itemWhoseLoadEnded &&
        getItemIndexThatNextPassWaitsFor(previousState, itemWhoseLoadEnded),
    }

    /**
     * The item whose load ended is dirty from just after the request is
     * announced, whether the viewport has a size or not. A newer request that
     * cancels this one before its pass lays it out finds it dirty, and its
     * pass lays it out. A layout of the reader marks no item dirty: its pass
     * creates new inputs, and lays out again every item whose last layout had
     * other inputs.
     */
    const markItemWhoseLoadEndedDirtyThenLayOut$ = defer(() => {
      itemWhoseLoadEnded?.markDirty()

      return layOutWhileSized(requestedState)
    })

    return markItemWhoseLoadEndedDirtyThenLayOut$.pipe(
      startWith(requestedState),
      /**
       * A pass that fails goes back to the requested state, as a newer
       * request leaves a cancelled pass, so the next request also lays out the
       * items this one had to. Left at `layingOut`, the state would say that a
       * pass runs. The error must not reach `switchScan`: it would end the
       * subscription to the requests, and no layout would run again.
       *
       * The pass may have moved some items before it failed, so the next one
       * waits for no item.
       */
      catchError((error) => {
        reportRecoveredError(error)

        return of<SpineLayoutState>({
          ...requestedState,
          itemIndexThatNextPassWaitsFor: undefined,
        })
      }),
    )
  }

  /**
   * Measures the viewport for a layout of the reader, and creates the inputs
   * that its pass lays the items out for. A spread splits the viewport into
   * two pages.
   */
  private createLayoutInputs(): LayoutInputs {
    const viewportSize = this.viewport.measure()
    const isSpread = this.wouldSpreadAt(viewportSize)

    this.layoutInputsOfLatestLayoutOfReader = {
      viewportSize,
      isSpread,
      pageSize: {
        width: isSpread ? viewportSize.width / 2 : viewportSize.width,
        height: viewportSize.height,
      },
      settings: this.settings.values,
    }

    return this.layoutInputsOfLatestLayoutOfReader
  }

  /**
   * Whether the viewport has a size, and not the one that the latest layout
   * of the reader measured, so that laying out again would change anything.
   * That layout can still be running. A resize to no size changes nothing: no
   * layout runs until the viewport has a size again. It measures the
   * viewport, which costs a style and layout pass when the DOM is dirty.
   */
  public hasNewViewportSizeSinceLayout() {
    const size = this.viewport.measure()

    return (
      this.viewport.hasSize() &&
      !isShallowEqual(
        size,
        this.layoutInputsOfLatestLayoutOfReader.viewportSize,
      )
    )
  }

  /**
   * Whether a viewport of this size would show two pages side by side, for
   * this book and the current `spreadMode` and page turn mode. It is the rule
   * each layout of the reader applies to the size it measures.
   */
  public wouldSpreadAt(size: { width: number; height: number }) {
    const { spreadMode, computedPageTurnMode } = this.settings.values

    return shouldUseSpreadModeForViewport({
      spreadMode,
      pageTurnMode: computedPageTurnMode,
      manifest: this.bookContext.manifest,
      viewport: size,
    })
  }

  private watchForVerticalWritingUpdate() {
    this.spineItemsObserver.itemLoadStatusChange$
      .pipe(
        filter(({ loadStatus }) => loadStatus === "loaded"),
        tap(({ item }) => {
          this.bookContext.update({
            hasVerticalWriting: item.isUsingVerticalWriting(),
          })
        }),
        takeUntil(this.destroy$),
      )
      .subscribe()
  }

  /**
   * Places the items after the first ones, one after the other, each from
   * where the one before it ends, and gives every item of the spine once the
   * last is placed. Each one is laid out again only if it is dirty or it
   * moves, see `layOutItem`. The first ones are as the last completed pass
   * laid them out, which nothing requested since can have changed.
   */
  private layOutItems(
    itemsKeptFromLastCompletedPass: readonly LaidOutSpineItem[],
    layoutInputs: LayoutInputs,
  ): Observable<readonly LaidOutSpineItem[]> {
    return new Observable<readonly LaidOutSpineItem[]>((subscriber) => {
      const items = this.spineItemsManager.items
      /**
       * A list of the pass's own, so pushing to it is safe: nothing else sees
       * it before the pass completes, and a cancelled pass drops it. Copying
       * it for each item instead would cost the square of their number, which
       * a spine of a few thousand items feels.
       */
      const laidOutItems = [...itemsKeptFromLastCompletedPass]
      let nextItemIndex = itemsKeptFromLastCompletedPass.length
      /**
       * Ends the layout of the item in progress with the pass, however the pass
       * ends. A hook of that layout can cancel the pass before the subscription
       * to the layout returns, too early for `subscriber.add` to end it, and the
       * layout would then mark its item clean after a newer request marked it
       * dirty.
       */
      const passEnd = new Subject<void>()

      subscriber.add(() => {
        passEnd.next()
        passEnd.complete()
      })

      /**
       * A loop rather than `concatMap`. Once an item is laid out later,
       * `concatMap` starts each following item from inside the call that
       * completes the one before it. For items a renderer lays out at once,
       * as the HTML renderer does, those calls nest, and a long spine
       * overflows the call stack. An item laid out later resumes the loop
       * from its own callback.
       */
      const layOutNextItems = () => {
        // An item's layout can cancel the pass, as a hook that requests a
        // layout does.
        while (!subscriber.closed) {
          const item = items[nextItemIndex]

          if (!item) {
            subscriber.next(laidOutItems)
            subscriber.complete()

            return
          }

          nextItemIndex += 1

          let isLaidOutAtOnce = false
          let isLoopWaiting = false

          this.layOutItem(
            item,
            laidOutItems.at(-1)?.endOffset ?? spineStartOffset,
            layoutInputs,
          )
            .pipe(takeUntil(passEnd))
            .subscribe({
              next: (laidOutItem) => {
                laidOutItems.push(laidOutItem)
              },
              error: (error) => {
                subscriber.error(error)
              },
              complete: () => {
                if (isLoopWaiting) {
                  layOutNextItems()
                } else {
                  isLaidOutAtOnce = true
                }
              },
            })

          if (!isLaidOutAtOnce) {
            isLoopWaiting = true

            return
          }
        }
      }

      layOutNextItems()
    })
  }

  /**
   * Places one item from where the one before it ends. It lays the item out
   * again unless the item's last layout already put it there.
   */
  private layOutItem(
    item: SpineItem,
    { horizontalOffset, verticalOffset }: SpineItemEndOffset,
    layoutInputs: LayoutInputs,
  ): Observable<LaidOutSpineItem> {
    const { viewportSize } = layoutInputs
    const isScreenStartItem = horizontalOffset % viewportSize.width === 0
    const isLastItem = item.index === this.spineItemsManager.items.length - 1
    const isVertical =
      layoutInputs.settings.computedPageTurnDirection === `vertical`
    const isRTL = this.bookContext.isRTL

    const spreadPosition = this.getSpreadPosition(
      isScreenStartItem,
      isRTL,
      layoutInputs.isSpread,
    )
    const { edgeX, edgeY } = this.getStartEdges(
      isVertical,
      isScreenStartItem,
      horizontalOffset,
      verticalOffset,
      viewportSize.height,
    )

    const params: SpineItemLayoutParams = {
      spreadPosition,
      horizontalOffset,
      isLastItem,
      edgeX,
      edgeY,
    }
    const toLaidOutSpineItem = ({
      width,
      height,
    }: {
      width: number
      height: number
    }): LaidOutSpineItem => ({
      layout: this.createSpineItemLayout(
        isVertical,
        isRTL,
        edgeX,
        edgeY,
        width,
        height,
        viewportSize.width,
      ),
      endOffset: {
        horizontalOffset: edgeX + width,
        verticalOffset: isVertical ? edgeY + height : 0,
      },
    })

    /**
     * An item that is not dirty, whose last layout had these parameters and
     * these inputs, keeps that layout: a load marks its item dirty, and a
     * layout of the reader, which a change of the settings requests, creates
     * new inputs. A pre-paginated item keeps its size when its document
     * loads, so the items after it keep their layouts too. Every item of a
     * completed pass is thus laid out with the inputs of that pass.
     *
     * Its last layout is compared rather than the last completed pass's: a
     * pass that is cancelled, or stopped because the viewport lost its size,
     * may have moved it since.
     */
    if (item.isLaidOutWith(params, layoutInputs)) {
      return of(toLaidOutSpineItem(item.layoutInfo))
    }

    // we trigger an item layout which will update the visual and return
    // us with the item new eventual layout information.
    return item.layout(params, layoutInputs).pipe(map(toLaidOutSpineItem))
  }

  /** Requests a layout of the reader: the viewport is measured, then the spine laid out. */
  layout(options: SpineLayoutOptions = {}) {
    this.externalLayoutTrigger.next(options)
  }

  public getSpineItemSpineLayoutInfo(
    spineItemOrIndex: SpineItem | number | string | undefined,
  ) {
    const itemIndex =
      this.spineItemsManager.getSpineItemIndex(spineItemOrIndex) ?? 0

    return (
      this.stateSubject.value.laidOutItems[itemIndex]?.layout ||
      new SpineItemSpineLayout({
        left: 0,
        right: 0,
        top: 0,
        bottom: 0,
        width: 0,
        height: 0,
        x: 0,
        y: 0,
      })
    )
  }

  /**
   * The inputs the last completed pass laid the items out for, which
   * `getSpineItemSpineLayoutInfo` and `boundingBox` describe.
   */
  get layoutInputs() {
    return (
      this.stateSubject.value.layoutInputs ?? this.layoutInputsBeforeFirstPass
    )
  }

  /**
   * The smallest box that holds every item as the last completed pass laid
   * them out, in the coordinates of `getSpineItemSpineLayoutInfo`.
   * `undefined` until a pass has laid out an item.
   */
  get boundingBox() {
    const { laidOutItems } = this.stateSubject.value

    /**
     * A completed pass publishes a new list, and nothing changes a list once
     * published, so the box of a list is computed once.
     */
    if (this.boundingBoxOfLaidOutItems?.laidOutItems !== laidOutItems) {
      this.boundingBoxOfLaidOutItems = {
        laidOutItems,
        boundingBox: SpineBoundingBox.fromSpineItemLayouts(
          laidOutItems.map(({ layout }) => layout),
        ),
      }
    }

    return this.boundingBoxOfLaidOutItems.boundingBox
  }

  get numberOfPages() {
    return this.spineItemsManager.items.reduce((acc, item) => {
      return acc + item.pageGeometry.numberOfPages
    }, 0)
  }

  public destroy() {
    super.destroy()

    this.externalLayoutTrigger.complete()
  }

  private getSpreadPosition(
    isScreenStartItem: boolean,
    isRTL: boolean,
    isSpread: boolean,
  ): "left" | "right" | "none" {
    if (!isSpread) return "none"

    if (isScreenStartItem) {
      return isRTL ? "right" : "left"
    }

    return isRTL ? "left" : "right"
  }

  private getStartEdges(
    isVertical: boolean,
    isScreenStartItem: boolean,
    horizontalOffset: number,
    verticalOffset: number,
    viewportHeight: number,
  ) {
    if (isVertical) {
      return {
        edgeX: isScreenStartItem ? 0 : horizontalOffset,
        edgeY: isScreenStartItem
          ? verticalOffset
          : verticalOffset - viewportHeight,
      }
    }

    return {
      edgeX: horizontalOffset,
      edgeY: 0,
    }
  }

  private createSpineItemLayout(
    isVertical: boolean,
    isRTL: boolean,
    edgeX: number,
    edgeY: number,
    width: number,
    height: number,
    viewportWidth: number,
  ) {
    if (isVertical) {
      const newEdgeX = width + edgeX
      const newEdgeY = height + edgeY

      return new SpineItemSpineLayout({
        left: edgeX,
        right: newEdgeX,
        top: edgeY,
        bottom: newEdgeY,
        height,
        width,
        x: edgeX,
        y: edgeY,
      })
    }

    const left = isRTL ? viewportWidth - edgeX - width : edgeX

    return new SpineItemSpineLayout({
      right: isRTL ? viewportWidth - edgeX : edgeX + width,
      left,
      x: left,
      top: edgeY,
      bottom: height,
      height,
      width,
      y: edgeY,
    })
  }
}
