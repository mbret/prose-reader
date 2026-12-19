// @vitest-environment happy-dom
import { type CreateReaderOptions, createReader } from "@prose-reader/core"
import {
  BlobWriter,
  TextReader,
  Uint8ArrayReader,
  ZipReader,
  ZipWriter,
} from "@zip.js/zip.js"
import { afterEach, describe, expect, it, vi } from "vitest"
import { streamerEnhancer } from "./streamerEnhancer.ts"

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
    <dc:identifier id="id">enhancer-streamer-test</dc:identifier>
    <dc:title>Streamer enhancer</dc:title>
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

/**
 * A comic of large pages that do not compress, so that a page read is its
 * size. zip.js reads up to 64 KB at the end of a zip to find its index, which
 * stays small beside a page.
 */
const largePageSize = 256 * 1024

const createLargeComicFile = async () => {
  const zipWriter = new ZipWriter(new BlobWriter(`application/zip`))

  for (const pageName of [`page-1.png`, `page-2.png`, `page-3.png`]) {
    const pageBytes = new Uint8Array(largePageSize)

    // getRandomValues fills at most 64 KB at a time
    for (let offset = 0; offset < largePageSize; offset += 65536) {
      crypto.getRandomValues(pageBytes.subarray(offset, offset + 65536))
    }

    await zipWriter.add(pageName, new Uint8ArrayReader(pageBytes))
  }

  return zipWriter.close()
}

type ServedRequest = {
  range: string | null
  status: number
  /** Whether the page stopped the download of a whole book. */
  isCancelled: boolean
}

/**
 * Serves `book` at every url, as a server that answers range requests or one
 * that ignores them, and counts the bytes of the book that it sends. While
 * `stalls.requests` is set, a request gets no answer until its signal aborts.
 */
const serveBook = (
  book: Blob,
  { answersRanges }: { answersRanges: boolean },
) => {
  const requests: ServedRequest[] = []
  const sent = { bytes: 0 }
  const stalls = { requests: false, stalledRequests: 0 }

  const fetchSpy = vi
    .spyOn(globalThis, `fetch`)
    .mockImplementation(async (_input, init) => {
      // as fetch does, a request whose signal aborted fails
      init?.signal?.throwIfAborted()

      if (stalls.requests) {
        stalls.stalledRequests += 1

        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener(`abort`, () =>
            reject(init.signal?.reason),
          )
        })
      }

      const range = new Headers(init?.headers).get(`Range`)
      const [, start, end] = range?.match(/^bytes=(\d+)-(\d+)$/) ?? []

      if (answersRanges && start !== undefined && end !== undefined) {
        const slice = book.slice(Number(start), Number(end) + 1)

        requests.push({ range, status: 206, isCancelled: false })
        sent.bytes += slice.size

        return new Response(slice, {
          status: 206,
          headers: {
            "Accept-Ranges": `bytes`,
            "Content-Length": String(slice.size),
            "Content-Range": `bytes ${start}-${Number(start) + slice.size - 1}/${book.size}`,
          },
        })
      }

      const servedRequest = { range, status: 200, isCancelled: false }

      requests.push(servedRequest)

      const bookBytes = new Uint8Array(await book.arrayBuffer())
      let offset = 0

      return new Response(
        new ReadableStream<Uint8Array>({
          pull(controller) {
            const chunk = bookBytes.subarray(offset, offset + 1024)

            offset += chunk.length
            sent.bytes += chunk.length

            if (chunk.length) controller.enqueue(chunk)
            else controller.close()
          },
          cancel() {
            servedRequest.isCancelled = true
          },
        }),
        { headers: { "Content-Length": String(book.size) } },
      )
    })

  return { fetchSpy, requests, sent, stalls }
}

/**
 * The core reader behind the enhancer, with the options the enhancer created
 * it with kept for the test to read.
 */
const createObservedReader = () => {
  const readerOptions: CreateReaderOptions[] = []
  const createBookReader = streamerEnhancer((options: CreateReaderOptions) => {
    readerOptions.push(options)

    return createReader(options)
  })

  const getCreatedReaderOptions = () => {
    const [options] = readerOptions

    if (!options) throw new Error(`The enhancer created no reader.`)

    return options
  }

  return { createBookReader, readerOptions, getCreatedReaderOptions }
}

const fetchResource = async (
  { getResource }: CreateReaderOptions,
  item: CreateReaderOptions["manifest"]["items"][number] | undefined,
) => {
  if (!item) throw new Error(`The manifest has no such item.`)

  const resource = await getResource?.(item)

  if (!(resource instanceof Response)) {
    throw new Error(`The enhancer served no Response.`)
  }

  return resource
}

describe(`streamerEnhancer`, () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it(`creates the reader of a zip File and serves its resources`, async () => {
    const { createBookReader, getCreatedReaderOptions } = createObservedReader()

    const reader = await createBookReader({ book: await createComicFile() })
    const { manifest } = getCreatedReaderOptions()

    expect(reader.context.manifest).toBe(manifest)
    expect(manifest.filename).toBe(`comic.cbz`)
    expect(manifest.spineItems.map((item) => item.containerUri)).toEqual([
      `page-1.png`,
      `page-2.png`,
    ])

    const firstPage = await fetchResource(
      getCreatedReaderOptions(),
      manifest.items[0],
    )

    expect(new Uint8Array(await firstPage.arrayBuffer())).toEqual(
      firstPageBytes,
    )

    reader.destroy()
  })

  it(`opens a text file`, async () => {
    const { createBookReader, getCreatedReaderOptions } = createObservedReader()

    const reader = await createBookReader({
      book: new File([`Once upon a time`], `story.txt`),
    })
    const { manifest } = getCreatedReaderOptions()

    expect(manifest.filename).toBe(`story.txt`)
    expect(manifest.spineItems).toHaveLength(1)

    const text = await fetchResource(
      getCreatedReaderOptions(),
      manifest.spineItems[0],
    )

    expect(await text.text()).toBe(`Once upon a time`)

    reader.destroy()
  })

  it(`gives the reader every other option`, async () => {
    const { createBookReader, getCreatedReaderOptions } = createObservedReader()

    const reader = await createBookReader({
      book: await createComicFile(),
      pageTurnAnimation: `none`,
    })

    expect(getCreatedReaderOptions()).toMatchObject({
      pageTurnAnimation: `none`,
    })
    expect(getCreatedReaderOptions()).not.toHaveProperty(`book`)

    reader.destroy()
  })

  it(`keeps the book open while the reader lives, and closes it when the reader is destroyed`, async () => {
    const closeSpy = vi.spyOn(ZipReader.prototype, `close`)
    const { createBookReader } = createObservedReader()

    const reader = await createBookReader({ book: await createComicFile() })

    expect(closeSpy).not.toHaveBeenCalled()

    reader.destroy()

    expect(closeSpy).toHaveBeenCalledTimes(1)
  })

  it(`rejects a file that it cannot read, names what to use instead, and creates no reader`, async () => {
    const { createBookReader, readerOptions } = createObservedReader()
    const pdfFile = new File([`%PDF-1.7`], `book.pdf`, {
      type: `application/pdf`,
    })

    await expect(createBookReader({ book: pdfFile })).rejects.toThrow(
      /could not read book\.pdf.*createArchiveFrom\*/,
    )
    expect(readerOptions).toHaveLength(0)
  })

  describe(`Given a book at a url`, () => {
    it(`reads the book with range requests, and downloads only the pages that the reader reads`, async () => {
      const comicFile = await createLargeComicFile()
      const { requests, sent } = serveBook(comicFile, { answersRanges: true })
      const { createBookReader, getCreatedReaderOptions } =
        createObservedReader()

      const reader = await createBookReader({
        book: `https://example.com/books/My%20comic.cbz?version=2`,
      })
      const { manifest } = getCreatedReaderOptions()

      expect(manifest.filename).toBe(`My comic.cbz`)

      const firstPage = await fetchResource(
        getCreatedReaderOptions(),
        manifest.spineItems[0],
      )

      expect((await firstPage.arrayBuffer()).byteLength).toBe(largePageSize)
      expect(requests).not.toHaveLength(0)
      expect(requests.every(({ status }) => status === 206)).toBe(true)
      expect(sent.bytes).toBeLessThan(comicFile.size / 2)

      reader.destroy()
    })

    it(`downloads the book once when the server ignores range requests`, async () => {
      const comicFile = await createLargeComicFile()
      const { requests, sent } = serveBook(comicFile, { answersRanges: false })
      const { createBookReader, getCreatedReaderOptions } =
        createObservedReader()

      const reader = await createBookReader({
        book: `https://example.com/books/comic.cbz`,
      })
      const { manifest } = getCreatedReaderOptions()
      const firstPage = await fetchResource(
        getCreatedReaderOptions(),
        manifest.spineItems[0],
      )

      expect((await firstPage.arrayBuffer()).byteLength).toBe(largePageSize)
      // the whole book that answers the range request is not read
      expect(requests.filter(({ range }) => range !== null)).toEqual([
        { range: `bytes=0-0`, status: 200, isCancelled: true },
      ])
      expect(requests.filter(({ range }) => range === null)).toEqual([
        { range: null, status: 200, isCancelled: false },
      ])
      expect(sent.bytes).toBeLessThan(comicFile.size * 1.5)

      reader.destroy()
    })

    it(`reads an EPUB, and names it after the last segment of the url's path`, async () => {
      serveBook(await createEpubFile(), { answersRanges: true })
      const { createBookReader, getCreatedReaderOptions } =
        createObservedReader()

      const reader = await createBookReader({
        book: `https://example.com/books/My%20book.epub?version=2`,
      })
      const { manifest } = getCreatedReaderOptions()

      expect(manifest.filename).toBe(`My book.epub`)
      expect(manifest.title).toBe(`Streamer enhancer`)

      const chapter = await fetchResource(
        getCreatedReaderOptions(),
        manifest.spineItems[0],
      )

      expect(await chapter.text()).toContain(`Chapter`)

      reader.destroy()
    })

    it(`reads a text file, which is not a zip`, async () => {
      serveBook(new Blob([`Once upon a time`], { type: `text/plain` }), {
        answersRanges: true,
      })
      const { createBookReader, getCreatedReaderOptions } =
        createObservedReader()

      const reader = await createBookReader({ book: `/books/story.txt` })
      const { manifest } = getCreatedReaderOptions()
      const text = await fetchResource(
        getCreatedReaderOptions(),
        manifest.spineItems[0],
      )

      expect(manifest.filename).toBe(`story.txt`)
      expect(await text.text()).toBe(`Once upon a time`)

      reader.destroy()
    })

    it(`rejects when the server does not serve the book`, async () => {
      vi.spyOn(globalThis, `fetch`).mockImplementation(
        async () => new Response(null, { status: 404 }),
      )
      const { createBookReader } = createObservedReader()

      await expect(
        createBookReader({ book: `/books/missing.epub` }),
      ).rejects.toThrow(
        `streamerEnhancer could not fetch /books/missing.epub: the server answered 404.`,
      )
    })
  })

  describe(`Given a signal`, () => {
    it(`sends no request when it has aborted already`, async () => {
      const { requests } = serveBook(await createLargeComicFile(), {
        answersRanges: true,
      })
      const { createBookReader, readerOptions } = createObservedReader()

      await expect(
        createBookReader({
          book: `/books/comic.cbz`,
          signal: AbortSignal.abort(new Error(`the user left`)),
        }),
      ).rejects.toThrow(`the user left`)
      expect(requests).toHaveLength(0)
      expect(readerOptions).toHaveLength(0)
    })

    it(`cancels the requests that read a book at a url while its manifest is made`, async () => {
      const { stalls } = serveBook(await createEpubFile(), {
        answersRanges: true,
      })
      const getEntries = ZipReader.prototype.getEntries
      vi.spyOn(ZipReader.prototype, `getEntries`).mockImplementation(
        async function (this: ZipReader<unknown>, options) {
          const entries = await getEntries.call(this, options)

          // the manifest reads the book once its index is read
          stalls.requests = true

          return entries
        },
      )
      const abortController = new AbortController()
      const { createBookReader, readerOptions } = createObservedReader()

      const bookReader = createBookReader({
        book: `/books/book.epub`,
        signal: abortController.signal,
      })

      await vi.waitFor(() => {
        expect(stalls.stalledRequests).toBeGreaterThan(0)
      })

      abortController.abort(new Error(`the user left`))

      await expect(bookReader).rejects.toThrow(`the user left`)
      expect(readerOptions).toHaveLength(0)
    })

    it(`cancels the fetch of a url and creates no reader`, async () => {
      vi.spyOn(globalThis, `fetch`).mockImplementation(
        (_url, init) =>
          new Promise((_resolve, reject) => {
            init?.signal?.addEventListener(`abort`, () =>
              reject(init.signal?.reason),
            )
          }),
      )
      const abortController = new AbortController()
      const { createBookReader, readerOptions } = createObservedReader()

      const bookReader = createBookReader({
        book: `/books/book.epub`,
        signal: abortController.signal,
      })

      abortController.abort(new Error(`the user left`))

      await expect(bookReader).rejects.toThrow(`the user left`)
      expect(readerOptions).toHaveLength(0)
    })

    it(`cancels only the open: a reader keeps reading its book from a url after the signal aborts`, async () => {
      serveBook(await createLargeComicFile(), { answersRanges: true })
      const abortController = new AbortController()
      const { createBookReader, getCreatedReaderOptions } =
        createObservedReader()

      const reader = await createBookReader({
        book: `/books/comic.cbz`,
        signal: abortController.signal,
      })

      abortController.abort(new Error(`the user left the page before`))

      const { manifest } = getCreatedReaderOptions()
      const lastPage = await fetchResource(
        getCreatedReaderOptions(),
        manifest.spineItems[2],
      )

      expect(lastPage.status).toBe(200)
      expect((await lastPage.arrayBuffer()).byteLength).toBe(largePageSize)

      reader.destroy()
    })

    it(`closes the book when it is aborted after the book opened`, async () => {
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
      const { createBookReader, readerOptions } = createObservedReader()

      await expect(
        createBookReader({
          book: await createComicFile(),
          signal: abortController.signal,
        }),
      ).rejects.toThrow(`the user left`)
      expect(closeSpy).toHaveBeenCalledTimes(1)
      expect(readerOptions).toHaveLength(0)
    })
  })
})
