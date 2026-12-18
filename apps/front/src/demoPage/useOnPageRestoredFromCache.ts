import { useEffect } from "react"

/**
 * Calls `onPageRestored` when the browser shows the page from its cache, as
 * when the visitor goes back from the reader: the page then comes back as it
 * was left, without loading again.
 */
export const useOnPageRestoredFromCache = (onPageRestored: () => void) => {
  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) onPageRestored()
    }

    window.addEventListener("pageshow", onPageShow)

    return () => window.removeEventListener("pageshow", onPageShow)
  }, [onPageRestored])
}
