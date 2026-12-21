import { isHtmlTagElement } from "@prose-reader/core"
import { useCallback } from "react"
import { useSubscribe } from "reactjrx"
import { useReader } from "../context/useReader.ts"

export const useInterceptExternalLinks = () => {
  const reader = useReader()

  const interceptExternalLinks = useCallback(
    () =>
      reader?.links$.subscribe((event) => {
        // The link listened to, rather than what was clicked inside it.
        const link = event.currentTarget

        if (event.type === "click" && isHtmlTagElement(link, "a")) {
          // A document loaded from a blob resolves no relative link: its href
          // stays relative, and leads inside the book.
          if (!URL.canParse(link.href)) return

          const url = new URL(link.href)

          if (window.location.host !== url.host) {
            const response = confirm(
              `You are going to be redirected to external link`,
            )

            if (response) {
              window.open(url, "_blank", "noopener")
            }
          }
        }
      }),
    [reader],
  )

  useSubscribe(interceptExternalLinks)
}
