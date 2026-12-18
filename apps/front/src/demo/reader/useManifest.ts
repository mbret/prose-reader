import type { Manifest } from "@prose-reader/core"
import { useQuery } from "@tanstack/react-query"
import { webStreamer } from "../streamer/webStreamer"
import { useServiceWorkerReady } from "../useServiceWorkerReady"
import { getBookResourcesBaseUrl } from "./streaming"

export const useManifest = (bookKey: string, isClientStreamed: boolean) => {
  const serviceWorkerReady = useServiceWorkerReady()

  return useQuery({
    queryKey: ["manifest", bookKey, isClientStreamed],
    retry: false,
    enabled: isClientStreamed || serviceWorkerReady,
    queryFn: async () => {
      if (isClientStreamed) {
        const response = await webStreamer.fetchManifest({
          key: bookKey,
          baseUrl: getBookResourcesBaseUrl(bookKey),
        })

        if (response.status >= 400) {
          throw response
        }

        const bookManifest: Manifest = await response.json()

        return bookManifest
      }

      const response = await fetch(
        `${getBookResourcesBaseUrl(bookKey)}manifest`,
        {
          mode: `no-cors`,
        },
      )
      const bookManifest: Manifest = await response.json()

      return bookManifest
    },
    refetchOnMount: false,
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
  })
}
