import { createArchiveFromText } from "@prose-reader/archive-reader"
import JSZip from "jszip"
import { lastValueFrom } from "rxjs"
import { afterEach, describe, expect, it, vi } from "vitest"
import type { StreamerHooks } from "./hooks.ts"
import { type OpenedBook, openBook } from "./openBook.ts"

const createEpub = () => {
  const jszip = new JSZip()

  jszip.file(`mimetype`, `application/epub+zip`, { compression: `STORE` })
  jszip.file(
    `META-INF/container.xml`,
    `<?xml version="1.0"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`,
  )
  jszip.file(
    `OEBPS/content.opf`,
    `<?xml version="1.0"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="id">book</dc:identifier>
    <dc:title>A book from a zip</dc:title>
  </metadata>
  <manifest>
    <item id="chapter" href="chapter.xhtml" media-type="application/xhtml+xml"/>
  </manifest>
  <spine>
    <itemref idref="chapter"/>
  </spine>
</package>`,
  )
  jszip.file(
    `OEBPS/chapter.xhtml`,
    `<html xmlns="http://www.w3.org/1999/xhtml"><body><p>The chapter</p></body></html>`,
  )

  return jszip.generateAsync({ type: `blob`, compression: `DEFLATE` })
}

const createComic = () => {
  const jszip = new JSZip()

  for (const page of [`page-1.jpg`, `page-2.jpg`, `page-3.jpg`]) {
    jszip.file(page, page)
  }

  return jszip.generateAsync({ type: `blob`, compression: `DEFLATE` })
}

/** Reads a resource the way the reader asks for it, by its item. */
const readResourceText = async (
  book: OpenedBook,
  item: { id: string; href: string },
) => (await lastValueFrom(book.getResource(item))).text()

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe(`Given an EPUB as a blob`, () => {
  it(`should give the manifest of the book and serve its chapters`, async () => {
    const book = await openBook(await createEpub())

    expect(book.manifest.title).toBe(`A book from a zip`)
    expect(
      await Promise.all(
        book.manifest.spineItems.map((chapter) =>
          readResourceText(book, chapter),
        ),
      ),
    ).toEqual([expect.stringContaining(`The chapter`)])
  })
})

describe(`Given the url of a comic`, () => {
  it(`should fetch it, name it after the url and serve its pages`, async () => {
    const comic = await createComic()
    const fetch = vi.fn(async () => new Response(comic))

    vi.stubGlobal(`fetch`, fetch)

    const book = await openBook(`https://example.com/comics/My%20comic.cbz`)

    expect(fetch).toHaveBeenCalledWith(
      `https://example.com/comics/My%20comic.cbz`,
    )
    expect(book.manifest.filename).toBe(`My comic.cbz`)
    expect(
      await Promise.all(
        book.manifest.spineItems.map((page) => readResourceText(book, page)),
      ),
    ).toEqual([`page-1.jpg`, `page-2.jpg`, `page-3.jpg`])
  })

  it(`should fail with the status of a response that is not ok`, async () => {
    vi.stubGlobal(
      `fetch`,
      vi.fn(async () => new Response(`Not found`, { status: 404 })),
    )

    await expect(
      openBook(`https://example.com/comics/missing.cbz`),
    ).rejects.toThrow(`status 404`)
  })
})

describe(`Given an archive`, () => {
  it(`should serve it and leave it open, however long it is unused`, async () => {
    vi.useFakeTimers()

    const archive = await createArchiveFromText(`Some text`)
    const close = vi.spyOn(archive, `close`)

    const book = await openBook(archive)

    expect(
      await Promise.all(
        book.manifest.spineItems.map((item) => readResourceText(book, item)),
      ),
    ).toEqual([`Some text`])

    await vi.advanceTimersByTimeAsync(24 * 60 * 60 * 1000)

    expect(close).not.toHaveBeenCalled()
  })
})

describe(`Given hooks`, () => {
  it(`should run them on the manifest and on each resource`, async () => {
    const hooks: StreamerHooks = {
      manifest: [() => (manifest) => ({ ...manifest, title: `Hooked` })],
      resource: [
        () => (resource) => ({ ...resource, body: `Hooked resource` }),
      ],
    }

    const book = await openBook(await createComic(), { hooks })

    expect(book.manifest.title).toBe(`Hooked`)
    expect(
      await Promise.all(
        book.manifest.spineItems.map((page) => readResourceText(book, page)),
      ),
    ).toEqual([`Hooked resource`, `Hooked resource`, `Hooked resource`])
  })
})

describe(`Given an item the archive does not hold`, () => {
  it(`should serve a 500 response`, async () => {
    vi.spyOn(console, `error`).mockImplementation(() => {})

    const book = await openBook(await createComic())
    const response = await lastValueFrom(
      book.getResource({ id: `missing`, href: `file://missing.jpg` }),
    )

    expect(response.status).toBe(500)
  })
})
