/* @vitest-environment happy-dom */
import { createReader, type Manifest } from "@prose-reader/core"
import { of } from "rxjs"
import { describe, expect, it, vi } from "vitest"
import { searchEnhancer } from "./index.ts"

const createManifestOfOneChapter = (href: string): Manifest => {
  const item = { id: href, href, mediaType: `application/xhtml+xml` }

  return {
    filename: `book.epub`,
    mediaType: `application/epub+zip`,
    title: `book`,
    renditionLayout: `reflowable`,
    renditionSpread: undefined,
    readingDirection: `ltr`,
    spineItems: [{ ...item, index: 0, containerUri: href }],
    items: [item],
  }
}

const serveChapterWithText = (text: string) => () =>
  of(
    new Response(`<html><body><p>${text}</p></body></html>`, {
      headers: { "Content-Type": `application/xhtml+xml` },
    }),
  )

describe("Given a search in progress", () => {
  it("ends without a result when the reader shows another book", async () => {
    const reader = searchEnhancer(createReader)({})

    reader.load({
      manifest: createManifestOfOneChapter(`http://localhost/previous.xhtml`),
      getResource: serveChapterWithText(`apple`),
    })

    const onResult = vi.fn()
    const searchEnded = new Promise<void>((resolve) => {
      reader.search.search(`apple`).subscribe({
        next: onResult,
        complete: resolve,
      })
    })

    reader.load({
      manifest: createManifestOfOneChapter(`http://localhost/next.xhtml`),
      getResource: serveChapterWithText(`apple`),
    })

    await searchEnded

    expect(onResult).not.toHaveBeenCalled()

    reader.destroy()
  })

  it("finds the text of the book it searches", async () => {
    const reader = searchEnhancer(createReader)({})

    reader.load({
      manifest: createManifestOfOneChapter(`http://localhost/book.xhtml`),
      getResource: serveChapterWithText(`apple`),
    })

    const results = await new Promise((resolve) => {
      reader.search.search(`apple`).subscribe(resolve)
    })

    expect(results).toEqual([{ cfi: expect.any(String) }])

    reader.destroy()
  })
})
