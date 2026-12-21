/* @vitest-environment happy-dom */

import type { Archive } from "@prose-reader/archive-reader"
import { createReader, type Manifest } from "@prose-reader/core"
import { getDocument } from "pdfjs-dist"
import { Observable, type Subscriber } from "rxjs"
import { describe, expect, it, onTestFinished, vi } from "vitest"
import { createArchiveFromPdf } from "./createArchiveFromPdf.ts"
import { pdfEnhancer } from "./pdfEnhancer.ts"

/**
 * The mocked pdf.js opens a one-page document with no outline, whose page
 * never arrives, so a page read stays in progress until the reader is
 * destroyed.
 */
const pdfjs = vi.hoisted(() => ({
  document: {
    numPages: 1,
    getPage: () => new Promise<never>(() => undefined),
    getOutline: () => Promise.resolve(null),
  },
}))

vi.mock("pdfjs-dist", () => ({
  getDocument: () => ({
    promise: Promise.resolve(pdfjs.document),
    destroy: () => Promise.resolve(),
  }),
  RenderingCancelledException: class RenderingCancelledException extends Error {},
  TextLayer: class TextLayer {},
}))

const pageItem: Manifest["items"][number] = {
  id: `page-0`,
  href: `http://localhost/0.pdf`,
  mediaType: `application/pdf`,
}

const pdfManifest: Manifest = {
  filename: `book.pdf`,
  mediaType: `application/pdf`,
  title: `book`,
  renditionLayout: `pre-paginated`,
  renditionSpread: undefined,
  readingDirection: `ltr`,
  spineItems: [{ ...pageItem, index: 0, containerUri: `0.pdf` }],
  items: [pageItem],
}

const createPdfArchive = () =>
  createArchiveFromPdf(getDocument({ data: new Uint8Array() }), `book.pdf`)

/**
 * A reader whose `getArchiveForItem` records each hold on the archive and its
 * release, and answers each hold with `answerHold`.
 */
const createReaderRecordingArchiveHolds = (
  answerHold: (subscriber: Subscriber<Archive>) => void,
) => {
  const archiveHolds: string[] = []
  const getArchiveForItem = vi.fn(
    () =>
      new Observable<Archive>((subscriber) => {
        archiveHolds.push(`hold`)
        answerHold(subscriber)

        return function recordRelease() {
          archiveHolds.push(`release`)
        }
      }),
  )
  const reader = pdfEnhancer(createReader)({
    pdf: { pdfjsViewerInlineCss: `` },
  })

  reader.load({ manifest: pdfManifest, getArchiveForItem })

  return { reader, archiveHolds, getArchiveForItem }
}

describe(`pdfEnhancer`, () => {
  it(`holds the archive of a page from its first read until the reader is destroyed`, async () => {
    const archive = await createPdfArchive()
    const firstHold = Promise.withResolvers<void>()
    const { reader, archiveHolds, getArchiveForItem } =
      createReaderRecordingArchiveHolds(
        function answerWithTheArchive(subscriber) {
          firstHold.resolve()
          subscriber.next(archive)
        },
      )
    const container = document.createElement(`div`)

    vi.spyOn(HTMLElement.prototype, `clientWidth`, `get`).mockReturnValue(100)
    vi.spyOn(HTMLElement.prototype, `clientHeight`, `get`).mockReturnValue(200)
    document.body.appendChild(container)
    onTestFinished(() => {
      container.remove()
      vi.restoreAllMocks()
    })

    expect(getArchiveForItem).not.toHaveBeenCalled()

    reader.mount(container)

    await firstHold.promise

    expect(archiveHolds).toEqual([`hold`])

    reader.destroy()

    expect(archiveHolds).toEqual([`hold`, `release`])
  })

  it(`asks for no archive for a page read after the reader is destroyed`, async () => {
    const archive = await createPdfArchive()
    const { reader, getArchiveForItem } = createReaderRecordingArchiveHolds(
      function answerWithTheArchive(subscriber) {
        subscriber.next(archive)
      },
    )

    reader.destroy()
    reader.renderHeadless(0).subscribe()

    expect(getArchiveForItem).not.toHaveBeenCalled()
  })

  it(`releases a hold whose archive fails, and holds again on the next read`, async () => {
    const archive = await createPdfArchive()
    const archiveAnswers = [
      function failToOpen(subscriber: Subscriber<Archive>) {
        subscriber.error(new Error(`archive unavailable`))
      },
      function answerWithTheArchive(subscriber: Subscriber<Archive>) {
        subscriber.next(archive)
      },
    ]
    const { reader, archiveHolds } = createReaderRecordingArchiveHolds(
      function answerWithTheNextAnswer(subscriber) {
        archiveAnswers.shift()?.(subscriber)
      },
    )

    vi.spyOn(console, `error`).mockImplementation(() => undefined)
    onTestFinished(() => {
      vi.restoreAllMocks()
    })

    reader.renderHeadless(0).subscribe()

    expect(archiveHolds).toEqual([`hold`, `release`])

    reader.renderHeadless(0).subscribe()

    expect(archiveHolds).toEqual([`hold`, `release`, `hold`])

    reader.destroy()

    expect(archiveHolds).toEqual([`hold`, `release`, `hold`, `release`])
  })

  it(`reads a page of the next book from the archive of that book, and releases the archive of the previous book`, async () => {
    const archive = await createPdfArchive()
    const holdsByBook: Record<string, string[]> = { first: [], next: [] }
    const createArchiveGetterRecordingHolds = (bookName: string) => () =>
      new Observable<Archive>((subscriber) => {
        holdsByBook[bookName]?.push(`hold`)
        subscriber.next(archive)

        return function recordRelease() {
          holdsByBook[bookName]?.push(`release`)
        }
      })
    const reader = pdfEnhancer(createReader)({
      pdf: { pdfjsViewerInlineCss: `` },
    })

    reader.load({
      manifest: pdfManifest,
      getArchiveForItem: createArchiveGetterRecordingHolds(`first`),
    })
    reader.renderHeadless(0).subscribe()
    reader.load({
      manifest: { ...pdfManifest, title: `next book` },
      getArchiveForItem: createArchiveGetterRecordingHolds(`next`),
    })

    expect(holdsByBook).toEqual({ first: [`hold`, `release`], next: [] })

    reader.renderHeadless(0).subscribe()

    expect(holdsByBook).toEqual({
      first: [`hold`, `release`],
      next: [`hold`],
    })

    reader.destroy()

    expect(holdsByBook.next).toEqual([`hold`, `release`])
  })

  it(`fails to load a pdf item of a book without getArchiveForItem, and says why`, async () => {
    const container = document.createElement(`div`)

    vi.spyOn(HTMLElement.prototype, `clientWidth`, `get`).mockReturnValue(100)
    vi.spyOn(HTMLElement.prototype, `clientHeight`, `get`).mockReturnValue(200)
    document.body.appendChild(container)
    onTestFinished(() => {
      container.remove()
      vi.restoreAllMocks()
    })

    const reader = pdfEnhancer(createReader)({
      pdf: { pdfjsViewerInlineCss: `` },
    })

    onTestFinished(() => reader.destroy())
    reader.load({ manifest: pdfManifest })
    reader.mount(container)

    await vi.waitFor(() =>
      expect(
        reader.book?.spineItemsManager.get(0)?.value.loadError,
      ).toBeDefined(),
    )

    expect(
      String(reader.book?.spineItemsManager.get(0)?.value.loadError),
    ).toContain(
      `The book has no getArchiveForItem to read the pdf of item page-0`,
    )
  })
})
