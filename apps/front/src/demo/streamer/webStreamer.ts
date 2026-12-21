import { streamerHooks } from "@prose-reader/cbz"
import { createArchiveFromPdf } from "@prose-reader/enhancer-pdf"
import { Streamer } from "@prose-reader/streamer"
import * as pdfjsLib from "pdfjs-dist"
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url"
import {
  createArchiveFromBookFile,
  getBookFileFromKey,
  hasExtension,
} from "./utils.shared"

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  pdfWorkerUrl,
  import.meta.url,
).toString()

/**
 * Where pdf.js loads its JBIG2, CCITT fax and JPEG 2000 decoders from, which
 * `vite.config.ts` copies from `pdfjs-dist/wasm`. Scanned PDFs need them.
 */
const pdfjsWasmUrl = new URL(
  `${import.meta.env.BASE_URL}pdfjs-dist/wasm/`,
  window.location.origin,
).href

export const webStreamer = new Streamer({
  hooks: {
    manifest: streamerHooks.manifest,
    resource: streamerHooks.resource,
  },
  getArchive: async (key: string) => {
    const bookFile = await getBookFileFromKey(key)

    if (hasExtension(bookFile.url, `.pdf`)) {
      return createArchiveFromPdf(
        pdfjsLib.getDocument({
          data: new Uint8Array(await bookFile.blob.arrayBuffer()),
          wasmUrl: pdfjsWasmUrl,
        }),
        bookFile.filename,
      )
    }

    return createArchiveFromBookFile(bookFile)
  },
})
