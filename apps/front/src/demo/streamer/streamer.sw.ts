import { streamerHooks } from "@prose-reader/cbz"
import { ServiceWorkerStreamer } from "@prose-reader/streamer"
import { STREAMER_URL_PREFIX } from "../constants.shared"
import {
  createArchiveFromTextOrZipBookFile,
  getBookFileFromKey,
  getStreamerBaseUrl,
} from "./utils.shared"

export const swStreamer = new ServiceWorkerStreamer({
  cleanArchiveAfter: 5 * 60 * 1000,
  hooks: {
    manifest: streamerHooks.manifest,
    resource: streamerHooks.resource,
  },
  getUriInfo: (event) => {
    const url = new URL(event.request.url)

    if (!url.pathname.startsWith(`/${STREAMER_URL_PREFIX}`)) {
      return undefined
    }

    return { baseUrl: getStreamerBaseUrl(url) }
  },
  getArchive: async (key) =>
    createArchiveFromTextOrZipBookFile(await getBookFileFromKey(key)),
})
