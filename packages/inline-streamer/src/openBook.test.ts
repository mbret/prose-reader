// @vitest-environment happy-dom
import { createReader } from "@prose-reader/core"
import {
  BlobWriter,
  TextReader,
  Uint8ArrayReader,
  ZipReader,
  ZipWriter,
} from "@zip.js/zip.js"
import { afterEach, describe, expect, it, vi } from "vitest"
import { type OpenedBook, openBook } from "./openBook.ts"

const firstPageBytes = new Uint8Array([1, 2, 3])

const createComicFile = async () => {
  const zipWriter = new ZipWriter(new BlobWriter(`application/zip`))

  await zipWriter.add(`page-1.png`, new Uint8ArrayReader(firstPageBytes))
  await zipWriter.add(`page-2.png`, new Uint8ArrayReader(new Uint8Array([4])))

  return new File([await zipWriter.close()], `comic.cbz`)
}

const createEpubFile = async () => {
  const zipWriter = new ZipWriter(new BlobWriter(`application/epub+zip`))

  await zipWriter.add(`mimetype`, new TextReader(`application/epub+zip`))
  await zipWriter.add(
    `META-INF/container.xml`,
    new TextReader(`<?xml version="1.0"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`),
  )
  await zipWriter.add(
    `OEBPS/content.opf`,
    new TextReader(`<?xml version="1.0"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="id">inline-streamer-test</dc:identifier>
    <dc:title>Inline streamer</dc:title>
  </metadata>
  <manifest>
    <item id="chapter" href="chapter.xhtml" media-type="application/xhtml+xml"/>
  </manifest>
  <spine>
    <itemref idref="chapter"/>
  </spine>
</package>`),
  )
  await zipWriter.add(
    `OEBPS/chapter.xhtml`,
    new TextReader(
      `<html xmlns="http://www.w3.org/1999/xhtml"><body><p>Chapter</p></body></html>`,
    ),
  )

  return zipWriter.close()
}

const fetchResource = async (
  { getResource }: OpenedBook,
  item: OpenedBook["manifest"]["items"][number] | undefined,
) => {
  if (!item) throw new Error(`The manifest has no such item.`)

  return getResource(item)
}

describe(`openBook`, () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it(`opens a zip File for a reader and serves its resources`, async () => {
    const book = await openBook(await createComicFile())
    const reader = createReader({
      manifest: book.manifest,
      getResource: book.getResource,
    })

    expect(reader.context.manifest).toBe(book.manifest)
    expect(book.manifest.filename).toBe(`comic.cbz`)
    expect(book.manifest.spineItems.map((item) => item.containerUri)).toEqual([
      `page-1.png`,
      `page-2.png`,
    ])

    const firstPage = await fetchResource(book, book.manifest.items[0])

    expect(new Uint8Array(await firstPage.arrayBuffer())).toEqual(
      firstPageBytes,
    )

    reader.destroy()
    await book.close()
  })

  it(`fetches a url and names the book after the last segment of its path`, async () => {
    const fetchSpy = vi
      .spyOn(globalThis, `fetch`)
      .mockResolvedValue(new Response(await createEpubFile()))

    const book = await openBook(
      `https://example.com/books/My%20book.epub?version=2`,
    )

    expect(fetchSpy).toHaveBeenCalledWith(
      `https://example.com/books/My%20book.epub?version=2`,
      { signal: undefined },
    )
    expect(book.manifest.filename).toBe(`My book.epub`)
    expect(book.manifest.title).toBe(`Inline streamer`)

    const chapter = await fetchResource(book, book.manifest.spineItems[0])

    expect(await chapter.text()).toContain(`Chapter`)

    await book.close()
  })

  it(`opens a text file`, async () => {
    const book = await openBook(new File([`Once upon a time`], `story.txt`))

    expect(book.manifest.filename).toBe(`story.txt`)
    expect(book.manifest.spineItems).toHaveLength(1)

    const text = await fetchResource(book, book.manifest.spineItems[0])

    expect(await text.text()).toBe(`Once upon a time`)

    await book.close()
  })

  it(`stays open after a reader of it is destroyed, for the next reader, until it is closed`, async () => {
    const closeSpy = vi.spyOn(ZipReader.prototype, `close`)
    const book = await openBook(await createComicFile())
    const readerOptions = {
      manifest: book.manifest,
      getResource: book.getResource,
    }

    createReader(readerOptions).destroy()

    expect(closeSpy).not.toHaveBeenCalled()

    const nextReader = createReader(readerOptions)
    const firstPage = await fetchResource(book, book.manifest.items[0])

    expect(new Uint8Array(await firstPage.arrayBuffer())).toEqual(
      firstPageBytes,
    )

    nextReader.destroy()
    await book.close()

    expect(closeSpy).toHaveBeenCalledTimes(1)
  })

  it(`rejects a file that it cannot read, and names what to use instead`, async () => {
    const pdfFile = new File([`%PDF-1.7`], `book.pdf`, {
      type: `application/pdf`,
    })

    await expect(openBook(pdfFile)).rejects.toThrow(
      /could not read book\.pdf.*createArchiveFrom\*/,
    )
  })

  it(`rejects when the server does not serve the book`, async () => {
    vi.spyOn(globalThis, `fetch`).mockResolvedValue(
      new Response(null, { status: 404 }),
    )

    await expect(openBook(`/books/missing.epub`)).rejects.toThrow(
      `openBook could not fetch /books/missing.epub: the server answered 404.`,
    )
  })

  describe(`Given a signal`, () => {
    it(`cancels the fetch of a url`, async () => {
      vi.spyOn(globalThis, `fetch`).mockImplementation(
        (_url, init) =>
          new Promise((_resolve, reject) => {
            init?.signal?.addEventListener(`abort`, () =>
              reject(init.signal?.reason),
            )
          }),
      )
      const abortController = new AbortController()

      const opening = openBook(`/books/book.epub`, {
        signal: abortController.signal,
      })

      abortController.abort(new Error(`the user left`))

      await expect(opening).rejects.toThrow(`the user left`)
    })

    it(`closes the book when it is aborted after the book's file opened`, async () => {
      const abortController = new AbortController()
      const getEntries = ZipReader.prototype.getEntries
      vi.spyOn(ZipReader.prototype, `getEntries`).mockImplementation(
        async function (this: ZipReader<unknown>, options) {
          const entries = await getEntries.call(this, options)

          abortController.abort(new Error(`the user left`))

          return entries
        },
      )
      const closeSpy = vi.spyOn(ZipReader.prototype, `close`)

      await expect(
        openBook(await createComicFile(), { signal: abortController.signal }),
      ).rejects.toThrow(`the user left`)
      expect(closeSpy).toHaveBeenCalledTimes(1)
    })
  })
})
