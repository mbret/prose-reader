import { filter, map, merge, scan, skip, takeUntil, tap } from "rxjs"
import type { BookContext } from "../book/BookContext.ts"
import { HTML_PREFIX } from "../constants.ts"
import type { Context } from "../context/Context.ts"
import type { ReaderSettingsManager } from "../settings/ReaderSettingsManager.ts"
import type { SpineItem } from "../spineItem/SpineItem.ts"
import { isDefined } from "../utils/isDefined.ts"
import { ReactiveEntity } from "../utils/ReactiveEntity.ts"
import type { Viewport } from "../viewport/Viewport.ts"
import {
  createSpineLocator,
  type SpineLocator,
} from "./locator/SpineLocator.ts"
import { Pages } from "./Pages.ts"
import type { SpineItemsManager } from "./SpineItemsManager.ts"
import { SpineItemsObserver } from "./SpineItemsObserver.ts"
import { SpineLayout, type SpineLayoutOptions } from "./SpineLayout.ts"

export type SpineState = {
  /**
   * The element holding the spine items, created once the reader is mounted,
   * and only then.
   */
  element: HTMLElement | undefined
  /**
   * The first item the pages may no longer describe as the latest layout
   * requested lays it out: the first one a layout requested since the pages
   * were last published can change. Every item after it can change too, and
   * none before it: an item's place depends only on the items before it.
   * `undefined` while the pages describe every item.
   *
   * A request moves it the moment it is announced, before anything is done
   * for it: back to the first item for `reader.layout()`, which can change
   * them all, and to the item itself when an item loads or unloads. A request
   * also cancels everything still running for older ones, the pass and the
   * page computation both, so the next pages published are the ones it asked
   * for, and they describe every item again, before anything else hears of
   * them.
   *
   * Item flags cannot tell this: a pass clears an item's dirty flag as soon as
   * it lays that item out, long before the pages are recomputed.
   *
   * The navigator derives from it whether the latest navigation holds on the
   * current layout: whether a pending layout can change what it shows.
   */
  firstItemIndexAwaitingLayout: number | undefined
}

export class Spine extends ReactiveEntity<SpineState> {
  protected spineLayout: SpineLayout

  public locator: SpineLocator
  public spineItemsObserver: SpineItemsObserver
  public pages: Pages

  constructor(
    protected context: Context,
    protected bookContext: BookContext,
    public spineItemsManager: SpineItemsManager,
    protected settings: ReaderSettingsManager,
    protected viewport: Viewport,
  ) {
    /**
     * Until the first pages are published there are none to describe a
     * layout, so every item awaits one.
     */
    super({ element: undefined, firstItemIndexAwaitingLayout: 0 })

    this.spineItemsObserver = new SpineItemsObserver(spineItemsManager)

    this.spineLayout = new SpineLayout(
      spineItemsManager,
      this.spineItemsObserver,
      bookContext,
      settings,
      viewport,
    )

    this.locator = createSpineLocator({
      spineItemsManager,
      spineLayout: this.spineLayout,
    })

    this.pages = new Pages(
      this.spineLayout,
      this.spineItemsManager,
      this.locator,
    )

    merge(
      this.spineLayout.lifecycle$,
      this.pages.state$.pipe(
        skip(1),
        map(() => ({ stage: "pagesPublished" as const })),
      ),
    )
      .pipe(
        scan((firstItemIndexAwaitingLayout, event) => {
          if (event.stage === "pagesPublished") return undefined

          /**
           * A pass that starts or completes: its request counted already, and
           * the pages describing what it lays out are not published yet.
           */
          if (event.stage !== "requested") return firstItemIndexAwaitingLayout

          /**
           * A pass that completed before this request keeps its items out of
           * the next pass, but until its pages are published they await
           * layout all the same.
           */
          return firstItemIndexAwaitingLayout === undefined
            ? event.firstItemIndexAwaitingLayout
            : Math.min(
                firstItemIndexAwaitingLayout,
                event.firstItemIndexAwaitingLayout,
              )
        }, this.value.firstItemIndexAwaitingLayout),
        takeUntil(this.destroy$),
      )
      .subscribe((firstItemIndexAwaitingLayout) => {
        this.mergeCompare({ firstItemIndexAwaitingLayout })
      })

    const spineElementUpdate$ = context.watch(`rootElement`).pipe(
      filter(isDefined),
      tap(() => {
        const element: HTMLElement = this.context.document.createElement(`div`)
        element.style.cssText = `
          height: 100%;
          position: relative;
        `
        element.className = `${HTML_PREFIX}-spine`

        this.mergeCompare({ element })
      }),
    )

    const attachSpineItems$ = this.watch("element").pipe(
      filter(isDefined),
      tap((element) => {
        this.spineItemsManager.items.forEach((item) => {
          item.attach(element)
        })
      }),
    )

    merge(attachSpineItems$, spineElementUpdate$)
      .pipe(takeUntil(this.destroy$))
      .subscribe()
  }

  /**
   * Whether the pages describe every item as the latest layout requested lays
   * it out, in this state of the spine: no item awaits that layout.
   */
  static isLayoutCurrent = ({
    firstItemIndexAwaitingLayout,
  }: Pick<SpineState, "firstItemIndexAwaitingLayout">) =>
    firstItemIndexAwaitingLayout === undefined

  /**
   * Whether the pages describe this item as the latest layout requested lays
   * it out, in this state of the spine: whether it comes before the first
   * item awaiting that layout. Its place, its pages and what a position shows
   * of it are then the ones the reader shows, even while a layout of items
   * after it is pending.
   *
   * The navigator reads it to decide whether an anchor is final.
   */
  static isLayoutCurrentFor = (
    {
      firstItemIndexAwaitingLayout,
    }: Pick<SpineState, "firstItemIndexAwaitingLayout">,
    spineItem: SpineItem | number,
  ) => {
    const spineItemIndex =
      typeof spineItem === "number" ? spineItem : spineItem.index

    return (
      firstItemIndexAwaitingLayout === undefined ||
      spineItemIndex < firstItemIndexAwaitingLayout
    )
  }

  /** {@link Spine.isLayoutCurrent} in the current state. */
  isLayoutCurrent = () => Spine.isLayoutCurrent(this.value)

  /** {@link Spine.isLayoutCurrentFor} in the current state. */
  isLayoutCurrentFor = (spineItem: SpineItem | number) =>
    Spine.isLayoutCurrentFor(this.value, spineItem)

  public layout(options?: SpineLayoutOptions) {
    this.spineLayout.layout(options)
  }

  public getSpineItemSpineLayoutInfo(
    spineItemOrIndex: SpineItem | number | string | undefined,
  ) {
    return this.spineLayout.getSpineItemSpineLayoutInfo(spineItemOrIndex)
  }

  /**
   * What the spine items were laid out for: the inputs of the last completed
   * layout, as `getSpineItemSpineLayoutInfo` and the pages describe them. Read
   * these to work with the places of the items, not the values the viewport
   * or the settings have now. They change at `itemsLayout$`.
   *
   * Before the first layout, they hold a viewport of 1 by 1 without spread,
   * and the settings when the book was loaded.
   */
  public get layoutInputs() {
    return this.spineLayout.layoutInputs
  }

  /**
   * Whether the viewport has a size, and not the one that the latest layout
   * of the reader measured, so that laying out again would change anything.
   * That layout can still be running. It measures the viewport.
   */
  public hasNewViewportSizeSinceLayout() {
    return this.spineLayout.hasNewViewportSizeSinceLayout()
  }

  /**
   * Whether a viewport of this size would show two pages side by side, for
   * this book and the current `spreadMode` and page turn mode: the rule each
   * layout of the reader applies to the size it measures. It tells what a
   * rotation or a resize would show before it happens. `layoutInputs.isSpread`
   * is what the items are laid out for.
   */
  public wouldSpreadAt(size: { width: number; height: number }) {
    return this.spineLayout.wouldSpreadAt(size)
  }

  /**
   * The smallest box that holds every spine item, in the coordinates of
   * `getSpineItemSpineLayoutInfo`. Like the places of the items, it holds the
   * last completed layout and changes at `itemsLayout$`. `undefined` until a
   * layout has laid out an item.
   */
  public get boundingBox() {
    return this.spineLayout.boundingBox
  }

  /**
   * The pages of every layout once they are published, with the inputs of
   * that layout.
   */
  public get layout$() {
    return this.pages.layout$
  }

  /**
   * Every pass as it starts to lay the items out, before it moves the first
   * of them. Until `itemsLayout$`, the pass moves the items one after the
   * other, while `getSpineItemSpineLayoutInfo` still gives the sizes and
   * places the last completed pass gave them. What must know how the items
   * were before a pass, such as what the scroll showed, reads it here.
   *
   * A pass that stops and starts again, as when the viewport loses its size,
   * emits again: some items are then already where it moved them.
   *
   * It emits the inputs that the pass lays the items out for.
   */
  public get itemsLayoutStart$() {
    return this.spineLayout.layoutStart$
  }

  /**
   * The inputs of every pass that laid the items out: their sizes and places
   * in the spine are known, their pages are not yet.
   */
  public get itemsLayout$() {
    return this.spineLayout.layout$
  }

  public destroy() {
    const { element } = this.value

    super.destroy()

    this.pages.destroy()
    this.spineLayout.destroy()
    element?.remove()
  }
}
