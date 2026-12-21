import { expect, type Page } from "@playwright/test"
import { waitForSpineItemReady } from "../../utils"
import {
  layOutAndSettle,
  readSettledBeginWithReadingPosition,
  resizeAndSettle,
  waitForSettledOnCurrentLayout,
} from "../../utils/pagination"
import { getReader } from "../../utils/reader"
import { test } from "../../utils/test"
import {
  openAtCfi,
  openBook,
  openLongChapter,
  PAGE_MARGIN_TOP,
  portrait,
  readDistanceDownChapter,
  readTopInWindow,
  scrollBy,
} from "./scrolledChapter"

/**
 * In a book that scrolls, the reading position is the line at the top of the
 * screen, below the top margin of the page, and not the start of a page that
 * no one sees. A layout that moves the text, as a new font size does, brings
 * the reader back to that line.
 */

/** More than a line of the book, and less than two. */
const ABOUT_A_LINE = 30

const readReadingPosition = async (page: Page) =>
  (await readSettledBeginWithReadingPosition(page)).readingPosition

/** Whole pixels: WebKit scrolls by no less. */
const FEW_SCREENS = Math.round(3.4 * portrait.height)

/** Opens a long chapter and scrolls a few screens into it, as the user does. */
const scrollIntoLongChapter = async (page: Page) => {
  const chapterIndex = await openLongChapter(page, {
    query: "pageTurnMode=scrollable",
  })
  const { cfi: cfiOfStart } = await readReadingPosition(page)

  await scrollBy(page, FEW_SCREENS)

  await expect
    .poll(async () => (await readReadingPosition(page)).cfi)
    .not.toBe(cfiOfStart)
  await waitForSettledOnCurrentLayout(page)

  const { cfi } = await readReadingPosition(page)

  return { chapterIndex, cfi, topOfLine: await readTopInWindow(page, cfi) }
}

const readSpineItemIndexOfReadingPosition = async (page: Page) => {
  const { cfi } = await readReadingPosition(page)

  return (await getReader(page)).evaluate(
    ({ book }, cfi) =>
      book.cfi.resolveCfi(book.cfi.parseCfi(cfi)).spineItem?.index,
    cfi,
  )
}

const expectLineAt = (page: Page, cfi: string, top: number) =>
  expect
    .poll(
      async () => Math.abs((await readTopInWindow(page, cfi)) - top),
      "how far the line is from where it was on screen",
    )
    .toBeLessThan(2)

test.describe("Given a book that the user scrolled into a long chapter", () => {
  test("the reading position is the line at the top of the screen, and the progress follows the scroll", async ({
    page,
  }) => {
    const { chapterIndex, topOfLine } = await scrollIntoLongChapter(page)

    expect(Math.abs(topOfLine - PAGE_MARGIN_TOP)).toBeLessThan(ABOUT_A_LINE)

    const before = await readReadingPosition(page)

    await scrollBy(page, 100)

    await expect
      .poll(
        async () => (await readReadingPosition(page)).percentageEstimateOfBook,
      )
      .toBeGreaterThan(before.percentageEstimateOfBook)

    const after = await readReadingPosition(page)

    expect(after.status).toBe("success")
    expect(
      Math.abs((await readTopInWindow(page, after.cfi)) - PAGE_MARGIN_TOP),
    ).toBeLessThan(ABOUT_A_LINE)
    expect(await readDistanceDownChapter(page, chapterIndex)).toBeCloseTo(
      FEW_SCREENS + 100,
      0,
    )
  })

  test("the book opened again at the reading position shows the same line at the top", async ({
    page,
  }) => {
    const { chapterIndex, cfi } = await scrollIntoLongChapter(page)

    await openAtCfi(page, { cfi, chapterIndex })

    await expect
      .poll(async () =>
        Math.abs((await readTopInWindow(page, cfi)) - PAGE_MARGIN_TOP),
      )
      // The box of a line is taller than its text.
      .toBeLessThan(5)
  })

  test("the line stays in its place on screen each time the size of the text changes", async ({
    page,
  }) => {
    const { chapterIndex, cfi, topOfLine } = await scrollIntoLongChapter(page)
    const distance = await readDistanceDownChapter(page, chapterIndex)

    for (const fontScale of [1.2, 1.5, 0.8]) {
      await layOutAndSettle(page, { settings: { fontScale } })

      await expectLineAt(page, cfi, topOfLine)
      expect((await readReadingPosition(page)).cfi).toBe(cfi)
    }

    expect(
      Math.abs((await readDistanceDownChapter(page, chapterIndex)) - distance),
      "the text of another size has the line at another place of the chapter",
    ).toBeGreaterThan(portrait.height / 4)

    await layOutAndSettle(page, { settings: { fontScale: 1 } })

    await expectLineAt(page, cfi, topOfLine)
    expect(await readDistanceDownChapter(page, chapterIndex)).toBeCloseTo(
      distance,
      0,
    )
  })

  test("the line stays in its place on screen when the window takes another width, and back", async ({
    page,
  }) => {
    const { cfi, topOfLine } = await scrollIntoLongChapter(page)

    await resizeAndSettle(page, { width: 1000, height: 600 })

    await expectLineAt(page, cfi, topOfLine)

    await resizeAndSettle(page, portrait)

    await expectLineAt(page, cfi, topOfLine)
  })

  test("the line is on the page shown when the app turns pages, and back in its place when it scrolls again", async ({
    page,
  }) => {
    const { chapterIndex, cfi, topOfLine } = await scrollIntoLongChapter(page)

    await layOutAndSettle(page, { settings: { pageTurnMode: "controlled" } })

    await expect
      .poll(async () => {
        const top = await readTopInWindow(page, cfi)

        return top > 0 && top < portrait.height
      }, "whether the line is on the page shown")
      .toBe(true)
    expect(
      (await readSettledBeginWithReadingPosition(page)).spineItemIndex,
    ).toBe(chapterIndex)

    await layOutAndSettle(page, { settings: { pageTurnMode: "scrollable" } })

    await expectLineAt(page, cfi, topOfLine)
  })
})

test.describe("Given a book that scrolls, with a cover of fixed layout before a chapter of text", () => {
  for (const { shareOfCoverAboveScreen, name, spineItemIndex } of [
    {
      shareOfCoverAboveScreen: 0.4,
      name: "the cover while it is what the screen shows most",
      spineItemIndex: 0,
    },
    {
      shareOfCoverAboveScreen: 0.8,
      name: "a line of the chapter once the cover is almost gone",
      spineItemIndex: 1,
    },
  ]) {
    test(`the reading position is ${name}`, async ({ page }) => {
      await openBook(page, {
        query: "pageTurnMode=scrollable&fixedLayoutCover=true",
      })
      await waitForSpineItemReady(page, [0])
      await waitForSettledOnCurrentLayout(page)

      const distanceThatShowsChapter = 50

      await scrollBy(page, distanceThatShowsChapter)
      await waitForSpineItemReady(page, [0, 1])
      await waitForSettledOnCurrentLayout(page)

      await scrollBy(
        page,
        Math.round(shareOfCoverAboveScreen * portrait.height) -
          distanceThatShowsChapter,
      )
      await waitForSettledOnCurrentLayout(page)

      await expect
        .poll(() => readSpineItemIndexOfReadingPosition(page))
        .toBe(spineItemIndex)
    })
  }
})
