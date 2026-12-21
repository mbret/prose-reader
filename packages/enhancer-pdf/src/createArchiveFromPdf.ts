import {
  type Archive,
  blobFileAccessors,
  createArchive,
} from "@prose-reader/archive-reader"
import type { PDFDocumentLoadingTask, PDFPageProxy } from "pdfjs-dist"
import { tocFromPdfOutline } from "./tocFromPdfOutline.ts"

type PdfJsArchive = Archive & {
  _symbol: symbol
  /**
   * The pdf.js page that a page record of the archive holds. It rejects for
   * a uri that names no page record.
   */
  getPageByRecordUri: (recordUri: string) => Promise<PDFPageProxy>
}

const PDF_SYMBOL = Symbol(`pdfjs`)

const toPageRecordUri = (pageIndex: number) => `${pageIndex}.pdf`

export const isPdfJsArchive = (archive: Archive): archive is PdfJsArchive =>
  "_symbol" in archive && archive._symbol === PDF_SYMBOL

/**
 * Opens the document of a pdf.js loading task as an archive, one record per
 * page.
 *
 * The app starts the task with `getDocument` from `pdfjs-dist`, so it sets
 * every pdf.js option. A scanned PDF needs `wasmUrl`: pdf.js decodes JBIG2,
 * CCITT fax and JPEG 2000 images only with the decoders it loads from there.
 *
 * The archive gives its structure: the pages in order, pre-paginated, and
 * the outline of the PDF as the table of contents.
 *
 * The archive owns the task: closing the archive destroys it, and the worker
 * pdf.js started for it. A task whose document fails to load is destroyed
 * before the error reaches the caller.
 */
export const createArchiveFromPdf = async (
  loadingTask: PDFDocumentLoadingTask,
  filename: string,
): Promise<Archive> => {
  const pdfDocument = await loadingTask.promise.catch(
    async (error: unknown) => {
      await loadingTask.destroy()

      throw error
    },
  )

  const pageEntries = Array.from(
    { length: pdfDocument.numPages },
    (_, pageIndex) => ({
      id: `page-${pageIndex}`,
      uri: toPageRecordUri(pageIndex),
      pageNumber: pageIndex + 1,
    }),
  )
  const pageNumberByRecordUri = new Map(
    pageEntries.map(({ uri, pageNumber }) => [uri, pageNumber]),
  )
  const toc = await tocFromPdfOutline(pdfDocument, toPageRecordUri)

  const archive = createArchive({
    filename,
    encodingFormat: "application/pdf",
    records: pageEntries.map(({ uri }) => ({
      dir: false,
      basename: uri,
      uri,
      size: 0,
      ...blobFileAccessors(async () => {
        throw new Error("Unable to get blob from pdf")
      }),
    })),
    structure: {
      readingOrder: pageEntries.map(({ uri, id }) => ({ uri, id })),
      renditionLayout: `pre-paginated`,
      toc,
    },
    close: () => loadingTask.destroy(),
  })

  const pdfArchive: PdfJsArchive = {
    ...archive,
    getPageByRecordUri: (recordUri) => {
      const pageNumber = pageNumberByRecordUri.get(recordUri)

      if (pageNumber === undefined) {
        return Promise.reject(
          new Error(`The record ${recordUri} holds no page of the PDF`),
        )
      }

      return pdfDocument.getPage(pageNumber)
    },
    _symbol: PDF_SYMBOL,
  }

  return pdfArchive
}
