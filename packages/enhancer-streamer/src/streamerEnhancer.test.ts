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

  it(`fetches a url and names the book after the last segment of its path`, async () => {
    const fetchSpy = vi
      .spyOn(globalThis, `fetch`)
      .mockResolvedValue(new Response(await createEpubFile()))
    const { createBookReader, getCreatedReaderOptions } = createObservedReader()

    const reader = await createBookReader({
      book: `https://example.com/books/My%20book.epub?version=2`,
    })
    const { manifest } = getCreatedReaderOptions()

    expect(fetchSpy).toHaveBeenCalledWith(
      `https://example.com/books/My%20book.epub?version=2`,
      { signal: undefined },
    )
    expect(manifest.filename).toBe(`My book.epub`)
    expect(manifest.title).toBe(`Streamer enhancer`)

    const chapter = await fetchResource(
      getCreatedReaderOptions(),
      manifest.spineItems[0],
    )

    expect(await chapter.text()).toContain(`Chapter`)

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

  it(`rejects when the server does not serve the book`, async () => {
    vi.spyOn(globalThis, `fetch`).mockResolvedValue(
      new Response(null, { status: 404 }),
    )
    const { createBookReader } = createObservedReader()

    await expect(
      createBookReader({ book: `/books/missing.epub` }),
    ).rejects.toThrow(
      `streamerEnhancer could not fetch /books/missing.epub: the server answered 404.`,
    )
  })

  describe(`Given a signal`, () => {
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
