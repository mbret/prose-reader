import { expect } from "@playwright/test"
import { waitForSpineItemReady } from "../utils"
import { getReader } from "../utils/reader"
import { test } from "../utils/test"
import {
  getSpineItemIndexesOnScreen,
  isElementStartOnScreen,
} from "../utils/visibility"

/**
 * `synthetic.mobi` is a MOBI 7 book that Calibre writes, a copy of the fixture
 * of `@prose-reader/mobi-to-epub` (see its `src/fixtures/README.md`). The
 * reader opens it with `createArchiveFromMobi`. Its table of contents and its
 * links give their targets as byte offsets, which become `filepos` anchors:
 * "Le marché" in the second chapter, and "l’arrivée", a link of the first
 * chapter, in the third. Both anchors are on the first page of their chapter,
 * so the specs prove that an href and its anchor match, not the page that a
 * fragment turns to. The first chapter shows a GIF image of 24 by 16 pixels.
 */

const url = "http://localhost:3333/tests/mobi/index.html"

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 400, height: 600 })
  await page.goto(url)
  await waitForSpineItemReady(page, [0])
})

test("an entry of the table of contents goes to the chapter of its anchor", async ({
  page,
}) => {
  const reader = await getReader(page)

  await reader.evaluate((reader) => {
    const market = reader.book.manifest.nav?.toc[2]

    if (
      market?.title !== "Le marché" ||
      !market.href.endsWith("#filepos17110")
    ) {
      throw new Error(
        `The third entry of the table of contents is not "Le marché", at #filepos17110`,
      )
    }

    reader.navigation.goToUrl(market.href)
  })

  await expect.poll(() => getSpineItemIndexesOnScreen(page)).toEqual([1])
  await expect
    .poll(() => isElementStartOnScreen(page, 1, "filepos17110"))
    .toBe(true)
})

test("a link that the book gives as a byte offset goes to the chapter of its anchor", async ({
  page,
}) => {
  const reader = await getReader(page)

  await reader.evaluate((reader) => {
    const link = Array.from(
      reader.book.spineItemsManager
        .get(0)
        ?.loadedDocument?.querySelectorAll("a") ?? [],
    ).find((link) => link.textContent === "l’arrivée")

    if (!link?.getAttribute("href")?.endsWith("#filepos17599")) {
      throw new Error(`Chapitre un has no link "l’arrivée" to #filepos17599`)
    }

    link.click()
  })

  await expect.poll(() => getSpineItemIndexesOnScreen(page)).toEqual([2])
  await expect
    .poll(() => isElementStartOnScreen(page, 2, "filepos17599"))
    .toBe(true)
})

test("an image of the book shows", async ({ page }) => {
  const reader = await getReader(page)

  await expect
    .poll(() =>
      reader.evaluate(
        (reader) =>
          reader.book.spineItemsManager
            .get(0)
            ?.loadedDocument?.querySelector("img")?.naturalWidth,
      ),
    )
    .toBe(24)
})
