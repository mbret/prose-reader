import { expect } from "@playwright/test"
import {
  goToLongChapter,
  navigateToPageOfSpineItem,
  readChapterTitleOfBeginPage,
} from "../../utils"
import { readSettledPagination, waitForSettled } from "../../utils/pagination"
import { getReader } from "../../utils/reader"
import { test } from "../../utils/test"
import { readTextBoxOfBeginPage } from "../../utils/visibility"

const url =
  "http://localhost:3333/tests/pageHeaderAndFooter/react-reader/index.html"
const windowSize = { width: 600, height: 800 }

test.describe("Given a reflowable book whose page margins can hold a line, in react-reader", () => {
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

    const header = page.getByText(await readChapterTitleOfBeginPage(page), {
      exact: true,
    })
    const footer = page.getByText(/^\d+ pages left in chapter · \d+%$/)

    await expect(header).toBeVisible()
    await expect(footer).toBeVisible()

    const pageVerticalMargin = await (await getReader(page)).evaluate(
      (reader) => reader.settings.values.pageVerticalMargin,
    )
    const textBox = await readTextBoxOfBeginPage(page)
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
        top: pageVerticalMargin,
        bottom: windowSize.height - pageVerticalMargin,
      },
    })
  })
})
