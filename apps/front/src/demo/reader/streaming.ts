import type { Manifest } from "@prose-reader/shared"
import { from } from "rxjs"
import { SERVICE_WORKER_SUPPORTED } from "../serviceWorker/registerServiceWorker"
import { getStreamerBaseUrl } from "../streamer/utils.shared"
import { webStreamer } from "../streamer/webStreamer"

export const CLIENT_STREAMING_SEARCH_PARAMETER = `client-streaming`

/**
 * Whether the page streams the book itself instead of the service worker.
 * pdfjs cannot hand back serialized resources, so a PDF always is. Any other
 * book is when the browser has no service worker, or when the url asks for it
 * with `?client-streaming`.
 */
export const isClientStreamedBook = (
  bookKey: string,
  searchParams: URLSearchParams,
) =>
  atob(bookKey).endsWith(`.pdf`) ||
  !SERVICE_WORKER_SUPPORTED ||
  searchParams.has(CLIENT_STREAMING_SEARCH_PARAMETER)

/**
 * The url every resource of the book's manifest starts with. It follows the
 * layout `ServiceWorkerStreamer` serves: its base url, then the book's key.
 */
export const getBookResourcesBaseUrl = (bookKey: string) =>
  `${getStreamerBaseUrl(new URL(window.location.href))}/${bookKey}/`

/**
 * Serves a resource of a client streamed book to the reader from the page's
 * streamer, which the reader then loads from a blob url. A resource outside of
 * the book is left to the reader to fetch.
 */
export const getClientStreamedBookResource = (
  bookKey: string,
  item: Manifest["items"][number],
) => {
  const bookResourcesBaseUrl = getBookResourcesBaseUrl(bookKey)

  if (!item.href.startsWith(bookResourcesBaseUrl)) return undefined

  return from(
    webStreamer.fetchResource({
      key: bookKey,
      resourcePath: item.href.slice(bookResourcesBaseUrl.length),
    }),
  )
}
