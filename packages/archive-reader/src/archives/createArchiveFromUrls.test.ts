import { describe, expect, it } from "vitest"
import { resolveArchiveReadingOrder } from "../readingOrder/resolveArchiveReadingOrder.ts"
import { resolveArchive } from "../resolveArchive.ts"
import { createArchiveFromUrls } from "./createArchiveFromUrls.ts"
import { isFileRecord } from "./types.ts"

describe(`Given urls with a query or a fragment`, () => {
  const urls = [
    `https://cdn.example.com/page-1.jpg?token=abc`,
    `https://cdn.example.com/page-2.png#page`,
  ]

  it(`should read each page's type from the url's path`, async () => {
    const archive = await createArchiveFromUrls(urls)
    const pages = archive.records
      .filter(isFileRecord)
      .filter((record) => urls.includes(record.uri))

    expect(pages.map(({ encodingFormat }) => encodingFormat)).toEqual([
      `image/jpg`,
      `image/png`,
    ])
    expect(
      (await resolveArchiveReadingOrder(archive)).map(
        ({ mediaType }) => mediaType,
      ),
    ).toEqual([`image/jpg`, `image/png`])
  })
})

describe(`Given urls out of the natural order of their paths`, () => {
  const urls = [
    `https://cdn.example.com/page-10.jpg`,
    `https://cdn.example.com/page-2.jpg`,
  ]

  it(`should read the pages in the order of the list, as a book without chapters`, async () => {
    const { readingOrder, toc, metadata } = await resolveArchive(
      await createArchiveFromUrls(urls),
    )

    expect(readingOrder.map(({ uri }) => uri)).toEqual(urls)
    expect(readingOrder.map(({ renditionLayout }) => renditionLayout)).toEqual([
      `pre-paginated`,
      `pre-paginated`,
    ])
    expect(metadata.renditionLayout).toBe(`pre-paginated`)
    // the folders of a url are no chapters of the book
    expect(toc).toEqual([])
  })

  it(`should scroll the pages as one strip with rendition flow`, async () => {
    const { readingOrder, metadata } = await resolveArchive(
      await createArchiveFromUrls(urls, { useRenditionFlow: true }),
    )

    expect(metadata.renditionLayout).toBe(`reflowable`)
    expect(metadata.renditionFlow).toBe(`scrolled-continuous`)
    expect(readingOrder.map(({ renditionFlow }) => renditionFlow)).toEqual([
      `scrolled-continuous`,
      `scrolled-continuous`,
    ])
  })
})
