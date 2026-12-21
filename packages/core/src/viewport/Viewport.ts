import {
  defer,
  distinctUntilChanged,
  EMPTY,
  map,
  type Observable,
  startWith,
  takeUntil,
} from "rxjs"
import { HTML_PREFIX_VIEWPORT } from "../constants.ts"
import type { Context } from "../context/Context.ts"
import type { SpinePosition, UnboundSpinePosition } from "../spine/types.ts"
import { getRenderedScale } from "../utils/coordinates.ts"
import { ReactiveEntity } from "../utils/ReactiveEntity.ts"
import { observeResize } from "../utils/rxjs.ts"
import { ViewportSlicePosition } from "./types.ts"

type State = {
  element: HTMLElement
}

type Size = { width: number; height: number }

/** Whether a measured size has a width and a height to lay the book out at. */
const isSizeToLayOutAt = ({
  width,
  height,
}: {
  width: number
  height: number
}) => width > 0 && height > 0

/**
 * The element the reader shows the book in, as it is now. What the spine
 * items were laid out for is `spine.layoutInputs`.
 */
export class Viewport extends ReactiveEntity<State> {
  constructor(context: Context) {
    const element = context.document.createElement("div")

    element.setAttribute(`data-${HTML_PREFIX_VIEWPORT}`, "")

    super({ element })
  }

  /**
   * The size of the element: its `clientWidth` and `clientHeight`, which a
   * scrollbar reduces. It measures the element, which costs a style and
   * layout pass when the DOM is dirty.
   */
  public measure(): Size {
    return {
      width: this.value.element.clientWidth,
      height: this.value.element.clientHeight,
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

  /**
   * The scale the viewport is rendered at, from its rendered width over its
   * layout width, both as they are now.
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
   * The size of the part of the spine the element shows now, after eventual
   * transforms. For example if the viewport was zoomed out, we start seeing
   * more left and right items. Therefore we can virtually expand the
   * viewport. Inversely if the viewport is zoomed in, we see less left and
   * right items.
   *
   * This is mostly useful for detecting what should be visible, navigable, etc.
   * Where it is in the book: `getVisibleSlice()`.
   *
   * @important
   * Contains long floating values.
   */
  public get relativeViewport(): Size {
    return this.getRelativeViewportAtScale(this.scaleFactor)
  }

  private getRelativeViewportAtScale(scale: number): Size {
    const { width, height } = this.measure()

    return { width: width / scale, height: height / scale }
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
   * it is the size of the element at the position.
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
    this.value.element.remove()
  }
}
