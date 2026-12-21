import type { Book, Manifest } from "@prose-reader/core"
import type { PdfEnhancerBook } from "@prose-reader/enhancer-pdf"
import { useCallback } from "react"
import { useSearchParams } from "react-router"
import { from } from "rxjs"
import { SERVICE_WORKER_SUPPORTED } from "../serviceWorker/registerServiceWorker"
import { getBookUrlFromKey, getStreamerBaseUrl } from "../streamer/utils.shared"
import { webStreamer } from "../streamer/webStreamer"

const CLIENT_STREAMING_SEARCH_PARAMETER = `client-streaming`

const isPdfBook = (bookKey: string) =>
  getBookUrlFromKey(bookKey).endsWith(`.pdf`)

/**
 * pdfjs cannot hand back serialized resources, so the service worker cannot
 * serve a PDF.
 */
export const isBookStreamedInPage = (
  bookKey: string,
  searchParams: URLSearchParams,
) =>
  isPdfBook(bookKey) ||
  !SERVICE_WORKER_SUPPORTED ||
  searchParams.has(CLIENT_STREAMING_SEARCH_PARAMETER)

/**
 * The url every resource of the book's manifest starts with. It follows the
 * layout `ServiceWorkerStreamer` serves, so the page streams the same manifest
 * as the service worker, and a book opens the same way in both.
 */
const getBookResourcesBaseUrl = (bookKey: string) =>
  `${getStreamerBaseUrl(new URL(window.location.href))}/${bookKey}/`

const getBookResourceFromPageStreamer = (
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

export const openBookInPage = async (
  bookKey: string,
): Promise<Book & PdfEnhancerBook> => {
  const response = await webStreamer.fetchManifest({
    key: bookKey,
    baseUrl: getBookResourcesBaseUrl(bookKey),
  })

  if (response.status >= 400) {
    throw response
  }

  const manifest: Manifest = await response.json()

  if (isPdfBook(bookKey)) {
    return {
      manifest,
      getArchiveForItem: () => webStreamer.accessArchive(bookKey),
    }
  }

  return {
    manifest,
    getResource: (item) => getBookResourceFromPageStreamer(bookKey, item),
  }
}

export const openBookThroughServiceWorker = async (
  bookKey: string,
): Promise<Book> => {
  const response = await fetch(`${getBookResourcesBaseUrl(bookKey)}manifest`, {
    mode: `no-cors`,
  })
  const manifest: Manifest = await response.json()

  return { manifest }
}

export const useStreamBookInPage = () => {
  const [, setSearchParams] = useSearchParams()

  return useCallback(() => {
    setSearchParams(
      (searchParams) => {
        searchParams.set(CLIENT_STREAMING_SEARCH_PARAMETER, ``)

        return searchParams
      },
      { replace: true },
    )
  }, [setSearchParams])
}
