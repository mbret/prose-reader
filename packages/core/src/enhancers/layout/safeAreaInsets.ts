import { EMPTY, fromEvent, type Observable } from "rxjs"
import {
  CSS_VAR_SAFE_AREA_INSET_BOTTOM,
  CSS_VAR_SAFE_AREA_INSET_LEFT,
  CSS_VAR_SAFE_AREA_INSET_RIGHT,
  CSS_VAR_SAFE_AREA_INSET_TOP,
} from "../../constants.ts"
import type { SafeAreaInsets } from "./types.ts"

export const NO_SAFE_AREA_INSETS: SafeAreaInsets = {
  top: 0,
  right: 0,
  bottom: 0,
  left: 0,
}

/**
 * The part of an inset that reaches over an element whose edge is
 * `distanceFromScreenEdge` away from that edge of the screen. An element that
 * goes past the edge is covered by the whole inset.
 */
const getInsetOverElement = (inset: number, distanceFromScreenEdge: number) =>
  Math.min(inset, Math.max(0, inset - distanceFromScreenEdge))

/**
 * How far the safe area insets of the screen reach over the element the reader
 * is mounted into: the insets on the sides where it meets the edge of the
 * screen, less where it stops short of that edge. Only CSS can read
 * `env(safe-area-inset-*)`: the core stylesheet sets them as CSS variables on
 * the viewport element, where they resolve to pixels. The viewport inside the
 * element can scroll or be zoomed, so the box is the element's.
 */
export const measureSafeAreaInsetsOverReader = ({
  viewportElement,
  readerRootElement,
}: {
  viewportElement: HTMLElement
  readerRootElement: HTMLElement
}): SafeAreaInsets => {
  const window = readerRootElement.ownerDocument.defaultView

  if (!window) return NO_SAFE_AREA_INSETS

  const style = window.getComputedStyle(viewportElement)
  // A browser without `env()` leaves the variable as it is written, not a
  // length: it covers nothing.
  const readInset = (variable: string) =>
    Number.parseFloat(style.getPropertyValue(variable)) || 0
  const box = readerRootElement.getBoundingClientRect()

  return {
    top: getInsetOverElement(readInset(CSS_VAR_SAFE_AREA_INSET_TOP), box.top),
    right: getInsetOverElement(
      readInset(CSS_VAR_SAFE_AREA_INSET_RIGHT),
      window.innerWidth - box.right,
    ),
    bottom: getInsetOverElement(
      readInset(CSS_VAR_SAFE_AREA_INSET_BOTTOM),
      window.innerHeight - box.bottom,
    ),
    left: getInsetOverElement(
      readInset(CSS_VAR_SAFE_AREA_INSET_LEFT),
      box.left,
    ),
  }
}

/**
 * Emits each time the screen turns, also from one landscape to the other,
 * which moves a notch to the other side without resizing the window. A
 * browser without the Screen Orientation API never emits.
 */
export const observeScreenOrientationChange = (
  window: Window,
): Observable<Event> =>
  // Typed as always there, but older browsers, such as Safari before 16.4,
  // do not have it.
  window.screen.orientation
    ? fromEvent(window.screen.orientation, "change")
    : EMPTY
