export type EnhancerLayoutInputSettings = {
  pageHorizontalMargin: number
  pageVerticalMargin: number
  /**
   * Can be used to let the reader automatically resize.
   * `container`: observe and resize the reader whenever the container resize.
   * `false`: do not automatically resize.
   */
  layoutAutoResize: `container` | false
  /**
   * Whether a spine item fades in when it is ready, unless the system requests reduced motion.
   */
  layoutLayerTransition: boolean
}
