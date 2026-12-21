import {
  type ArchiveTocItem,
  resolveArchive,
  resolveArchiveToc,
} from "@prose-reader/archive-reader"
import { getDocument } from "pdfjs-dist"
import { describe, expect, it, vi } from "vitest"
import { createArchiveFromPdf, isPdfJsArchive } from "./createArchiveFromPdf.ts"

type PdfPageReference = { num: number; gen: number }

type PdfOutlineEntry = {
  title: string
  dest: string | unknown[] | null
  url?: string
  items: PdfOutlineEntry[]
}

/**
 * A twelve-page document whose page `N` has the reference `{ num: 100 + N }`,
 * with the named destinations and the outline a test gives it.
 */
const createPdfDocument = ({
  outline,
  namedDestinations = {},
}: {
  outline: () => Promise<PdfOutlineEntry[] | null>
  namedDestinations?: Record<string, unknown[]>
}) => ({
  numPages: 12,
  getPage: () => new Promise<never>(() => undefined),
  getOutline: outline,
  getDestination: async (name: string) => namedDestinations[name] ?? null,
  getPageIndex: async ({ num }: PdfPageReference) => {
    if (num < 100 || num >= 112) throw new Error(`Invalid page reference`)

    return num - 100
  },
})

const pageReference = (pageIndex: number): PdfPageReference => ({
  num: 100 + pageIndex,
  gen: 0,
})

const outlineEntry = (
  title: string,
  dest: PdfOutlineEntry["dest"],
  items: PdfOutlineEntry[] = [],
): PdfOutlineEntry => ({ title, dest, items })

const pdfjs = vi.hoisted(() => ({
  loadDocument: (): Promise<unknown> => Promise.reject(new Error(`no pdf`)),
  destroyLoadingTask: vi.fn(() => Promise.resolve()),
}))

vi.mock("pdfjs-dist", () => ({
  getDocument: () => ({
    promise: pdfjs.loadDocument(),
    destroy: pdfjs.destroyLoadingTask,
  }),
}))

const openPdfArchive = (pdfDocument: unknown) => {
  pdfjs.loadDocument = () => Promise.resolve(pdfDocument)

  return createArchiveFromPdf(
    getDocument({ data: new Uint8Array() }),
    `book.pdf`,
  )
}

const tocItem = (
  title: string,
  containerHref: string,
  contents: ArchiveTocItem[] = [],
): ArchiveTocItem => ({ title, path: containerHref, containerHref, contents })

describe(`createArchiveFromPdf`, () => {
  it(`gives the book its pages in order, pre-paginated, each with an id that stays the same`, async () => {
    const { readingOrder, metadata } = await resolveArchive(
      await openPdfArchive(createPdfDocument({ outline: async () => null })),
    )

    expect(
      readingOrder.map(({ uri, id, renditionLayout }) => ({
        uri,
        id,
        renditionLayout,
      })),
    ).toEqual(
      Array.from({ length: 12 }, (_, pageIndex) => ({
        uri: `${pageIndex}.pdf`,
        id: `page-${pageIndex}`,
        renditionLayout: `pre-paginated`,
      })),
    )
    expect(metadata.renditionLayout).toBe(`pre-paginated`)
  })

  it(`gives the book the outline of the PDF as its table of contents`, async () => {
    const archive = await openPdfArchive(
      createPdfDocument({
        outline: async () => [
          outlineEntry(
            `Part one & <its \u0001start>`,
            [pageReference(0)],
            [
              outlineEntry(`Lesson 1`, [pageReference(1), { name: `XYZ` }]),
              outlineEntry(`Lesson 2`, `lesson-2`),
            ],
          ),
          outlineEntry(`Part two`, null, [
            outlineEntry(`Lesson 3`, [7, { name: `Fit` }]),
          ]),
        ],
        namedDestinations: { "lesson-2": [pageReference(4)] },
      }),
    )

    expect(await resolveArchiveToc(archive)).toEqual([
      tocItem(`Part one & <its start>`, `0.pdf`, [
        tocItem(`Lesson 1`, `1.pdf`),
        tocItem(`Lesson 2`, `4.pdf`),
      ]),
      tocItem(`Part two`, ``, [tocItem(`Lesson 3`, `7.pdf`)]),
    ])
  })

  it(`leaves out the outline entries that lead to no page`, async () => {
    const archive = await openPdfArchive(
      createPdfDocument({
        outline: async () => [
          { ...outlineEntry(`Website`, null), url: `https://example.com` },
          outlineEntry(`Missing destination`, `nowhere`),
          outlineEntry(`Broken reference`, [{ num: 3, gen: 0 }]),
          outlineEntry(`Past the last page`, [12]),
          outlineEntry(`Heading of nothing`, null, [
            outlineEntry(`Missing destination`, `nowhere`),
          ]),
          outlineEntry(`Lesson 1`, [pageReference(2)]),
        ],
      }),
    )

    expect(await resolveArchiveToc(archive)).toEqual([
      tocItem(`Lesson 1`, `2.pdf`),
    ])
  })

  it(`gives each untitled outline entry's place to its children, as EPUB requires a label on each entry`, async () => {
    const archive = await openPdfArchive(
      createPdfDocument({
        outline: async () => [
          outlineEntry(
            ``,
            [pageReference(0)],
            [outlineEntry(`Lesson 1`, [pageReference(1)])],
          ),
          outlineEntry(` \n\u0001 `, [pageReference(3)]),
          outlineEntry(`  Lesson\n  2 `, [pageReference(4)]),
        ],
      }),
    )

    expect(await resolveArchiveToc(archive)).toEqual([
      tocItem(`Lesson 1`, `1.pdf`),
      tocItem(`Lesson 2`, `4.pdf`),
    ])
  })

  it(`gives a PDF without an outline no table of contents entry`, async () => {
    const archive = await openPdfArchive(
      createPdfDocument({ outline: async () => null }),
    )

    expect(await resolveArchiveToc(archive)).toEqual([])
  })

  it(`opens a PDF whose outline is unreadable, with no table of contents entry`, async () => {
    const archive = await openPdfArchive(
      createPdfDocument({
        outline: () => Promise.reject(new Error(`broken outline`)),
      }),
    )

    expect(await resolveArchiveToc(archive)).toEqual([])
  })

  it(`gives each page record its own page of the PDF, and no page to another uri`, async () => {
    const archive = await openPdfArchive({
      ...createPdfDocument({
        outline: async () => [outlineEntry(`Lesson 1`, [pageReference(0)])],
      }),
      getPage: async (pageNumber: number) => ({ pageNumber }),
    })

    if (!isPdfJsArchive(archive)) throw new Error(`No pdf.js archive`)

    const pageNumberByRecordUri = Object.fromEntries(
      await Promise.all(
        [...archive.records.map(({ uri }) => uri), `12.pdf`].map(
          async (uri) => [
            uri,
            await archive.getPageByRecordUri(uri).then(
              ({ pageNumber }) => pageNumber,
              () => undefined,
            ),
          ],
        ),
      ),
    )

    expect(pageNumberByRecordUri).toStrictEqual({
      "12.pdf": undefined,
      ...Object.fromEntries(
        Array.from({ length: 12 }, (_, pageIndex) => [
          `${pageIndex}.pdf`,
          pageIndex + 1,
        ]),
      ),
    })
  })

  it(`destroys the pdf.js loading task, and its worker, when the archive closes`, async () => {
    pdfjs.destroyLoadingTask.mockClear()
    const archive = await openPdfArchive(
      createPdfDocument({ outline: async () => null }),
    )

    expect(pdfjs.destroyLoadingTask).not.toHaveBeenCalled()

    await archive.close()

    expect(pdfjs.destroyLoadingTask).toHaveBeenCalledOnce()
  })

  it(`destroys the pdf.js loading task, and its worker, when its document fails to load`, async () => {
    pdfjs.destroyLoadingTask.mockClear()
    pdfjs.loadDocument = () => Promise.reject(new Error(`not a pdf`))

    await expect(
      createArchiveFromPdf(getDocument({ data: new Uint8Array() }), `book.pdf`),
    ).rejects.toThrow(`not a pdf`)

    expect(pdfjs.destroyLoadingTask).toHaveBeenCalledOnce()
  })
})
