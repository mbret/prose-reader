import { expect, type Page } from "@playwright/test"
import {
  getLongChapterIndex,
  navigateTo,
  navigateToSpineItem,
  waitForSpineItemReady,
} from "../../utils"
import {
  readSettledPagination,
  waitForSettledOnCurrentLayout,
} from "../../utils/pagination"
import { getReader } from "../../utils/reader"
import { test } from "../../utils/test"
import { readCfiPositionInWindow } from "../../utils/visibility"

/**
 * In a book that scrolls, a place in the text is a line, wherever it is in its
 * chapter. The reader goes to it with the line at the top of the screen, below
 * the top margin of the page.
 */

const url = "http://localhost:3333/tests/layout/scrolled-text/index.html"

/** The default `pageMarginTop`. */
const PAGE_MARGIN_TOP = 24

const openLongChapter = async (page: Page, query = "") => {
  await page.setViewportSize({ width: 536, height: 842 })
  await page.goto(`${url}?pageTurnMode=scrollable${query}`)

  const chapterIndex = await getLongChapterIndex(page)

  await navigateToSpineItem({ page, index: chapterIndex })
  await waitForSpineItemReady(page, [chapterIndex])
  await waitForSettledOnCurrentLayout(page)

  return chapterIndex
}

/**
 * The cfi of the text of the paragraph at a share of a chapter's paragraphs,
 * from 0, its first one, to 1, its last one.
 */
const readCfiOfParagraph = async (
  page: Page,
  chapterIndex: number,
  shareOfParagraphs: number,
) =>
  (await getReader(page)).evaluate(
    (reader, { chapterIndex, shareOfParagraphs }) => {
      const spineItem = reader.book.spineItemsManager.get(chapterIndex)
      const texts = Array.from(
        spineItem?.loadedDocument?.querySelectorAll("p") ?? [],
      ).flatMap(
        (paragraph) =>
          Array.from(paragraph.childNodes).find(
            (node) =>
              node.nodeType === Node.TEXT_NODE && node.textContent?.trim(),
          ) ?? [],
      )
      const text = texts[Math.round((texts.length - 1) * shareOfParagraphs)]

      if (!spineItem || !text) throw new Error("the chapter has no paragraph")

      return reader.book.cfi.generateCfiForSpineItemPage({
        spineItem: spineItem.item,
        pageNode: { node: text, offset: 0 },
      })
    },
    { chapterIndex, shareOfParagraphs },
  )

const goToCfi = async (page: Page, cfi: string) => {
  await navigateTo({
    page,
    navigation: { target: { type: "cfi", value: cfi } },
  })
  await waitForSettledOnCurrentLayout(page)
}

/** How far down a chapter the top of the screen is, in pixels. */
const readDistanceDownChapter = async (page: Page, chapterIndex: number) =>
  (await getReader(page)).evaluate(
    ({ navigation, book }, chapterIndex) =>
      navigation.getNavigation().position.y -
      book.spine.getSpineItemSpineLayoutInfo(chapterIndex).top,
    chapterIndex,
  )

/** How far from the top of the window the text at a cfi is, in pixels. */
const readTopInWindow = async (page: Page, cfi: string) => {
  const position = await readCfiPositionInWindow(page, cfi)

  return typeof position === "string" ? position : position.y
}

const expectLineBelowTopMargin = async (page: Page, cfi: string) => {
  await expect
    .poll(async () => {
      const top = await readTopInWindow(page, cfi)

      return typeof top === "string" ? top : Math.abs(top - PAGE_MARGIN_TOP)
    }, "how far the line is from the top margin of the page")
    // The box of a line is taller than its text.
    .toBeLessThan(5)
}

test.describe("Given a long chapter of a book that scrolls", () => {
  test("a cfi in the middle of it takes the reader to its line", async ({
    page,
  }) => {
    const chapterIndex = await openLongChapter(page)
    const cfi = await readCfiOfParagraph(page, chapterIndex, 0.5)

    expect(await readTopInWindow(page, cfi)).toBeGreaterThan(842)

    await goToCfi(page, cfi)

    await expectLineBelowTopMargin(page, cfi)
  })

  test("a cfi of its last paragraph takes the reader to its line, above the chapter that follows", async ({
    page,
  }) => {
    const chapterIndex = await openLongChapter(page)
    const cfi = await readCfiOfParagraph(page, chapterIndex, 1)

    await goToCfi(page, cfi)

    await expectLineBelowTopMargin(page, cfi)
  })

  test("a cfi of its first line takes the reader to its start, with the space above that line", async ({
    page,
  }) => {
    const chapterIndex = await openLongChapter(page)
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
    const chapterIndex = await openLongChapter(page)
    const cfi = await readCfiOfParagraph(page, chapterIndex, 0.5)

    await page.goto(
      `${url}?pageTurnMode=scrollable&cfi=${encodeURIComponent(cfi)}`,
    )
    await waitForSpineItemReady(page, [chapterIndex])
    await waitForSettledOnCurrentLayout(page)

    await expectLineBelowTopMargin(page, cfi)
  })
})
