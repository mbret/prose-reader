import { expect, type Page } from "@playwright/test"
import {
  getLongChapterIndex,
  navigateToPageOfSpineItem,
  navigateToSpineItem,
  updateSettings,
  waitForSpineItemReady,
  waitForSpineItemUnloaded,
} from "../../utils"
import {
  layOutAndSettle,
  readSettledBeginWithReadingPosition,
  waitForSettledOnCurrentLayout,
} from "../../utils/pagination"
import { getReader } from "../../utils/reader"
import { test } from "../../utils/test"
import { isCfiPositionVisible } from "../../utils/visibility"

/**
 * A chapter of text, read by scrolling, is one column as tall as its text. In
 * columns side by side, as in a book whose pages turn, a scroll down would
 * pass over every page of the chapter after its first.
 */

const url = "http://localhost:3333/tests/layout/scrolled-text/index.html"

const portrait = { width: 536, height: 842 }
const landscape = { width: 1000, height: 600 }

const waysToScroll = [
  {
    way: "a book that asks to be scrolled",
    query: "flow=scrolled-continuous",
  },
  {
    way: "a book of pages that the app scrolls",
    query: "pageTurnMode=scrollable",
  },
]

const openLongChapter = async (
  page: Page,
  {
    query,
    viewportSize = portrait,
  }: { query: string; viewportSize?: { width: number; height: number } },
) => {
  await page.setViewportSize(viewportSize)
  await page.goto(`${url}?${query}`)

  const chapterIndex = await getLongChapterIndex(page)

  await navigateToSpineItem({ page, index: chapterIndex })
  await waitForSpineItemReady(page, [chapterIndex])
  await waitForSettledOnCurrentLayout(page)

  return chapterIndex
}

/**
 * How a loaded chapter is laid out. `textBox` is the smallest box around its
 * paragraphs, in the frame: it shows whether any of the text is outside of the
 * frame, wherever the browser put it.
 */
const readChapterLayout = async (page: Page, chapterIndex: number) =>
  (await getReader(page)).evaluate((reader, chapterIndex) => {
    const spineItem = reader.book.spineItemsManager.get(chapterIndex)
    const frame = spineItem?.renderer.getDocumentFrame()
    const paragraphs = Array.from(
      spineItem?.loadedDocument?.querySelectorAll("p") ?? [],
    )

    if (!spineItem || !frame || paragraphs.length === 0) {
      throw new Error("the chapter has no loaded document with paragraphs")
    }

    const { width, height } = frame.getBoundingClientRect()
    const boxes = paragraphs.flatMap((paragraph) =>
      Array.from(paragraph.getClientRects()),
    )

    return {
      frame: { width, height },
      spineItem: {
        width: spineItem.layoutInfo.width,
        height: spineItem.layoutInfo.height,
      },
      textBox: {
        left: Math.min(...boxes.map(({ left }) => left)),
        top: Math.min(...boxes.map(({ top }) => top)),
        right: Math.max(...boxes.map(({ right }) => right)),
        bottom: Math.max(...boxes.map(({ bottom }) => bottom)),
      },
      numberOfPages: spineItem.pageGeometry.numberOfPages,
    }
  }, chapterIndex)

/** The cfi of the text of a chapter's last paragraph, and how far down it is. */
const readLastParagraph = async (page: Page, chapterIndex: number) =>
  (await getReader(page)).evaluate((reader, chapterIndex) => {
    const spineItem = reader.book.spineItemsManager.get(chapterIndex)
    const paragraph = Array.from(
      spineItem?.loadedDocument?.querySelectorAll("p") ?? [],
    ).pop()
    const text = Array.from(paragraph?.childNodes ?? []).find(
      (node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim(),
    )

    if (!spineItem || !paragraph || !text) {
      throw new Error("the chapter has no last paragraph with text")
    }

    return {
      cfi: reader.book.cfi.generateCfiForSpineItemPage({
        spineItem: spineItem.item,
        pageNode: { node: text, offset: 0 },
      }),
      top: paragraph.getBoundingClientRect().top,
    }
  }, chapterIndex)

/** Scrolls the reader by a distance, as the user does. */
const scrollBy = async (page: Page, distance: number) =>
  (await getReader(page)).evaluate((reader, distance) => {
    const scrollElement =
      reader.book.navigator.scrollNavigationController.value.element

    if (!scrollElement) throw new Error("the reader has no scroll element")

    scrollElement.scrollBy({ top: distance })
  }, distance)

for (const { way, query } of waysToScroll) {
  test.describe(`Given a long chapter of ${way}`, () => {
    test("should be one column of text, a page wide and as tall as the text", async ({
      page,
    }) => {
      const chapterIndex = await openLongChapter(page, { query })
      const { frame, spineItem, textBox, numberOfPages } =
        await readChapterLayout(page, chapterIndex)

      expect(frame.width).toBe(portrait.width)
      expect(frame.height).toBeGreaterThan(portrait.height * 5)
      expect(spineItem).toEqual(frame)
      expect(textBox.left).toBeGreaterThanOrEqual(0)
      expect(textBox.top).toBeGreaterThanOrEqual(0)
      expect(textBox.right).toBeLessThanOrEqual(frame.width)
      expect(textBox.bottom).toBeLessThanOrEqual(frame.height)
      // The chapter ends with its text, and the margin after it.
      expect(frame.height - textBox.bottom).toBeLessThan(100)
      expect(numberOfPages).toBe(Math.ceil(frame.height / portrait.height))
    })

    test("should show its end once the user scrolls there, and report the page and the progress", async ({
      page,
    }) => {
      const chapterIndex = await openLongChapter(page, { query })
      const lastParagraph = await readLastParagraph(page, chapterIndex)
      const atChapterStart = await readSettledBeginWithReadingPosition(page)

      expect(await isCfiPositionVisible(page, lastParagraph.cfi)).toBe(false)

      await scrollBy(page, lastParagraph.top - portrait.height / 2)

      await expect
        .poll(() => isCfiPositionVisible(page, lastParagraph.cfi))
        .toBe(true)
      await expect
        .poll(async () => {
          const { spineItemIndex, pageIndex, readingPosition } =
            await readSettledBeginWithReadingPosition(page)

          return {
            spineItemIndex,
            isPastFifthPage: pageIndex !== undefined && pageIndex > 4,
            hasProgressed:
              (readingPosition.percentageEstimateOfBook ?? 0) >
              (atChapterStart.readingPosition.percentageEstimateOfBook ?? 0),
            readingPositionStatus: readingPosition.status,
          }
        })
        .toEqual({
          spineItemIndex: chapterIndex,
          isPastFifthPage: true,
          hasProgressed: true,
          readingPositionStatus: "success",
        })
    })

    test("should fill the width of a landscape screen, with no spread", async ({
      page,
    }) => {
      const chapterIndex = await openLongChapter(page, {
        query,
        viewportSize: landscape,
      })
      const { frame, spineItem, textBox } = await readChapterLayout(
        page,
        chapterIndex,
      )

      expect(spineItem).toEqual(frame)
      expect(frame.width).toBe(landscape.width)
      expect(textBox.right - textBox.left).toBeGreaterThan(landscape.width / 2)
    })
  })
}

test.describe("Given a long chapter written vertically, in a book that the app scrolls", () => {
  test("should be pages the size of the screen, one below the other", async ({
    page,
  }) => {
    const chapterIndex = await openLongChapter(page, {
      query: "book=vertical-rl&pageTurnMode=scrollable",
    })
    const { frame, spineItem, textBox, numberOfPages } =
      await readChapterLayout(page, chapterIndex)

    expect(numberOfPages).toBeGreaterThan(5)
    expect(frame).toEqual({
      width: portrait.width,
      height: portrait.height * numberOfPages,
    })
    expect(spineItem).toEqual(frame)
    expect(textBox.left).toBeGreaterThanOrEqual(0)
    expect(textBox.right).toBeLessThanOrEqual(frame.width)
    expect(textBox.bottom).toBeLessThanOrEqual(frame.height)
    expect(textBox.bottom).toBeGreaterThan(
      portrait.height * (numberOfPages - 1),
    )
  })
})

test.describe("Given a long chapter of a book of pages", () => {
  test.describe("When the app scrolls the book, then turns its pages again", () => {
    test("should be one column, then the pages it was", async ({ page }) => {
      const chapterIndex = await openLongChapter(page, { query: "" })
      const inPages = await readChapterLayout(page, chapterIndex)

      expect(inPages.frame.height).toBe(portrait.height)
      expect(inPages.numberOfPages).toBeGreaterThan(5)

      await updateSettings({ page, settings: { pageTurnMode: "scrollable" } })

      await expect
        .poll(async () => (await readChapterLayout(page, chapterIndex)).frame)
        .toEqual({
          width: portrait.width,
          height: expect.any(Number),
        })
      expect(
        (await readChapterLayout(page, chapterIndex)).frame.height,
      ).toBeGreaterThan(portrait.height * 5)

      await updateSettings({ page, settings: { pageTurnMode: "controlled" } })

      await expect
        .poll(() => readChapterLayout(page, chapterIndex))
        .toEqual(inPages)
    })
  })
})

test.describe("Given a book of pages open in the middle of a long chapter", () => {
  test.describe("When the app scrolls the book, then turns its pages again", () => {
    test("should show the text the page started with after each change", async ({
      page,
    }) => {
      const chapterIndex = await openLongChapter(page, { query: "" })

      await navigateToPageOfSpineItem({
        page,
        spineItemIndex: chapterIndex,
        pageIndex: 6,
      })

      const { cfi: startOfPage } =
        await readSettledBeginWithReadingPosition(page)

      await layOutAndSettle(page, { settings: { pageTurnMode: "scrollable" } })

      await expect
        .poll(() => isCfiPositionVisible(page, startOfPage))
        .toBe(true)
      expect(
        (await readSettledBeginWithReadingPosition(page)).spineItemIndex,
      ).toBe(chapterIndex)

      await layOutAndSettle(page, { settings: { pageTurnMode: "controlled" } })

      await expect
        .poll(() => readSettledBeginWithReadingPosition(page))
        .toMatchObject({ spineItemIndex: chapterIndex, pageIndex: 6 })
      expect(await isCfiPositionVisible(page, startOfPage)).toBe(true)
    })
  })
})

test.describe("Given a long chapter the user scrolled through, unloaded since", () => {
  test.describe("When the app turns pages again", () => {
    test("should take one page until it loads again, not the height of the column it was", async ({
      page,
    }) => {
      const chapterIndex = await openLongChapter(page, {
        query: "pageTurnMode=scrollable",
      })
      const readHeightOfChapter = async () =>
        (await getReader(page)).evaluate(
          (reader, chapterIndex) =>
            reader.book.spineItemsManager.get(chapterIndex)?.layoutInfo.height,
          chapterIndex,
        )

      expect(await readHeightOfChapter()).toBeGreaterThan(portrait.height * 5)

      await navigateToSpineItem({ page, index: chapterIndex + 2 })
      await waitForSpineItemUnloaded(page, [chapterIndex])

      expect(
        await readHeightOfChapter(),
        "the height that an unloaded chapter keeps while the book scrolls",
      ).toBeGreaterThan(portrait.height * 5)

      await updateSettings({ page, settings: { pageTurnMode: "controlled" } })

      await expect.poll(readHeightOfChapter).toBe(portrait.height)
    })
  })
})
