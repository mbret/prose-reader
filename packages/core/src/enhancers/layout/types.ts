export type EnhancerLayoutInputSettings = {
  /**
   * The space left and right of the text of a page of reflowable text, in
   * pixels. `24` by default.
   */
  pageHorizontalMargin: number
  /**
   * The space above and below the text of a page of reflowable text, in
   * pixels. `48` by default, room for a line of interface such as a running
   * head.
   */
  pageVerticalMargin: number
  /**
   * The widest the text of a page of reflowable text gets, in pixels. On a
   * wider page, the horizontal margins grow and center the text, so that a
   * line stays easy to read. `520` by default, 70 to 85 characters of
   * 16 pixel text, depending on the font. `false` lets the text fill the
   * page between the `pageHorizontalMargin`s. A document written vertically
   * is not capped.
   */
  pageMaxTextWidth: number | false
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
