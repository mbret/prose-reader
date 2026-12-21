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
