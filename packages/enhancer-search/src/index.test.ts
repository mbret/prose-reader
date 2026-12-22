/* @vitest-environment happy-dom */
import { createReader, type Manifest } from "@prose-reader/core"
import { firstValueFrom, of, throwError } from "rxjs"
import { describe, expect, it } from "vitest"
import { searchEnhancer } from "./index.ts"

const chapterItems = [`failing`, `readable`].map((id) => ({
  id,
  href: `http://localhost/${id}.xhtml`,
  mediaType: `application/xhtml+xml`,
}))

const manifestOfTwoChapters: Manifest = {
  filename: `book.epub`,
  mediaType: `application/epub+zip`,
  title: `book`,
  renditionLayout: `reflowable`,
  renditionSpread: undefined,
  readingDirection: `ltr`,
  spineItems: chapterItems.map((item, index) => ({
    ...item,
    index,
    containerUri: `${item.id}.xhtml`,
  })),
  items: chapterItems,
}

describe(`searchEnhancer`, () => {
  it(`gives the matches of the other chapters when a chapter fails to render`, async () => {
    const reader = searchEnhancer(createReader)({
      manifest: manifestOfTwoChapters,
      getResource: (item) =>
        item.id === `failing`
          ? throwError(() => new Error(`resource failed`))
          : of(
              new Response(`<html><body><p>a whale</p></body></html>`, {
                headers: { "Content-Type": `application/xhtml+xml` },
              }),
            ),
    })

    const results = await firstValueFrom(reader.search.search(`whale`))

    expect(results).toEqual([{ cfi: expect.stringContaining(`[readable]`) }])

    reader.destroy()
  })
})
