/**
 * How far what covers the edges of the screen, such as a notch, the system
 * bars or rounded corners, reaches over each edge of the reader, in pixels
 * inwards.
 */
export type SafeAreaInsets = {
  top: number
  right: number
  bottom: number
  left: number
}

export type EnhancerLayoutInputSettings = {
  /** The space above the text of a reflowable page, in pixels. */
  pageMarginTop: number
  /** The space to the right of the text of a reflowable page, in pixels. */
  pageMarginRight: number
  /** The space below the text of a reflowable page, in pixels. */
  pageMarginBottom: number
  /** The space to the left of the text of a reflowable page, in pixels. */
  pageMarginLeft: number
  /**
   * The widest the text of a reflowable page gets, in pixels, so that a line
   * stays easy to read on a wide page. The left and right margins are each at
   * least what centers text of this width on the page. `520` by default, 70
   * to 85 characters of 16 pixel text, depending on the font. `false` lets
   * the text fill the page between its margins. A document written
   * vertically is not capped.
   */
  pageMaxTextWidth: number | false
  /**
   * How the margins of a reflowable page also keep its text clear of what
   * covers the edges of the screen, such as a notch, the system bars or
   * rounded corners. Each margin grows by the inset on its side. A
   * pre-paginated page or an image fills its page whatever this says.
   *
   * - `"auto"`: the reader reads the safe area insets of the screen, which a
   *   browser reports only to a page with `viewport-fit=cover`, and keeps the
   *   part of each that covers its element. It reads them each time it lays
   *   out, as it does when its element resizes, and lays out again when the
   *   screen turns from one landscape to the other, which resizes nothing. An
   *   app that changes them another way, such as by moving the reader's
   *   element, calls `reader.layout()`.
   * - an object: the insets in pixels, as the app works them out. The reader
   *   reads nothing.
   * - `false`: no insets.
   */
  safeAreaInsets: "auto" | SafeAreaInsets | false
  /**
   * Can be used to let the reader automatically resize.
   * `container`: observe and resize the reader whenever the container resize.
   * `false`: do not automatically resize.
   */
  layoutAutoResize: `container` | false
  /**
   * Whether to use a CSS transition when spine item is ready.
   */
  layoutLayerTransition: boolean
}
