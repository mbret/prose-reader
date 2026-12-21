import { expect } from "@playwright/test"
import { waitForSpineItemReady } from "../../utils"
import { waitForSettled } from "../../utils/pagination"
import { getReader } from "../../utils/reader"
import { test } from "../../utils/test"
import { getSpineItemIndexesOnScreen } from "../../utils/visibility"

/**
 * The fixture's three chapters, "Chapter 1" to "Chapter 3", sit at the root of
 * the archive, and the first one links to the last one
 * (`tools/build_documents_at_root_epub.py` builds it). A book loaded from
 * blobs is opened without a base url, so its hrefs are under
 * `https://book.invalid/`.
 */

const url = "http://localhost:3333/tests/navigation/toc/index.html"

const getChapterTitles = async (page: Parameters<typeof getReader>[0]) =>
  (await getReader(page)).evaluate((reader) => {
    const titles: string[] = []
    let chapterInfo = reader.pagination.state.begin.chapterInfo

    while (chapterInfo) {
      titles.push(chapterInfo.title)
      chapterInfo = chapterInfo.subChapter
    }

    return titles
  })

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 400, height: 600 })
  await page.goto(url)
  await waitForSpineItemReady(page, [0])
})

test("an entry of the table of contents goes to its chapter", async ({
  page,
}) => {
  const reader = await getReader(page)

  expect(
    await reader.evaluate((reader) =>
      reader.context.manifest.nav?.toc.map(({ title }) => title),
    ),
  ).toEqual(["Chapter 1", "Chapter 2", "Chapter 3"])

  await reader.evaluate((reader) => {
    const chapter3 = reader.context.manifest.nav?.toc[2]

    if (!chapter3) throw new Error(`The table of contents has no Chapter 3`)

    reader.navigation.goToUrl(chapter3.href)
  })

  await expect.poll(() => getSpineItemIndexesOnScreen(page)).toEqual([2])
  await waitForSettled(page)

  expect(await getChapterTitles(page)).toEqual(["Chapter 3"])
})

test("a link to another chapter goes to that chapter", async ({ page }) => {
  const reader = await getReader(page)

  await reader.evaluate((reader) => {
    const link = Array.from(
      reader.spineItemsManager.get(0)?.loadedDocument?.querySelectorAll("a") ??
        [],
    ).find((link) => link.getAttribute("href") === "chapter-3.xhtml")

    if (!link) throw new Error(`Chapter 1 has no link to Chapter 3`)

    link.click()
  })

  await expect.poll(() => getSpineItemIndexesOnScreen(page)).toEqual([2])
})
