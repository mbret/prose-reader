import { useQuery } from "@tanstack/react-query"
import { useSearchParams } from "react-router"
import { useServiceWorkerReady } from "../useServiceWorkerReady"
import {
  isBookStreamedInPage,
  openBookInPage,
  openBookThroughServiceWorker,
} from "./streaming"

export const useDemoBook = (bookKey: string) => {
  const [searchParams] = useSearchParams()
  const serviceWorkerReady = useServiceWorkerReady()
  const isStreamedInPage = isBookStreamedInPage(bookKey, searchParams)

  const { data: book, error } = useQuery({
    queryKey: ["book", bookKey, isStreamedInPage],
    retry: false,
    enabled: isStreamedInPage || serviceWorkerReady,
    queryFn: () =>
      isStreamedInPage
        ? openBookInPage(bookKey)
        : openBookThroughServiceWorker(bookKey),
    refetchOnMount: false,
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
  })

  return {
    book,
    error,
    waitsForServiceWorker: !isStreamedInPage && !serviceWorkerReady,
  }
}
