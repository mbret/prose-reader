import {
  type Archive,
  blobFileAccessors,
  createArchive,
} from "@prose-reader/archive-reader"
import type { PDFDocumentLoadingTask, PDFDocumentProxy } from "pdfjs-dist"

type PdfJsArchive = Archive & {
  _symbol: symbol
  proxyDocument: PDFDocumentProxy
}

const PDF_SYMBOL = Symbol(`pdfjs`)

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

  const pages = Array.from({ length: pdfDocument.numPages })
  const pageEntries = pages.map((_, index) => ({
    id: `page-${index}`,
    resourcePath: `${index}.pdf`,
  }))

  const opfFileData = `
    <?xml version="1.0" encoding="UTF-8"?><package xmlns="http://www.idpf.org/2007/opf" version="2.0" unique-identifier="bookid">
      <metadata>
        <meta property="rendition:layout">pre-paginated</meta>
      </metadata>
      <manifest>
        ${pageEntries.map(({ id, resourcePath }) => `<item id="${id}" href="${resourcePath}" />`).join(`\n`)}
      </manifest>
      <spine>
        ${pageEntries.map(({ id }) => `<itemref idref="${id}" />`).join(`\n`)}
      </spine>
    </package>
  `

  const opfFile: Archive[`records`][number] = {
    dir: false,
    basename: `content.opf`,
    uri: `content.opf`,
    size: 0,
    ...blobFileAccessors(async () => new Blob([opfFileData])),
  }

  const archive = createArchive({
    filename,
    encodingFormat: "application/pdf",
    records: [
      opfFile,
      ...pages.map((_, index) => ({
        dir: false,
        basename: `${index}.pdf`,
        uri: `${index}.pdf`,
        size: 0,
        ...blobFileAccessors(async () => {
          throw new Error("Unable to get blob from pdf")
        }),
      })),
    ],
    close: () => loadingTask.destroy(),
  })

  const pdfArchive: PdfJsArchive = {
    ...archive,
    proxyDocument: pdfDocument,
    _symbol: PDF_SYMBOL,
  }

  return pdfArchive
}
