import { expect } from "@playwright/test"
import { waitForSpineItemReady } from "../utils"
import { waitForSettled } from "../utils/pagination"
import { getReader } from "../utils/reader"
import { test } from "../utils/test"
import { getSpineItemIndexesOnScreen } from "../utils/visibility"

/**
 * The fixture's page `N` reads "Page N", and its outline has two parts of two
 * chapters each, "Chapter 4" on page 11 (`tools/build_twelve_pages_pdf.py`
 * builds it). The test page opens it without a base url, as the getting
 * started guide does.
 */

const url = "http://localhost:3333/tests/pdf/index.html?file=twelve-pages.pdf"

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 400, height: 600 })
  await page.goto(url)
  await waitForSpineItemReady(page, [0])
})

test("the table of contents is the outline of the PDF, and an entry goes to its page", async ({
  page,
}) => {
  const reader = await getReader(page)

  const toc = await reader.evaluate((reader) => {
    type Toc = NonNullable<typeof reader.context.manifest.nav>["toc"]
    const toTitles = (entries: Toc): unknown[] =>
      entries.map(({ title, contents }) => [title, toTitles(contents)])

    return toTitles(reader.context.manifest.nav?.toc ?? [])
  })

  expect(toc).toEqual([
    [
      "Part one",
      [
        ["Chapter 1", []],
        ["Chapter 2", []],
      ],
    ],
    [
      "Part two",
      [
        ["Chapter 3", []],
        ["Chapter 4", []],
      ],
    ],
  ])

  await reader.evaluate((reader) => {
    const chapter4 = reader.context.manifest.nav?.toc[1]?.contents[1]

    if (!chapter4) throw new Error(`The table of contents has no Chapter 4`)

    reader.navigation.goToUrl(chapter4.href)
  })
  await waitForSettled(page)

  expect(await getSpineItemIndexesOnScreen(page)).toEqual([10])

  const chapterTitles = await reader.evaluate((reader) => {
    const titles: string[] = []
    let chapterInfo = reader.pagination.state.begin.chapterInfo

    while (chapterInfo) {
      titles.push(chapterInfo.title)
      chapterInfo = chapterInfo.subChapter
    }

    return titles
  })

  expect(chapterTitles).toEqual(["Part two", "Chapter 4"])
})
