import {
  type Archive,
  blobFileAccessors,
  createArchive,
} from "@prose-reader/archive-reader"
import type { PDFDocumentLoadingTask, PDFPageProxy } from "pdfjs-dist"
import { createNavDocumentFromPdfOutline } from "./navDocumentFromPdfOutline.ts"

type PdfJsArchive = Archive & {
  _symbol: symbol
  /**
   * The pdf.js page that a page record of the archive holds. It rejects for
   * a record that holds no page, such as the package document.
   */
  getPageByRecordUri: (recordUri: string) => Promise<PDFPageProxy>
}

const PDF_SYMBOL = Symbol(`pdfjs`)

const NAV_DOCUMENT_URI = `nav.xhtml`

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
 * The outline of the PDF becomes the table of contents of the book, through
 * an EPUB navigation document.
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
  const navDocument = await createNavDocumentFromPdfOutline(
    pdfDocument,
    toPageRecordUri,
  )

  const opfFileData = `
    <?xml version="1.0" encoding="UTF-8"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid">
      <metadata>
        <meta property="rendition:layout">pre-paginated</meta>
      </metadata>
      <manifest>
        ${navDocument === undefined ? `` : `<item id="nav" href="${NAV_DOCUMENT_URI}" media-type="application/xhtml+xml" properties="nav" />`}
        ${pageEntries.map(({ id, uri }) => `<item id="${id}" href="${uri}" />`).join(`\n`)}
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
      ...pageEntries.map(({ uri }) => ({
        dir: false,
        basename: uri,
        uri,
        size: 0,
        ...blobFileAccessors(async () => {
          throw new Error("Unable to get blob from pdf")
        }),
      })),
      ...(navDocument === undefined
        ? []
        : [
            {
              dir: false,
              basename: NAV_DOCUMENT_URI,
              uri: NAV_DOCUMENT_URI,
              size: 0,
              ...blobFileAccessors(async () => new Blob([navDocument])),
            },
          ]),
    ],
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
