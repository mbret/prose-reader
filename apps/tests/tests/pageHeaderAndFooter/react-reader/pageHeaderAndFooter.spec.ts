import { expect } from "@playwright/test"
import {
  goToLongChapter,
  navigateToPageOfSpineItem,
  updateSettings,
} from "../../utils"
import {
  readSettledChapterTitles,
  readSettledPagination,
  waitForSettled,
} from "../../utils/pagination"
import { getReader } from "../../utils/reader"
import { test } from "../../utils/test"
import { readTextColumnOfPageShown } from "../../utils/visibility"

const url =
  "http://localhost:3333/tests/pageHeaderAndFooter/react-reader/index.html"
const windowSize = { width: 600, height: 800 }

test.describe("Given a reflowable book with the default page margins, in react-reader", () => {
  test("the page shows its chapter title above the text and the progress below it, each in the page margin, clear of the text", async ({
    page,
  }) => {
    await page.setViewportSize(windowSize)
    await page.goto(url)
    await waitForSettled(page)

    const { chapterIndex } = await goToLongChapter(page)

    await navigateToPageOfSpineItem({
      page,
      spineItemIndex: chapterIndex,
      pageIndex: 2,
    })

    expect(await readSettledPagination(page)).toMatchObject({
      spineItemIndex: chapterIndex,
      beginPageIndex: 2,
    })

    const chapterTitles = await readSettledChapterTitles(page)
    const chapterTitle = chapterTitles[chapterTitles.length - 1]

    expect(chapterTitle, "the reader knows the page's chapter").toBeTruthy()

    const header = page.getByText(chapterTitle ?? "", { exact: true })
    const footer = page.getByText(/^\d+ pages left in chapter · \d+% of book$/)

    await expect(header).toBeVisible()
    await expect(footer).toBeVisible()

    const { pageMarginTop, pageMarginBottom } = await (
      await getReader(page)
    ).evaluate((reader) => reader.settings.values)
    const textBox = await readTextColumnOfPageShown(page)
    const headerBox = await header.boundingBox()
    const footerBox = await footer.boundingBox()

    if (!headerBox || !footerBox) throw new Error("a line has no box")

    expect({
      headerInTopMargin: headerBox.y >= 0,
      headerAboveText: headerBox.y + headerBox.height <= textBox.top,
      footerBelowText: footerBox.y >= textBox.bottom,
      footerInBottomMargin: footerBox.y + footerBox.height <= windowSize.height,
      textBetweenMargins: {
        top: Math.round(textBox.top),
        bottom: Math.round(textBox.bottom),
      },
    }).toEqual({
      headerInTopMargin: true,
      headerAboveText: true,
      footerBelowText: true,
      footerInBottomMargin: true,
      textBetweenMargins: {
        top: pageMarginTop,
        bottom: windowSize.height - pageMarginBottom,
      },
    })
  })

  test("once the reader lays out with a bottom margin too small for a line, the page loses its footer and the progress shows in a corner", async ({
    page,
  }) => {
    await page.setViewportSize(windowSize)
    await page.goto(url)
    await waitForSettled(page)
    await goToLongChapter(page)

    const footer = page.getByText(/^\d+ pages left in chapter · \d+% of book$/)
    const progressInCorner = page.getByText(/^\d+ %$/)

    await expect(footer).toBeVisible()
    await expect(progressInCorner).toBeHidden()

    await updateSettings({ page, settings: { pageMarginBottom: 24 } })

    await expect(footer).toBeHidden()
    await expect(progressInCorner).toBeVisible()
  })

  test("with a left margin unlike the right one, the lines are centered between them", async ({
    page,
  }) => {
    await page.setViewportSize(windowSize)
    await page.goto(url)
    await waitForSettled(page)
    await goToLongChapter(page)

    const footer = page.getByText(/^\d+ pages left in chapter · \d+% of book$/)
    const centerBetweenMargins = (8 + (windowSize.width - 56)) / 2

    await updateSettings({
      page,
      // Without a maximum text width, which would widen the left margin to
      // center the text.
      settings: {
        pageMarginLeft: 8,
        pageMarginRight: 56,
        pageMaxTextWidth: false,
      },
    })

    await expect
      .poll(async () => {
        const box = await footer.boundingBox()

        return box && Math.round(box.x + box.width / 2)
      })
      .toBe(centerBetweenMargins)
  })

  test("with safe area insets, the lines sit in the part of each margin past them, and the text past the lines", async ({
    page,
  }) => {
    const safeAreaInsets = { top: 60, right: 0, bottom: 40, left: 0 }

    await page.setViewportSize(windowSize)
    await page.goto(url)
    await waitForSettled(page)

    const { chapterIndex } = await goToLongChapter(page)

    // The first page of a chapter has no header.
    await navigateToPageOfSpineItem({
      page,
      spineItemIndex: chapterIndex,
      pageIndex: 2,
    })
    await updateSettings({ page, settings: { safeAreaInsets } })

    const footer = page.getByText(/^\d+ pages left in chapter · \d+% of book$/)
    const chapterTitle = await (await getReader(page)).evaluate((reader) => {
      let chapterInfo = reader.pagination.state.begin.chapterInfo

      while (chapterInfo?.subChapter) chapterInfo = chapterInfo.subChapter

      return chapterInfo?.title ?? ""
    })
    const header = page.getByText(chapterTitle, { exact: true })

    await expect(header).toBeVisible()
    await expect(footer).toBeVisible()
    await expect
      .poll(async () => {
        const textBox = await readTextColumnOfPageShown(page)
        const headerBox = await header.boundingBox()
        const footerBox = await footer.boundingBox()

        if (!headerBox || !footerBox) return "a line has no box"

        return {
          isHeaderBelowTopInset: headerBox.y >= safeAreaInsets.top,
          isHeaderAboveText: headerBox.y + headerBox.height <= textBox.top,
          isFooterBelowText: footerBox.y >= textBox.bottom,
          isFooterAboveBottomInset:
            footerBox.y + footerBox.height <=
            windowSize.height - safeAreaInsets.bottom,
        }
      })
      .toEqual({
        isHeaderBelowTopInset: true,
        isHeaderAboveText: true,
        isFooterBelowText: true,
        isFooterAboveBottomInset: true,
      })
  })
})
