import {
  QueryCache,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query"
import { memo, useEffect } from "react"
import { Route, Routes } from "react-router"
import { DEMO_BASE_PATH } from "../constants"
import { Toaster } from "./components/ui/toaster"
import { ReaderScreen } from "./reader/ReaderScreen"
import { useRegisterServiceWorker } from "./serviceWorker/useRegisterServiceWorker"

const queryClient = new QueryClient({
  queryCache: new QueryCache({
    onError: (error) => console.error(error),
  }),
})

/**
 * A reader address without a book opens the demo's page, which is a page of
 * its own, not a route of the reader.
 */
const OpenDemoPage = () => {
  useEffect(() => {
    window.location.replace(DEMO_BASE_PATH)
  }, [])

  return null
}

/**
 * Every path is relative to `DEMO_READER_PATH`, the router's basename. Its
 * last segment names the book.
 */
export const DemoRoutes = memo(() => {
  useRegisterServiceWorker()

  return (
    <QueryClientProvider client={queryClient}>
      <Routes>
        <Route path=":url" element={<ReaderScreen />} />
        <Route path="*" element={<OpenDemoPage />} />
      </Routes>
      <Toaster />
    </QueryClientProvider>
  )
})
