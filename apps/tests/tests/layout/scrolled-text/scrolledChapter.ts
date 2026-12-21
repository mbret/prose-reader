import type { Page } from "@playwright/test"
import {
  getLongChapterIndex,
  navigateToSpineItem,
  waitForSpineItemReady,
} from "../../utils"
import { waitForSettledOnCurrentLayout } from "../../utils/pagination"
import { getReader } from "../../utils/reader"
import { readCfiPositionInWindow } from "../../utils/visibility"

const url = "http://localhost:3333/tests/layout/scrolled-text/index.html"

export const portrait = { width: 536, height: 842 }

/** The default `pageMarginTop`. */
export const PAGE_MARGIN_TOP = 24

/** Opens the book the way the query asks, see `index.tsx`. */
export const openBook = async (
  page: Page,
  {
    query,
    viewportSize = portrait,
  }: { query: string; viewportSize?: { width: number; height: number } },
) => {
  await page.setViewportSize(viewportSize)
  await page.goto(`${url}?${query}`)
}

/** Opens the book at the start of a chapter of many screens. */
export const openLongChapter = async (
  page: Page,
  options: Parameters<typeof openBook>[1],
) => {
  await openBook(page, options)

  const chapterIndex = await getLongChapterIndex(page)

  await navigateToSpineItem({ page, index: chapterIndex })
  await waitForSpineItemReady(page, [chapterIndex])
  await waitForSettledOnCurrentLayout(page)

  return chapterIndex
}

/** Opens the book at a cfi of a chapter, and waits for the chapter there. */
export const openAtCfi = async (
  page: Page,
  { cfi, chapterIndex }: { cfi: string; chapterIndex: number },
) => {
  await openBook(page, {
    query: `pageTurnMode=scrollable&cfi=${encodeURIComponent(cfi)}`,
  })
  await waitForSpineItemReady(page, [chapterIndex])
  await waitForSettledOnCurrentLayout(page)
}

/** Scrolls the reader by a distance, as the user does. */
export const scrollBy = async (page: Page, distance: number) =>
  (await getReader(page)).evaluate((reader, distance) => {
    const scrollElement =
      reader.book.navigator.scrollNavigationController.value.element

    if (!scrollElement) throw new Error("the reader has no scroll element")

    scrollElement.scrollBy({ top: distance })
  }, distance)

/**
 * The cfi of the text of the paragraph at a share of a chapter's paragraphs,
 * from 0, its first one, to 1, its last one.
 */
export const readCfiOfParagraph = async (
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

/** How far down a chapter the top of the screen is, in pixels. */
export const readDistanceDownChapter = async (
  page: Page,
  chapterIndex: number,
) =>
  (await getReader(page)).evaluate(
    ({ navigation, book }, chapterIndex) =>
      navigation.getNavigation().position.y -
      book.spine.getSpineItemSpineLayoutInfo(chapterIndex).top,
    chapterIndex,
  )

/** How far from the top of the window the text at a cfi is, in pixels. */
export const readTopInWindow = async (page: Page, cfi: string) => {
  const position = await readCfiPositionInWindow(page, cfi)

  if (typeof position === "string") throw new Error(position)

  return position.y
}
