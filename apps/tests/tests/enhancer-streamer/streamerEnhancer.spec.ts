import { expect } from "@playwright/test"
import { waitForSettled } from "../utils/pagination"
import { getReader } from "../utils/reader"
import { test } from "../utils/test"

const url = "http://localhost:3333/tests/enhancer-streamer/index.html"

/**
 * The book the reader shows: its name, and the protocol of each document it
 * loaded. A document served by the enhancer's `getResource` loads from a blob.
 */
const readOpenedBook = async (page: Parameters<typeof getReader>[0]) => {
  await waitForSettled(page)

  return (await getReader(page)).evaluate((reader) => ({
    filename: reader.context.manifest.filename,
    documentProtocols: reader.spineItemsManager.items.flatMap(
      ({ loadedDocument }) =>
        loadedDocument ? [new URL(loadedDocument.URL).protocol] : [],
    ),
  }))
}

test.describe("Given a reader created with the streamer enhancer", () => {
  test("it shows a comic from its url, served from the page", async ({
    page,
  }) => {
    await page.goto(`${url}?book=sample.cbz`)

    const { filename, documentProtocols } = await readOpenedBook(page)

    expect(filename).toBe("sample.cbz")
    expect(documentProtocols).not.toHaveLength(0)
    expect(new Set(documentProtocols)).toEqual(new Set(["blob:"]))
  })

  test("it reads a comic at a url with range requests, and never downloads it whole", async ({
    page,
  }) => {
    const bookResponseStatuses: number[] = []

    page.on("response", (response) => {
      if (new URL(response.url()).pathname === "/epubs/sample.cbz") {
        bookResponseStatuses.push(response.status())
      }
    })

    await page.goto(`${url}?book=sample.cbz`)
    await readOpenedBook(page)

    expect(bookResponseStatuses).not.toHaveLength(0)
    expect(new Set(bookResponseStatuses)).toEqual(new Set([206]))
  })

  test("it shows an EPUB from a File, served from the page", async ({
    page,
  }) => {
    await page.goto(`${url}?book=accessible_epub_3.epub&from=file`)

    const { filename, documentProtocols } = await readOpenedBook(page)

    expect(filename).toBe("accessible_epub_3.epub")
    expect(documentProtocols).not.toHaveLength(0)
    expect(new Set(documentProtocols)).toEqual(new Set(["blob:"]))
  })
})
