import type { Manifest } from "@prose-reader/core"
import { getDocument } from "pdfjs-dist"
import { createArchiveFromPdf } from "../createArchiveFromPdf.ts"

const pageItem: Manifest["items"][number] = {
  id: `page-0`,
  href: `http://localhost/0.pdf`,
  mediaType: `application/pdf`,
}

export const onePagePdfManifest: Manifest = {
  filename: `book.pdf`,
  mediaType: `application/pdf`,
  title: `book`,
  renditionLayout: `pre-paginated`,
  renditionSpread: undefined,
  readingDirection: `ltr`,
  spineItems: [{ ...pageItem, index: 0, containerUri: `0.pdf` }],
  items: [pageItem],
}

/** The archive of the document that the `pdfjs-dist` mock of a test opens. */
export const createArchiveFromMockedPdf = () =>
  createArchiveFromPdf(getDocument({ data: new Uint8Array() }), `book.pdf`)
