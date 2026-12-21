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
   * The safe area insets of the screen over the reader, as the app works them
   * out, such as from `env(safe-area-inset-top)`. Each margin of a reflowable
   * page grows by the inset on its side, so its text stays clear of what
   * covers the screen. A pre-paginated page or an image fills its page
   * whatever this says. `false`: no insets.
   */
  safeAreaInsets: SafeAreaInsets | false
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
