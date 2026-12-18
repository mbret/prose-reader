import { createArchiveFromText } from "@prose-reader/archive-reader"
import { createArchiveFromZipJs } from "@prose-reader/archive-reader/archives/createArchiveFromZipJs"
import { streamerHooks } from "@prose-reader/cbz"
import { ServiceWorkerStreamer } from "@prose-reader/streamer"
import { BlobReader, ZipReader } from "@zip.js/zip.js"
import { STREAMER_URL_PREFIX } from "../constants.shared"
import { getBlobFromKey, getStreamerBaseUrl } from "./utils.shared"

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
  getArchive: async (key) => {
    const { blob, url, filename } = await getBlobFromKey(key)

    if (url.endsWith(`.txt`)) {
      return await createArchiveFromText(blob, {
        mimeType: blob.type || "text/plain",
      })
    }

    return await createArchiveFromZipJs(new ZipReader(new BlobReader(blob)), {
      orderByAlpha: true,
      name: filename,
      encodingFormat: blob.type || undefined,
    })
  },
})
