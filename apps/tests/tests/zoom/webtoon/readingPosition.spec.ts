import { expect } from "@playwright/test"
import type { UnboundSpinePosition } from "@prose-reader/core"
import { navigateTo, waitForSpineItemReady } from "../../utils"
import {
  readSettledBeginWithReadingPosition,
  waitForSettled,
} from "../../utils/pagination"
import { getReader } from "../../utils/reader"
import { test } from "../../utils/test"

const url = "http://localhost:3333/tests/zoom/webtoon/index.html"

/**
 * A page of a chapter of this book that scrolls is as tall as the viewport,
 * and the pages go down the chapter.
 */
test.describe("Given a book that scrolls, with chapters taller than the viewport", () => {
  test("a navigation a viewport down a chapter begins on the chapter's second page, where the reading position is a success", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 536, height: 842 })
    await page.goto(url)
    await waitForSpineItemReady(page, [0])
    await waitForSettled(page)

    const reader = await getReader(page)
    const { top, chapterHeight, viewportHeight } = await reader.evaluate(
      (reader) => {
        const { top, height } = reader.spine.getSpineItemSpineLayoutInfo(0)

        return {
          top,
          chapterHeight: height,
          viewportHeight: reader.viewport.absoluteViewport.height,
        }
      },
    )

    expect(
      chapterHeight,
      "the first chapter is more than two viewports tall",
    ).toBeGreaterThan(2 * viewportHeight)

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
      "the reading position is a success where that page begins",
    ).toEqual({ status: "success", cfi })
  })
})
