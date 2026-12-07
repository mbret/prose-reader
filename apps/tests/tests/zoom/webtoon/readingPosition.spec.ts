import { expect } from "@playwright/test"
import type { ReadingPosition, UnboundSpinePosition } from "@prose-reader/core"
import { navigateTo, waitForSpineItemReady } from "../../utils"
import { waitForSettled } from "../../utils/pagination"
import { getReader } from "../../utils/reader"
import { test } from "../../utils/test"

const url = "http://localhost:3333/tests/zoom/webtoon/index.html"

/**
 * The pages of a chapter of this book that scrolls are as tall as the
 * viewport, at the chapter's top. One viewport down a chapter more than two
 * viewports tall, the chapter fills the viewport and none of its pages shows.
 */
test.describe("Given a book that scrolls, with chapters taller than the viewport", () => {
  test("a position one viewport down a chapter is on the chapter's first page, for pagination and the reading position, which is a success there", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 536, height: 842 })
    await page.goto(url)
    await waitForSpineItemReady(page, [0])
    await waitForSettled(page)

    const reader = await getReader(page)
    const { offset, chapterHeight, viewportHeight } = await reader.evaluate(
      (reader) => {
        const { top, height } = reader.spine.getSpineItemSpineLayoutInfo(0)
        const viewportHeight = reader.viewport.absoluteViewport.height

        return {
          offset: top + viewportHeight,
          chapterHeight: height,
          viewportHeight,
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
          value: { x: 0, y: offset } as UnboundSpinePosition,
        },
      },
    })

    // The settled result and the reading position, read together.
    const handle = await page.waitForFunction((reader) => {
      const { isSettled, begin } = reader.pagination.state

      if (!isSettled) return undefined

      let readingPosition: ReadingPosition | undefined
      // Replays the current one, synchronously.
      reader.navigation.readingPosition$
        .subscribe((value) => {
          readingPosition = value
        })
        .unsubscribe()

      return {
        spineItemIndex: begin.spineItemIndex,
        pageIndex: begin.pageIndexInSpineItem,
        cfi: begin.cfi,
        isRootCfi: reader.cfi.parseCfi(begin.cfi)?.isRootCfi,
        readingPosition: {
          status: readingPosition?.status,
          cfi: readingPosition?.cfi,
        },
      }
    }, reader)
    const position = await handle.jsonValue()

    expect(position?.spineItemIndex, "the first chapter is shown").toBe(0)
    expect(position?.pageIndex, "the pagination begins on its first page").toBe(
      0,
    )
    expect(position?.isRootCfi, "the page has a first visible node").toBe(false)
    expect(
      position?.readingPosition,
      "the reading position is a success on that page",
    ).toEqual({ status: "success", cfi: position?.cfi })
  })
})
