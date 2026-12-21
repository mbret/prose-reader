import { expect, type Page } from "@playwright/test"
import { navigateTo } from "../../utils"
import {
  readSettledPagination,
  waitForSettledOnCurrentLayout,
} from "../../utils/pagination"
import { test } from "../../utils/test"
import {
  openAtCfi,
  openLongChapter,
  PAGE_MARGIN_TOP,
  readCfiOfParagraph,
  readDistanceDownChapter,
  readTopInWindow,
} from "./scrolledChapter"

/**
 * In a book that scrolls, a place in the text is a line, wherever it is in its
 * chapter. The reader goes to it with the line at the top of the screen, below
 * the top margin of the page.
 */

const scrollable = { query: "pageTurnMode=scrollable" }

const goToCfi = async (page: Page, cfi: string) => {
  await navigateTo({
    page,
    navigation: { target: { type: "cfi", value: cfi } },
  })
  await waitForSettledOnCurrentLayout(page)
}

const expectLineBelowTopMargin = async (page: Page, cfi: string) => {
  await expect
    .poll(
      async () =>
        Math.abs((await readTopInWindow(page, cfi)) - PAGE_MARGIN_TOP),
      "how far the line is from the top margin of the page",
    )
    // The box of a line is taller than its text.
    .toBeLessThan(5)
}

test.describe("Given a long chapter of a book that scrolls", () => {
  test("a cfi in the middle of it takes the reader to its line", async ({
    page,
  }) => {
    const chapterIndex = await openLongChapter(page, scrollable)
    const cfi = await readCfiOfParagraph(page, chapterIndex, 0.5)

    expect(await readTopInWindow(page, cfi)).toBeGreaterThan(842)

    await goToCfi(page, cfi)

    await expectLineBelowTopMargin(page, cfi)
  })

  test("a cfi of its last paragraph takes the reader to its line, above the chapter that follows", async ({
    page,
  }) => {
    const chapterIndex = await openLongChapter(page, scrollable)
    const cfi = await readCfiOfParagraph(page, chapterIndex, 1)

    await goToCfi(page, cfi)

    await expectLineBelowTopMargin(page, cfi)
  })

  test("a cfi of its first line takes the reader to its start, with the space above that line", async ({
    page,
  }) => {
    const chapterIndex = await openLongChapter(page, scrollable)
    const { cfi: cfiOfFirstLine } = await readSettledPagination(page)

    await goToCfi(page, await readCfiOfParagraph(page, chapterIndex, 0.5))

    expect(await readDistanceDownChapter(page, chapterIndex)).toBeGreaterThan(
      842,
    )

    await goToCfi(page, cfiOfFirstLine)

    expect(await readDistanceDownChapter(page, chapterIndex)).toBe(0)
  })
})

test.describe("Given a book that scrolls, saved in the middle of a long chapter", () => {
  test("opens on the line it was saved at, once the chapter has loaded", async ({
    page,
  }) => {
    const chapterIndex = await openLongChapter(page, scrollable)
    const cfi = await readCfiOfParagraph(page, chapterIndex, 0.5)

    await openAtCfi(page, { cfi, chapterIndex })

    await expectLineBelowTopMargin(page, cfi)
  })
})
