import { expect, type Page } from "@playwright/test"
import type { UnboundSpinePosition } from "@prose-reader/core"
import {
  navigateTo,
  navigateToPageOfSpineItem,
  waitForSpineItemReady,
} from "../../utils"
import {
  readSettledBeginWithReadingPosition,
  waitForSettled,
} from "../../utils/pagination"
import { getReader } from "../../utils/reader"
import { test } from "../../utils/test"

const url = "http://localhost:3333/tests/zoom/webtoon/index.html"

/** Opens the book on its first chapter, which is one image. */
const openOnFirstChapter = async (page: Page) => {
  await page.setViewportSize({ width: 536, height: 842 })
  await page.goto(url)
  await waitForSpineItemReady(page, [0])
  await waitForSettled(page)

  const reader = await getReader(page)
  const firstChapter = await reader.evaluate((reader) => {
    const { top, height } = reader.spine.getSpineItemSpineLayoutInfo(0)

    return {
      top,
      chapterHeight: height,
      viewportHeight: reader.viewport.absoluteViewport.height,
    }
  })

  expect(
    firstChapter.chapterHeight,
    "the first chapter is more than two viewports tall",
  ).toBeGreaterThan(2 * firstChapter.viewportHeight)

  return firstChapter
}

/**
 * A page of a chapter of this book that scrolls is as tall as the viewport,
 * and the pages go down the chapter.
 */
test.describe("Given a book that scrolls, with chapters taller than the viewport", () => {
  test("a navigation a viewport down a chapter begins on the chapter's second page, where the reading position is a success", async ({
    page,
  }) => {
    const { top, viewportHeight } = await openOnFirstChapter(page)
    const atChapterStart = await readSettledBeginWithReadingPosition(page)

    await navigateTo({
      page,
      navigation: {
        target: {
          type: "position",
          // The navigation reaches the page as JSON, where any position is a
          // plain `{ x, y }`.
          value: { x: 0, y: top + viewportHeight } as UnboundSpinePosition,
        },
      },
    })

    const {
      spineItemIndex,
      pageIndex,
      cfi,
      navigationPositionInSpineItem,
      readingPosition,
    } = await readSettledBeginWithReadingPosition(page)

    expect(spineItemIndex, "the first chapter is shown").toBe(0)
    expect(
      navigationPositionInSpineItem.y,
      "the navigation is a viewport down the chapter",
    ).toBeCloseTo(viewportHeight, 0)
    expect(pageIndex, "pagination begins on the chapter's second page").toBe(1)
    expect(
      readingPosition,
      "the reading position is a success, with the cfi of pagination's begin edge",
    ).toMatchObject({ status: "success", cfi })
    /**
     * The chapter is one image, so every page of it has the image's cfi. The
     * progress tells the pages apart.
     */
    expect(
      readingPosition.percentageEstimateOfBook,
      "the reading position is past the start of the chapter",
    ).toBeGreaterThan(atChapterStart.readingPosition.percentageEstimateOfBook)
  })

  test("the last page of a chapter ends with the chapter", async ({ page }) => {
    const { chapterHeight, viewportHeight } = await openOnFirstChapter(page)
    const { numberOfPagesInSpineItem } =
      await readSettledBeginWithReadingPosition(page)

    await navigateToPageOfSpineItem({
      page,
      spineItemIndex: 0,
      pageIndex: numberOfPagesInSpineItem - 1,
    })

    const {
      spineItemIndex,
      pageIndex,
      cfi,
      navigationPositionInSpineItem,
      readingPosition,
    } = await readSettledBeginWithReadingPosition(page)

    expect(spineItemIndex, "the first chapter is shown").toBe(0)
    expect(
      navigationPositionInSpineItem.y + viewportHeight,
      "the view ends where the chapter ends",
    ).toBeCloseTo(chapterHeight, 0)
    expect(
      numberOfPagesInSpineItem,
      "the chapter has a page for each viewport of its height",
    ).toBe(Math.ceil(chapterHeight / viewportHeight))
    expect(pageIndex, "pagination begins on the chapter's last page").toBe(
      numberOfPagesInSpineItem - 1,
    )
    expect(
      readingPosition,
      "the reading position is a success, with the cfi of pagination's begin edge",
    ).toMatchObject({ status: "success", cfi })
  })
})
