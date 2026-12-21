import type { ArchiveTocItem } from "@prose-reader/archive-reader"
import type { PDFDocumentProxy } from "pdfjs-dist"

/**
 * The part of a pdf.js outline entry the table of contents reads. pdf.js
 * types the children of an entry as `any`.
 */
type PdfOutlineEntry = {
  title: string
  dest: string | unknown[] | null
  items: PdfOutlineEntry[]
}

type PdfPageReference = Parameters<PDFDocumentProxy["getPageIndex"]>[0]

const isPdfPageReference = (value: unknown): value is PdfPageReference =>
  typeof value === `object` &&
  value !== null &&
  `num` in value &&
  `gen` in value

/**
 * The index of the page an outline entry leads to, resolved as the pdf.js
 * viewer resolves it: a named destination is looked up first, then the first
 * element of the explicit destination is a page reference or a page index.
 * An entry that links to a URL, or whose destination is missing or broken,
 * leads to no page.
 */
const resolveOutlineEntryPageIndex = async (
  pdfDocument: PDFDocumentProxy,
  destination: PdfOutlineEntry["dest"],
): Promise<number | undefined> => {
  try {
    const explicitDestination =
      typeof destination === `string`
        ? await pdfDocument.getDestination(destination)
        : destination
    const [pageTarget] = explicitDestination ?? []
    const pageIndex = isPdfPageReference(pageTarget)
      ? await pdfDocument.getPageIndex(pageTarget)
      : pageTarget

    return typeof pageIndex === `number` &&
      Number.isInteger(pageIndex) &&
      pageIndex >= 0 &&
      pageIndex < pdfDocument.numPages
      ? pageIndex
      : undefined
  } catch {
    return undefined
  }
}

/**
 * The label of an outline entry, with its white space normalized, which is
 * how EPUB reads a label. A PDF outline title can hold any control
 * character, which shows as nothing or as a box.
 */
const toTocLabel = (outlineTitle: string) =>
  outlineTitle
    // biome-ignore lint/suspicious/noControlCharactersInRegex: these are the characters to remove
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, ``)
    .replace(/\s+/g, ` `)
    .trim()

/**
 * The outline as table of contents entries. An entry that leads to no page
 * stays as the heading of its children, and goes when it has none. EPUB
 * requires a label on each entry, so an untitled entry gives its place to its
 * children.
 *
 * @see https://www.w3.org/TR/epub-33/#sec-nav-def-model
 */
const resolveTocItems = async (
  pdfDocument: PDFDocumentProxy,
  outlineEntries: PdfOutlineEntry[],
  toPageRecordUri: (pageIndex: number) => string,
): Promise<ArchiveTocItem[]> => {
  const tocItemsOfOutlineEntries = await Promise.all(
    outlineEntries.map(async (outlineEntry): Promise<ArchiveTocItem[]> => {
      const title = toTocLabel(outlineEntry.title)
      const contents = await resolveTocItems(
        pdfDocument,
        outlineEntry.items,
        toPageRecordUri,
      )

      if (title === ``) return contents

      const pageIndex = await resolveOutlineEntryPageIndex(
        pdfDocument,
        outlineEntry.dest,
      )

      if (pageIndex === undefined && contents.length === 0) return []

      // a page record uri needs no escaping to be a reference
      const pageRecordUri =
        pageIndex === undefined ? `` : toPageRecordUri(pageIndex)

      return [
        {
          title,
          path: pageRecordUri,
          containerHref: pageRecordUri,
          contents,
        },
      ]
    }),
  )

  return tocItemsOfOutlineEntries.flat()
}

/**
 * The table of contents that the outline of the PDF gives, empty when no
 * outline entry leads to a page.
 *
 * A broken outline gives no table of contents. It does not keep the book from
 * opening.
 */
export const tocFromPdfOutline = async (
  pdfDocument: PDFDocumentProxy,
  toPageRecordUri: (pageIndex: number) => string,
): Promise<ArchiveTocItem[]> => {
  const outlineEntries: PdfOutlineEntry[] | null = await pdfDocument
    .getOutline()
    .catch(() => null)

  return resolveTocItems(pdfDocument, outlineEntries ?? [], toPageRecordUri)
}
