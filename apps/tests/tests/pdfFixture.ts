import { createArchiveFromPdf } from "@prose-reader/enhancer-pdf"
import * as pdfjsLib from "pdfjs-dist"
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url"

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  pdfWorkerUrl,
  import.meta.url,
).toString()

/**
 * Where pdf.js loads its JBIG2, CCITT fax and JPEG 2000 decoders from, which
 * `vite.config.ts` copies from `pdfjs-dist/wasm`.
 */
const pdfjsWasmUrl = new URL(
  `${import.meta.env.BASE_URL}pdfjs-dist/wasm/`,
  window.location.origin,
).href

/**
 * The archive of a PDF of `public/epubs`, opened as an app opens one: pdf.js
 * loads the document with its image decoders.
 */
export const openPdfFixtureArchive = async (fileName: string) => {
  const pdfResponse = await fetch(`/epubs/${encodeURIComponent(fileName)}`)

  return createArchiveFromPdf(
    pdfjsLib.getDocument({
      data: new Uint8Array(await pdfResponse.arrayBuffer()),
      wasmUrl: pdfjsWasmUrl,
    }),
    fileName,
  )
}
