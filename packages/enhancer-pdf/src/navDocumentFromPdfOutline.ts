import { escapeXmlAttributeValue, escapeXmlText } from "@prose-reader/shared"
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

type TocEntry = {
  label: string
  pageIndex: number | undefined
  children: TocEntry[]
}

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
 * XML 1.0 allows no control character but tab and line breaks, and a PDF
 * outline title can hold any. One of them would make the nav document
 * invalid XML, which a strict parser rejects.
 */
const removeCharactersXmlCannotHold = (text: string) =>
  // biome-ignore lint/suspicious/noControlCharactersInRegex: these are the characters to remove
  text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, ``)

/**
 * The label of an outline entry in the nav document, with its white space
 * normalized, which is how EPUB reads a label.
 */
const toTocLabel = (outlineTitle: string) =>
  removeCharactersXmlCannotHold(outlineTitle).replace(/\s+/g, ` `).trim()

/**
 * The outline as table of contents entries. An entry that leads to no page
 * stays as the heading of its children, and goes when it has none. EPUB
 * requires a label on each entry, so an untitled entry gives its place to its
 * children.
 *
 * @see https://www.w3.org/TR/epub-33/#sec-nav-def-model
 */
const resolveTocEntries = async (
  pdfDocument: PDFDocumentProxy,
  outlineEntries: PdfOutlineEntry[],
): Promise<TocEntry[]> => {
  const tocEntriesOfOutlineEntries = await Promise.all(
    outlineEntries.map(async (outlineEntry): Promise<TocEntry[]> => {
      const label = toTocLabel(outlineEntry.title)
      const children = await resolveTocEntries(pdfDocument, outlineEntry.items)

      if (label === ``) return children

      const pageIndex = await resolveOutlineEntryPageIndex(
        pdfDocument,
        outlineEntry.dest,
      )

      if (pageIndex === undefined && children.length === 0) return []

      return [{ label, pageIndex, children }]
    }),
  )

  return tocEntriesOfOutlineEntries.flat()
}

const renderTocListItem = (
  tocEntry: TocEntry,
  getPageHref: (pageIndex: number) => string,
): string => {
  const escapedLabel = escapeXmlText(tocEntry.label)
  const heading =
    tocEntry.pageIndex === undefined
      ? `<span>${escapedLabel}</span>`
      : `<a href="${escapeXmlAttributeValue(getPageHref(tocEntry.pageIndex))}">${escapedLabel}</a>`
  const childList =
    tocEntry.children.length > 0
      ? `<ol>${tocEntry.children.map((child) => renderTocListItem(child, getPageHref)).join(``)}</ol>`
      : ``

  return `<li>${heading}${childList}</li>`
}

/**
 * An EPUB navigation document whose table of contents is the outline of the
 * PDF, or `undefined` when the PDF has no outline entry that leads to a page.
 *
 * A broken outline gives no table of contents. It does not keep the book from
 * opening.
 *
 * @see https://www.w3.org/TR/epub-33/#sec-nav
 */
export const createNavDocumentFromPdfOutline = async (
  pdfDocument: PDFDocumentProxy,
  getPageHref: (pageIndex: number) => string,
): Promise<string | undefined> => {
  const outlineEntries: PdfOutlineEntry[] | null = await pdfDocument
    .getOutline()
    .catch(() => null)
  const tocEntries = await resolveTocEntries(pdfDocument, outlineEntries ?? [])

  if (tocEntries.length === 0) return undefined

  return `<?xml version="1.0" encoding="UTF-8"?>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops">
  <head><title>Table of contents</title></head>
  <body>
    <nav epub:type="toc">
      <ol>${tocEntries.map((tocEntry) => renderTocListItem(tocEntry, getPageHref)).join(``)}</ol>
    </nav>
  </body>
</html>`
}
