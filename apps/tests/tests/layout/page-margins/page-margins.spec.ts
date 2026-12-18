import { expect, type Page } from "@playwright/test"
import { goToLongChapter, updateSettings } from "../../utils"
import { waitForSettled } from "../../utils/pagination"
import { getReader } from "../../utils/reader"
import { test } from "../../utils/test"
import { readTextColumnOfBeginPage } from "../../utils/visibility"

/**
 * The reader shows one page at a time, as wide as the window, with the default
 * page margins. Each step that changes the margins polls for the new column:
 * the column on screen before the change cannot match it.
 */

const url = "http://localhost:3333/tests/layout/page-margins/index.html"
const wideWindow = { width: 1200, height: 800 }
const narrowWindow = { width: 400, height: 800 }

const readHorizontalMarginSettings = async (page: Page) =>
  (await getReader(page)).evaluate((reader) => ({
    pageHorizontalMargin: reader.settings.values.pageHorizontalMargin,
    pageMaxTextWidth: reader.settings.values.pageMaxTextWidth,
  }))

/**
 * The column the text of the page flows in, as its width and the space on each
 * side of it, rounded to whole pixels: a frame can sit on a sub-pixel.
 */
const readTextColumnOnPage = async (page: Page) => {
  const column = await readTextColumnOfBeginPage(page)
  const windowWidth = page.viewportSize()?.width ?? 0

  return {
    width: Math.round(column.right - column.left),
    spaceOnLeft: Math.round(column.left),
    spaceOnRight: Math.round(windowWidth - column.right),
  }
}

test.describe("Given a reflowable book with the default page margins", () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize(wideWindow)
    await page.goto(url)
    await waitForSettled(page)
    await goToLongChapter(page)
  })

  test("on a page wider than the maximum text width, the text is that wide and centered on the page", async ({
    page,
  }) => {
    const { pageMaxTextWidth } = await readHorizontalMarginSettings(page)

    if (pageMaxTextWidth === false) throw new Error("the default caps the text")

    const spaceOnEachSide = (wideWindow.width - pageMaxTextWidth) / 2

    expect(await readTextColumnOnPage(page)).toEqual({
      width: pageMaxTextWidth,
      spaceOnLeft: spaceOnEachSide,
      spaceOnRight: spaceOnEachSide,
    })
  })

  test("on a page narrower than the maximum text width and its margins, the text fills the page between the horizontal margins", async ({
    page,
  }) => {
    const { pageHorizontalMargin } = await readHorizontalMarginSettings(page)

    await page.setViewportSize(narrowWindow)

    await expect
      .poll(() => readTextColumnOnPage(page))
      .toEqual({
        width: narrowWindow.width - pageHorizontalMargin * 2,
        spaceOnLeft: pageHorizontalMargin,
        spaceOnRight: pageHorizontalMargin,
      })
  })

  test("without a maximum text width, the text fills a wide page between the horizontal margins", async ({
    page,
  }) => {
    const { pageHorizontalMargin } = await readHorizontalMarginSettings(page)

    await updateSettings({ page, settings: { pageMaxTextWidth: false } })

    await expect
      .poll(() => readTextColumnOnPage(page))
      .toEqual({
        width: wideWindow.width - pageHorizontalMargin * 2,
        spaceOnLeft: pageHorizontalMargin,
        spaceOnRight: pageHorizontalMargin,
      })
  })
})
