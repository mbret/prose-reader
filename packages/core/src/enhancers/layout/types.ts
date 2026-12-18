export type EnhancerLayoutInputSettings = {
  /** The space left and right of the text of a reflowable page, in pixels. */
  pageHorizontalMargin: number
  /** The space above and below the text of a reflowable page, in pixels. */
  pageVerticalMargin: number
  /**
   * Whether the margins of a reflowable page also keep its text clear of what
   * covers the edges of the screen, such as a notch, the system bars or
   * rounded corners: each margin grows by the safe area inset that reaches
   * over the reader on its side. The left and right margins both grow by the
   * larger side inset, since turning a phone from one landscape to the other
   * moves the notch across without a resize. A pre-paginated page or an image
   * fills its page whatever this says.
   *
   * The reader reads the insets as it lays out, which it does by itself when
   * its element resizes, as on a rotation. An app that changes them another
   * way, such as by moving the reader's element, calls `reader.layout()`.
   */
  pageMarginsIncludeSafeArea: boolean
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
