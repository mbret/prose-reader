import { useMediaQuery } from "@chakra-ui/react"

/**
 * Tablets and phones held in landscape, and most laptop windows: the quick
 * menu's bars cover the book from above and below, so on these screens they
 * would hide a large share of a page at their full size.
 */
const SHORT_LANDSCAPE_VIEWPORT_QUERY =
  "(orientation: landscape) and (max-height: 900px)"

/**
 * Whether the quick menu shows its compact bars. It is read on the first
 * render, so the bars open at their final size.
 */
export const useIsShortLandscapeViewport = (): boolean => {
  const [isShortLandscapeViewport] = useMediaQuery(
    [SHORT_LANDSCAPE_VIEWPORT_QUERY],
    { ssr: false },
  )

  return isShortLandscapeViewport ?? false
}
