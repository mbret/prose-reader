import {
  getItemSpreadPosition,
  isShallowEqual,
  type SpreadPosition,
} from "@prose-reader/shared"
import { catchError, defer, map, type Observable, of, Subject, tap } from "rxjs"
import type { BookContext } from "../book/BookContext.ts"
import type { HookManager } from "../hooks/HookManager.ts"
import { reportRecoveredError } from "../report.ts"
import type { LayoutInputs } from "../spine/LayoutInputs.ts"
import { DestroyableClass } from "../utils/DestroyableClass.ts"
import {
  removeStylePropertyIfPresent,
  setStylePropertyIfChanged,
} from "../utils/dom.ts"
import type { SpineItem } from "./SpineItem.ts"

/** Where the spine lays an item out, which `SpineItem.layout` takes. */
export type SpineItemLayoutParams = {
  /** The side of the spread the item starts on, or `none` without spreads. */
  spreadPosition: SpreadPosition
  /** Where the item before it ends along the spine, horizontally. */
  horizontalOffset: number
  /** Whether it is the last item of the spine. */
  isLastItem: boolean
  /**
   * Where the item starts: from the left, or from the right in a
   * right-to-left book. In a vertical spine, `0` for an item that starts a
   * screen.
   */
  edgeX: number
  /** Where the item starts from the top. */
  edgeY: number
}

export class SpineItemLayout extends DestroyableClass {
  private readonly didLayoutSubject = new Subject<{
    width: number
    height: number
  }>()

  /**
   * The size that the last layout gave the item's container, with the inputs
   * and the parameters it was laid out with. Only that layout writes the
   * container's size and position.
   */
  private lastLayout: {
    width: number
    height: number
    layoutInputs: LayoutInputs
    params: SpineItemLayoutParams
  } | null = null

  public readonly didLayout$ = this.didLayoutSubject.asObservable()

  constructor(
    /** The spine item this lays out, which owns it. */
    private readonly spineItem: SpineItem,
    public bookContext: BookContext,
    public hookManager: HookManager,
  ) {
    super()
  }

  private validateDimension(
    value: number,
    pageSize: number,
    minimum: number,
  ): number {
    if (value <= 0) return minimum

    const maxValue = Math.max(value, minimum)

    // Check if value is a multiple of page size
    const multiplier = Math.ceil(maxValue / pageSize)
    const adjustedValue = multiplier * pageSize

    // Ensure the value meets minimum requirement
    return Math.max(adjustedValue, pageSize)
  }

  private computeLayoutInformation = (
    {
      isLastItem,
      horizontalOffset,
      spreadPosition,
    }: {
      isLastItem: boolean
      horizontalOffset: number
      spreadPosition: SpreadPosition
    },
    { pageSize, viewportSize, isSpread }: LayoutInputs,
  ) => {
    let minimumWidth = pageSize.width
    let blankPagePosition: `none` | `before` | `after` = `none`
    const isScreenStartItem = horizontalOffset % viewportSize.width === 0
    if (isSpread) {
      const isGloballyPrePaginated = this.bookContext.isFullyPrePaginated

      /**
       * for now every reflowable content that has reflow siblings takes the entire screen by default
       * this simplify many things and I am not sure the specs allow one reflow
       * to end and an other one to start on the same screen anyway
       *
       * @important
       * For now this is impossible to have reflow not taking all screen. This is because
       * when an element is unloaded, the next element will move back its x axis, then an adjustment
       * will occurs and the previous element will become visible again, meaning it will be loaded,
       * therefore pushing the focused element, meaning adjustment again, then unload of previous one,
       * ... infinite loop. Due to the nature of reflow it's pretty much impossible to not load the entire
       * book with spread on to make it work.
       *
       * @important
       * When the book is globally pre-paginated we will not apply any of this even if each item is
       * reflowable. This is mostly a publisher mistake but does not comply with spec. Therefore
       * we ignore it
       */
      if (
        !isGloballyPrePaginated &&
        this.spineItem.renderer.renditionLayout === `reflowable` &&
        !isLastItem
      ) {
        minimumWidth = pageSize.width * 2
      }

      // mainly to make loading screen looks good
      if (
        !isGloballyPrePaginated &&
        this.spineItem.renderer.renditionLayout === `reflowable` &&
        isLastItem &&
        isScreenStartItem
      ) {
        minimumWidth = pageSize.width * 2
      }

      const lastItemStartOnNewScreenInAPrepaginatedBook =
        isScreenStartItem && isLastItem && isGloballyPrePaginated
      const requestedSpreadPosition = getItemSpreadPosition(this.spineItem.item)

      if (
        requestedSpreadPosition !== undefined &&
        requestedSpreadPosition !== spreadPosition
      ) {
        blankPagePosition = `before`
        minimumWidth = pageSize.width * 2
      } else if (lastItemStartOnNewScreenInAPrepaginatedBook) {
        if (this.bookContext.isRTL) {
          blankPagePosition = `before`
        } else {
          blankPagePosition = `after`
        }

        minimumWidth = pageSize.width * 2
      }
    }

    return {
      minimumWidth,
      blankPagePosition,
    }
  }

  private adjustPositionOfElement = ({
    right,
    left,
    top,
  }: {
    right?: number
    left?: number
    top?: number
  }) => {
    if (right !== undefined) {
      setStylePropertyIfChanged(
        this.spineItem.containerElement.style,
        `right`,
        `${right}px`,
      )
    } else {
      removeStylePropertyIfPresent(
        this.spineItem.containerElement.style,
        `right`,
      )
    }
    if (left !== undefined) {
      setStylePropertyIfChanged(
        this.spineItem.containerElement.style,
        `left`,
        `${left}px`,
      )
    } else {
      removeStylePropertyIfPresent(
        this.spineItem.containerElement.style,
        `left`,
      )
    }
    if (top !== undefined) {
      setStylePropertyIfChanged(
        this.spineItem.containerElement.style,
        `top`,
        `${top}px`,
      )
    } else {
      removeStylePropertyIfPresent(this.spineItem.containerElement.style, `top`)
    }
  }

  private updateContainerLayout =
    ({
      minimumWidth,
      params,
      layoutInputs,
    }: {
      minimumWidth: number
      params: SpineItemLayoutParams
      layoutInputs: LayoutInputs
    }) =>
    (stream: Observable<{ width: number; height: number } | undefined>) =>
      stream.pipe(
        map((dims) => {
          const trustableLastLayout =
            this.lastLayout &&
            isShallowEqual(
              this.lastLayout.layoutInputs.pageSize,
              layoutInputs.pageSize,
            ) &&
            this.lastLayout.layoutInputs.settings.computedPageTurnMode ===
              layoutInputs.settings.computedPageTurnMode
              ? this.lastLayout
              : undefined

          const { width: previousWidth, height: previousHeight } =
            trustableLastLayout ?? {}
          const { width = previousWidth, height = previousHeight } = dims ?? {}
          const { width: pageSizeWidth, height: pageSizeHeight } =
            layoutInputs.pageSize
          const { settings } = layoutInputs

          const safeWidth = this.validateDimension(
            width ?? pageSizeWidth,
            pageSizeWidth,
            minimumWidth,
          )
          const safeHeight =
            settings.computedPageTurnMode === "scrollable"
              ? (height ?? pageSizeHeight)
              : this.validateDimension(
                  height ?? pageSizeHeight,
                  pageSizeHeight,
                  pageSizeHeight,
                )

          this.lastLayout = {
            width: safeWidth,
            height: safeHeight,
            layoutInputs,
            params,
          }

          const { edgeX, edgeY } = params

          setStylePropertyIfChanged(
            this.spineItem.containerElement.style,
            `width`,
            `${safeWidth}px`,
          )
          setStylePropertyIfChanged(
            this.spineItem.containerElement.style,
            `height`,
            `${safeHeight}px`,
          )

          if (settings.computedPageTurnDirection === `vertical`) {
            this.adjustPositionOfElement({
              top: edgeY,
              left: edgeX,
            })

            return { width: safeWidth, height: safeHeight }
          }

          // We can now adjust the position of the item if needed based on its new layout.
          // For simplification we use an edge offset, which means for LTR it will be x from left and for RTL
          // it will be x from right
          this.adjustPositionOfElement(
            this.bookContext.isRTL
              ? { right: edgeX, top: 0 }
              : { left: edgeX, top: 0 },
          )

          return { width: safeWidth, height: safeHeight }
        }),
      )

  /**
   * Lays the item out for the inputs, once per subscription. Without a
   * subscriber, nothing happens. If the pass is cancelled, the layout stops,
   * and the item stays dirty as `SpineItem.layout` marked it. A hook of the
   * layout that throws is reported, and the layout goes on without it.
   */
  public layout = (params: SpineItemLayoutParams, layoutInputs: LayoutInputs) =>
    defer(() => {
      const { spreadPosition, horizontalOffset, isLastItem } = params
      const { blankPagePosition, minimumWidth } = this.computeLayoutInformation(
        {
          horizontalOffset,
          isLastItem,
          spreadPosition,
        },
        layoutInputs,
      )
      const hookParams = {
        blankPagePosition,
        layoutInputs,
        minimumWidth,
        spineItem: this.spineItem,
      }

      this.hookManager.executeIsolated(`item.onBeforeLayout`, hookParams)

      return this.spineItem.renderer
        .layout({
          blankPagePosition,
          layoutInputs,
          minPageSpread: minimumWidth / layoutInputs.pageSize.width,
          minimumWidth,
          spreadPosition,
        })
        .pipe(
          this.updateContainerLayout({ minimumWidth, params, layoutInputs }),
          tap(() => {
            this.hookManager.executeIsolated(`item.onAfterLayout`, hookParams)
          }),
        )
    }).pipe(
      /**
       * A layout that fails outside the renderer, such as in a getter that a
       * renderer overrides, sizes the item as a renderer that gives no size
       * does, from one page: the pass still gives every item a place.
       */
      catchError((error) => {
        reportRecoveredError(error)

        return of(undefined).pipe(
          this.updateContainerLayout({
            minimumWidth: layoutInputs.pageSize.width,
            params,
            layoutInputs,
          }),
        )
      }),
      // A step of its own, which a hook that cancels the pass skips, so the
      // item stays dirty.
      tap((size) => {
        this.didLayoutSubject.next(size)
      }),
    )

  public destroy() {
    this.didLayoutSubject.complete()

    super.destroy()
  }

  /**
   * Whether the last layout of the item was given these parameters and these
   * inputs, the same object. Its container then holds what a layout with them
   * would give it, unless its document changed since.
   *
   * The inputs compare by identity: a layout of the reader creates new ones,
   * and every item of its pass is laid out with them, even when they hold the
   * same values as the item's last ones.
   */
  public isLaidOutWith = (
    params: SpineItemLayoutParams,
    layoutInputs: LayoutInputs,
  ) =>
    this.lastLayout?.layoutInputs === layoutInputs &&
    isShallowEqual(this.lastLayout.params, params)

  /** The inputs of the last layout, or `undefined` before the first one. */
  get layoutInputs() {
    return this.lastLayout?.layoutInputs
  }

  /** The size of the item, or 0 by 0 before its first layout. */
  get layoutInfo() {
    return {
      width: this.lastLayout?.width ?? 0,
      height: this.lastLayout?.height ?? 0,
    }
  }
}
