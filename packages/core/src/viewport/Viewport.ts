import {
  defer,
  distinctUntilChanged,
  EMPTY,
  map,
  type Observable,
  Subject,
  startWith,
  takeUntil,
} from "rxjs"
import {
  CSS_VAR_ABSOLUTE_VIEWPORT_HEIGHT,
  CSS_VAR_ABSOLUTE_VIEWPORT_WIDTH,
  CSS_VAR_SAFE_AREA_INSET_BOTTOM,
  CSS_VAR_SAFE_AREA_INSET_LEFT,
  CSS_VAR_SAFE_AREA_INSET_RIGHT,
  CSS_VAR_SAFE_AREA_INSET_TOP,
  HTML_PREFIX_VIEWPORT,
} from "../constants.ts"
import type { Context } from "../context/Context.ts"
import type { ReaderSettingsManager } from "../settings/ReaderSettingsManager.ts"
import type { SpinePosition, UnboundSpinePosition } from "../spine/types.ts"
import { getRenderedScale } from "../utils/coordinates.ts"
import {
  removeStylePropertyIfPresent,
  setStylePropertyIfChanged,
} from "../utils/dom.ts"
import { isShallowEqual } from "../utils/objects.ts"
import { ReactiveEntity } from "../utils/ReactiveEntity.ts"
import { observeResize } from "../utils/rxjs.ts"
import { shouldUseSpreadModeForViewport } from "./spreadMode.ts"
import {
  AbsoluteViewport,
  RelativeViewport,
  ViewportSlicePosition,
} from "./types.ts"

/**
 * How far what covers the edges of the screen reaches over a box, in pixels
 * from each of its edges inwards.
 */
export type SafeAreaInsets = {
  top: number
  right: number
  bottom: number
  left: number
}

const NO_SAFE_AREA_INSETS: SafeAreaInsets = {
  top: 0,
  right: 0,
  bottom: 0,
  left: 0,
}

type State = {
  element: HTMLElement
  /**
   * Whether two pages share the viewport: the `spreadMode` setting, resolved
   * against the viewport's size and the book. It is decided in the same
   * measurement as the size and never changes outside of a layout, so it is
   * what the reader shows.
   */
  isSpread: boolean
  /**
   * Anything that can change the page size should trigger a layout and thus
   * force a recalculation of the page size.
   */
  pageSize: {
    width: number
    height: number
  }
  /**
   * To get the absolute viewport we consider clientWidth/clientHeight which gives more
   * flexibility for the reader container. For example when using scrollbar with scroll
   * navigator. The viewport dimensions will be affected by the scrollbar.
   *
   * The viewport dimensions are updated only before a layout.
   */
  width: number
  height: number
  /**
   * How far what covers the edges of the screen, such as a notch, the system
   * bars or rounded corners, reaches over the reader's element: the safe area
   * insets of the screen on the sides where the element meets the screen's
   * edge, less where it stops short of it. A browser reports these insets only
   * to a page that draws under them, with `viewport-fit=cover` in its viewport
   * meta tag; otherwise they are 0. Measured with the size, before a layout.
   */
  safeAreaInsets: SafeAreaInsets
}

/** Whether a measured size has a width and a height to lay the book out at. */
const isSizeToLayOutAt = ({
  width,
  height,
}: {
  width: number
  height: number
}) => width > 0 && height > 0

export class Viewport extends ReactiveEntity<State> {
  private layoutSubject = new Subject<void>()
  /** Emits after the viewport is measured for a layout. */
  public readonly layout$ = this.layoutSubject.asObservable()

  constructor(
    protected context: Context,
    protected settingsManager: ReaderSettingsManager,
  ) {
    const element = context.document.createElement("div")

    element.setAttribute(`data-${HTML_PREFIX_VIEWPORT}`, "")

    super({
      element,
      isSpread: false,
      pageSize: {
        width: 1,
        height: 1,
      },
      width: 1,
      height: 1,
      safeAreaInsets: NO_SAFE_AREA_INSETS,
    })
  }

  private measure() {
    return {
      width: this.value.element.clientWidth,
      height: this.value.element.clientHeight,
    }
  }

  /**
   * The safe area insets of the screen that reach over the reader's element.
   * The stylesheet gives the viewport the insets as CSS variables, which
   * resolve to pixels. The element is the one the reader is mounted into: the
   * viewport inside it can scroll or be zoomed.
   */
  private measureSafeAreaInsets(): SafeAreaInsets {
    const { rootElement } = this.context.value
    const window = this.context.document.defaultView

    if (!rootElement || !window) return NO_SAFE_AREA_INSETS

    const style = window.getComputedStyle(this.value.element)
    // A browser without `env()` leaves the variable as it is written, not a
    // length: it covers nothing.
    const readInset = (variable: string) =>
      Number.parseFloat(style.getPropertyValue(variable)) || 0
    const box = rootElement.getBoundingClientRect()
    /**
     * The part of an inset that reaches over an element whose edge is
     * `distanceFromScreenEdge` away from that edge of the screen. An element
     * that goes past the edge is covered by the whole inset.
     */
    const insetOverElement = (inset: number, distanceFromScreenEdge: number) =>
      Math.min(inset, Math.max(0, inset - distanceFromScreenEdge))

    return {
      top: insetOverElement(readInset(CSS_VAR_SAFE_AREA_INSET_TOP), box.top),
      right: insetOverElement(
        readInset(CSS_VAR_SAFE_AREA_INSET_RIGHT),
        window.innerWidth - box.right,
      ),
      bottom: insetOverElement(
        readInset(CSS_VAR_SAFE_AREA_INSET_BOTTOM),
        window.innerHeight - box.bottom,
      ),
      left: insetOverElement(readInset(CSS_VAR_SAFE_AREA_INSET_LEFT), box.left),
    }
  }

  /**
   * Whether the element has a width and a height to lay the book out at.
   * Hidden, as under `display: none`, or out of the document, it measures 0
   * by 0. It measures the element, which costs a style and layout pass when
   * the DOM is dirty.
   */
  public hasSize() {
    return isSizeToLayOutAt(this.measure())
  }

  /**
   * Whether the element has a size, and not the one of the last layout, so
   * that laying out again would change anything. A resize to no size changes
   * nothing: no layout runs until the element has a size again. It measures
   * the element, which costs a style and layout pass when the DOM is dirty.
   */
  public hasNewSizeSinceLayout() {
    const size = this.measure()

    return (
      isSizeToLayOutAt(size) &&
      (size.width !== this.value.width || size.height !== this.value.height)
    )
  }

  /**
   * Whether the element has a size, measured as soon as you subscribe, then
   * each time a resize changes it, as when its container is hidden or shown.
   * Each subscriber observes the element with its own observer, whose first
   * report gives the size as it is then. It completes when the reader is
   * destroyed, at once for a subscriber that comes after.
   */
  public readonly isSized$: Observable<boolean> = defer(() =>
    this.isDestroyed
      ? EMPTY
      : observeResize(this.value.element).pipe(
          map(() => this.hasSize()),
          startWith(this.hasSize()),
          distinctUntilChanged(),
          takeUntil(this.destroy$),
        ),
  )

  private syncAbsoluteViewportCssVariables(layout: {
    width: number
    height: number
  }) {
    const { style } = this.value.element

    if (layout.width > 0) {
      setStylePropertyIfChanged(
        style,
        CSS_VAR_ABSOLUTE_VIEWPORT_WIDTH,
        `${layout.width}px`,
      )
    } else {
      removeStylePropertyIfPresent(style, CSS_VAR_ABSOLUTE_VIEWPORT_WIDTH)
    }

    if (layout.height > 0) {
      setStylePropertyIfChanged(
        style,
        CSS_VAR_ABSOLUTE_VIEWPORT_HEIGHT,
        `${layout.height}px`,
      )
    } else {
      removeStylePropertyIfPresent(style, CSS_VAR_ABSOLUTE_VIEWPORT_HEIGHT)
    }
  }

  /**
   * Measures the viewport for a reader layout, and decides from that size and
   * the `spreadMode` setting whether it shows a spread. The spine's layout pass
   * calls this first, while the element has a size, since everything it lays
   * out depends on the viewport's size. Nothing else should: the size recorded
   * here has to stay the one the items were laid out for, which is how a
   * resize is told apart from a report of the same size. It is one-way and
   * never requests a reader layout itself.
   */
  public layout() {
    const size = this.measure()
    const isSpread = this.wouldSpreadAt(size)
    const measuredPageSize = {
      width: isSpread ? size.width / 2 : size.width,
      height: size.height,
    }
    const isPageSizeUnchanged = isShallowEqual(
      measuredPageSize,
      this.value.pageSize,
    )
    const measuredSafeAreaInsets = this.measureSafeAreaInsets()
    const areSafeAreaInsetsUnchanged = isShallowEqual(
      measuredSafeAreaInsets,
      this.value.safeAreaInsets,
    )

    this.syncAbsoluteViewportCssVariables(size)

    // Every layout reports a state, changed or not, as `state$` documents.
    this.next({
      ...this.value,
      ...size,
      isSpread,
      pageSize: isPageSizeUnchanged ? this.value.pageSize : measuredPageSize,
      safeAreaInsets: areSafeAreaInsetsUnchanged
        ? this.value.safeAreaInsets
        : measuredSafeAreaInsets,
    })
    this.layoutSubject.next()
  }

  /**
   * Whether a viewport of this size would show two pages side by side, for
   * this book and the current `spreadMode` setting. It is the rule every
   * layout applies to the viewport's own size, so it tells what a rotation or
   * a resize would show before it happens. `isSpread` is what is shown now.
   */
  public wouldSpreadAt(size: { width: number; height: number }) {
    return shouldUseSpreadModeForViewport({
      spreadMode: this.settingsManager.values.spreadMode,
      manifest: this.context.manifest,
      viewport: size,
    })
  }

  public get absoluteViewport() {
    return new AbsoluteViewport({
      width: this.value.width,
      height: this.value.height,
    })
  }

  public get pageSize() {
    return this.value.pageSize
  }

  /**
   * The scale the viewport is rendered at, from its rendered width over its
   * layout width, both as they are now. The width recorded at the last layout
   * would count a resize that has not been laid out yet as part of the scale.
   */
  public get scaleFactor() {
    return this.getScaleOfRenderedBox(
      this.value.element.getBoundingClientRect(),
    )
  }

  /** The scale the element is rendered at, given its rendered box. */
  private getScaleOfRenderedBox(renderedBox: DOMRect) {
    return getRenderedScale({
      renderedSize: renderedBox.width,
      layoutSize: this.value.element.clientWidth,
    })
  }

  /**
   * Returns the relative viewport after eventual transforms.
   * For example if the viewport was zoomed out, we start seeing more left and right
   * items. Therefore we can virtually expand the viewport.
   * Inversely if the viewport is zoomed in, we see less left and right items.
   *
   * This is mostly useful for detecting what should be visible, navigable, etc.
   * Where it is in the book: `getVisibleSlice()`.
   *
   * @important
   * Contains long floating values.
   */
  public get relativeViewport() {
    return this.getRelativeViewportAtScale(this.scaleFactor)
  }

  private getRelativeViewportAtScale(scale: number) {
    const absoluteViewport = this.absoluteViewport

    return new RelativeViewport({
      width: absoluteViewport.width / scale,
      height: absoluteViewport.height / scale,
    })
  }

  /**
   * The part of the spine the viewport shows while the book is at `position`,
   * the spine position at its top-left corner, where a navigation puts it:
   * paginated, the navigation moves the spine under the viewport, and
   * scrolled, it scrolls the viewport along the spine.
   *
   * Transformed, such as by a zoom, the viewport shows the relative viewport,
   * from wherever the transform takes its corner: a paginated zoom scales it
   * around its center, then `reader.zoom.move()` moves it, and a scrolled
   * zoom scales it from its top. That corner is measured on the page, against
   * the box the viewport is laid out in, the way the scale is. Not rendered,
   * it is the absolute viewport at the position.
   */
  public getVisibleSlice(position: SpinePosition | UnboundSpinePosition) {
    const { element } = this.value
    const renderedBox = element.getBoundingClientRect()
    const scale = this.getScaleOfRenderedBox(renderedBox)
    const { width, height } = this.getRelativeViewportAtScale(scale)
    const { offsetParent } = element

    if (!renderedBox.width || !offsetParent) {
      return ViewportSlicePosition.from({
        x: position.x,
        y: position.y,
        width,
        height,
      })
    }

    /**
     * Where the viewport's corner would be on the page untransformed: in the
     * box it is laid out in, scrolled with it, as a scrolled book is.
     */
    const layoutBox = offsetParent.getBoundingClientRect()
    const untransformedLeft =
      layoutBox.left +
      offsetParent.clientLeft +
      element.offsetLeft -
      offsetParent.scrollLeft
    const untransformedTop =
      layoutBox.top +
      offsetParent.clientTop +
      element.offsetTop -
      offsetParent.scrollTop

    return ViewportSlicePosition.from({
      x: position.x + (untransformedLeft - renderedBox.left) / scale,
      y: position.y + (untransformedTop - renderedBox.top) / scale,
      width,
      height,
    })
  }

  public destroy() {
    super.destroy()
    this.layoutSubject.complete()
    this.value.element.remove()
  }
}
