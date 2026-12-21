import { expect } from "@playwright/test"
import {
  expectSpineItemsInViewport,
  turnRight,
  waitForSpineItemReady,
} from "../utils"
import { readSettledPagination } from "../utils/pagination"
import { getReader } from "../utils/reader"
import { test } from "../utils/test"

test.describe("Given a reader that shows a book the user has read into", () => {
  test("shows the next book it loads at its start, with none of the previous book left", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 600, height: 600 })
    await page.goto(`http://localhost:3333/tests/book-switch/index.html`)
    await waitForSpineItemReady(page, [0])
    await turnRight({ page })

    const paginationOfPreviousBook = await readSettledPagination(page)
    const reader = await getReader(page)
    const nextBook = await page.evaluate((reader) => {
      // @ts-expect-error set by the scenario
      window.loadNextBook()

      return { numberOfSpineItems: reader.book?.manifest.spineItems.length }
    }, reader)

    await waitForSpineItemReady(page, [0])

    const paginationOfNextBook = await readSettledPagination(page)

    await expectSpineItemsInViewport({ page, indexes: [0] })

    expect({
      previousBookReadInto: paginationOfPreviousBook.spineItemIndex,
      nextBookBegin: paginationOfNextBook.spineItemIndex,
      spines: await page.locator(".prose-reader-spine").count(),
      spineItems: await page.locator(".spineItem").count(),
    }).toEqual({
      previousBookReadInto: expect.any(Number),
      nextBookBegin: 0,
      spines: 1,
      spineItems: nextBook.numberOfSpineItems,
    })
    expect(paginationOfPreviousBook.spineItemIndex).toBeGreaterThan(0)
  })
})
