import { expect, type Page } from "@playwright/test"
import { navigateToPageOfSpineItem, turnLeft, turnRight } from "../../utils"
import { layOutAndSettle, readSettledPagination } from "../../utils/pagination"
import type { TextDirectionBook } from "../../utils/scenarioBooks"
import { test } from "../../utils/test"
import {
  isCfiPositionVisible,
  readCfiPositionInWindow,
  readOffsetOfFirstCodeUnitOnScreen,
} from "../../utils/visibility"
import {
  ODD_SPREAD_WINDOW,
  SINGLE_PAGE_WINDOW,
  SPREAD_WINDOW,
} from "../../utils/windows"
import {
  addSpacersAroundTextOfShownChapter,
  cutShownChapterToParagraph,
  getScreenOfPage,
  goToLongChapterOfTextDirectionBook,
  goToPageOfChapter,
  moveSpaceBeforeText,
  openBook,
  readFirstShownNode,
  readFrameSizeOfShownChapter,
  readPagesOfRangeInShownChapter,
  readPagesOfShownSpineItem,
  readStartOfFirstShownPage,
  splitTextNodeOfShownChapter,
  startShownChapterWithBlankLinesOfPreformattedText,
  startShownChapterWithParagraph,
  startShownChapterWithTextBeforeInlineElement,
  tapAndReadTappedPage,
  turnScreensOfChapter,
} from "./pages"
import type { TappedPage } from "./tappedPage"

type Turn = (params: { page: Page }) => Promise<void>

type Size = { width: number; height: number }

type ChapterScreen =
  { pagesPerScreen: 1 } | { pagesPerScreen: 2; firstPageSide: "left" | "right" }

/** What tells the books of this scenario apart. */
type BookCase = {
  book: TextDirectionBook
  turnToNextPage: Turn
  turnToPreviousPage: Turn
  /** Where the page `pageIndex` is in its item, from the item's top-left. */
  getPagePosition: (
    pageIndex: number,
    sizes: { itemSize: Size; pageSize: Size },
  ) => { x: number; y: number }
  /** The size of the frame of a chapter that fills one page. */
  getFrameSizeOfOnePage: (sizes: { windowSize: Size; pageSize: Size }) => Size
  screenInSpread: ChapterScreen
  /**
   * What the hooks get for a tap at `TAP_POINT_IN_RIGHT_HALF_OF_SPREAD` on the
   * first screen of a chapter.
   */
  pageTappedInRightHalfOfSpread: Omit<NonNullable<TappedPage>, "spineItemIndex">
}

const BOOK_CASES: BookCase[] = [
  {
    book: "ltr",
    turnToNextPage: turnRight,
    turnToPreviousPage: turnLeft,
    getPagePosition: (pageIndex, { pageSize }) => ({
      x: pageIndex * pageSize.width,
      y: 0,
    }),
    getFrameSizeOfOnePage: ({ pageSize }) => pageSize,
    screenInSpread: { pagesPerScreen: 2, firstPageSide: "left" },
    pageTappedInRightHalfOfSpread: {
      spineItemPageIndex: 1,
      spineItemPagePosition: { x: 300, y: 300 },
      pageSize: { width: 600, height: 800 },
    },
  },
  {
    book: "rtl",
    turnToNextPage: turnLeft,
    turnToPreviousPage: turnRight,
    getPagePosition: (pageIndex, { itemSize, pageSize }) => ({
      x: itemSize.width - (pageIndex + 1) * pageSize.width,
      y: 0,
    }),
    getFrameSizeOfOnePage: ({ pageSize }) => pageSize,
    screenInSpread: { pagesPerScreen: 2, firstPageSide: "right" },
    pageTappedInRightHalfOfSpread: {
      spineItemPageIndex: 0,
      spineItemPagePosition: { x: 300, y: 300 },
      pageSize: { width: 600, height: 800 },
    },
  },
  {
    book: "vertical-rl",
    turnToNextPage: turnLeft,
    turnToPreviousPage: turnRight,
    getPagePosition: (pageIndex, { pageSize }) => ({
      x: 0,
      y: pageIndex * pageSize.height,
    }),
    getFrameSizeOfOnePage: ({ windowSize, pageSize }) => ({
      width: windowSize.width,
      height: pageSize.height,
    }),
    // A page of vertical writing is as wide as the spread, so a spread shows one.
    screenInSpread: { pagesPerScreen: 1 },
    pageTappedInRightHalfOfSpread: {
      spineItemPageIndex: 0,
      spineItemPagePosition: { x: 900, y: 300 },
      pageSize: { width: 1200, height: 800 },
    },
  },
]

const WINDOWS = [
  { name: "one page", window: SINGLE_PAGE_WINDOW },
  { name: "a spread", window: SPREAD_WINDOW },
  { name: "a spread of an odd width", window: ODD_SPREAD_WINDOW },
]

const TAP_POINT = { x: 200, y: 300 }
const TAP_POINT_IN_RIGHT_HALF_OF_SPREAD = { x: 900, y: 300 }

const LATIN_WORD = "Reader"
const LATIN_SENTENCE = "The quick brown fox jumps over the lazy dog."
const HEBREW_WORD = "קורא"
const HEBREW_SENTENCE = "השועל החום המהיר קופץ מעל הכלב העצלן."

/**
 * Paragraphs whose first character the reader can miss. A word can run
 * against the direction of its paragraph, as a Latin word does in Hebrew
 * text: its line then starts at the other edge of the word. A character can
 * be several code units: Firefox and WebKit give the box of some of them to
 * their last code unit.
 */
const PARAGRAPHS_WITH_FIRST_CHARACTER_TO_FIND = [
  {
    name: "a Latin word that starts a Hebrew paragraph",
    direction: "rtl",
    text: `${LATIN_WORD} ${HEBREW_SENTENCE}`,
  },
  {
    name: "a Hebrew word that starts a Latin paragraph",
    direction: "ltr",
    text: `${HEBREW_WORD} ${LATIN_SENTENCE}`,
  },
  {
    name: "an emoji",
    direction: "ltr",
    text: `\u{1F44D} ${LATIN_SENTENCE}`,
  },
  {
    name: "a letter and its accent",
    direction: "ltr",
    text: `e\u0301 ${LATIN_SENTENCE}`,
  },
] as const

/** Enough sentences to fill several pages of a single page window. */
const NUMBER_OF_SENTENCES_IN_LONG_QUOTE = 200

const PARAGRAPHS_THAT_QUOTE_AGAINST_THEIR_DIRECTION = [
  {
    name: "a Latin quote in a Hebrew paragraph",
    direction: "rtl",
    textBeforeQuote: `${HEBREW_SENTENCE} `,
    quote: `${LATIN_SENTENCE} `.repeat(NUMBER_OF_SENTENCES_IN_LONG_QUOTE),
    textAfterQuote: HEBREW_SENTENCE,
  },
  {
    name: "a Hebrew quote in a Latin paragraph",
    direction: "ltr",
    textBeforeQuote: `${LATIN_SENTENCE} `,
    quote: `${HEBREW_SENTENCE} `.repeat(NUMBER_OF_SENTENCES_IN_LONG_QUOTE),
    textAfterQuote: LATIN_SENTENCE,
  },
] as const

/**
 * The line that a text of blank lines repeats. A line that holds spaces has
 * a box with an area, and an empty line has a box with none.
 */
const BLANK_LINES_OF_PREFORMATTED_TEXT = [
  {
    name: "blank lines that hold spaces",
    blankLine: "    \n",
    hasBoxWithArea: true,
  },
  { name: "empty lines", blankLine: "\n", hasBoxWithArea: false },
]

for (const {
  book,
  turnToNextPage,
  turnToPreviousPage,
  getPagePosition,
  getFrameSizeOfOnePage,
  screenInSpread,
  pageTappedInRightHalfOfSpread,
} of BOOK_CASES) {
  test.describe(`Given a long chapter of the ${book} book`, () => {
    test("places its pages one page apart, in reading order", async ({
      page,
    }) => {
      await openBook(page, book, SINGLE_PAGE_WINDOW)
      await goToLongChapterOfTextDirectionBook(page, book)
      const { numberOfPages, pages, itemSize, pageSize } =
        await readPagesOfShownSpineItem(page)

      expect(pages).toHaveLength(numberOfPages)
      expect(pages).toEqual(
        pages.map(({ pageIndex }) => ({
          pageIndex,
          ...getPagePosition(pageIndex, { itemSize, pageSize }),
        })),
      )
      expect(pages.map(({ pageIndex }) => pageIndex)).toEqual(
        pages.map((_, index) => index),
      )
    })

    /**
     * The text of an element comes before its inline elements when it is
     * before them in the document: a page starts in that text, not in the
     * first inline element it shows.
     */
    test("starts its first page in the text before an inline element", async ({
      page,
    }) => {
      const textBeforeInlineElement = "The first words of the chapter, then "

      await openBook(page, book, SINGLE_PAGE_WINDOW)
      await goToLongChapterOfTextDirectionBook(page, book)
      await startShownChapterWithTextBeforeInlineElement(
        page,
        textBeforeInlineElement,
      )
      await layOutAndSettle(page)

      expect((await readSettledPagination(page)).beginPageIndex).toBe(0)
      expect(await readStartOfFirstShownPage(page)).toMatchObject({
        text: textBeforeInlineElement,
        offset: 0,
      })
    })

    for (const {
      name,
      direction,
      text,
    } of PARAGRAPHS_WITH_FIRST_CHARACTER_TO_FIND) {
      test(`starts its first page at the first code unit of ${name}`, async ({
        page,
      }) => {
        await openBook(page, book, SINGLE_PAGE_WINDOW)
        await goToLongChapterOfTextDirectionBook(page, book)
        await startShownChapterWithParagraph(page, { text, direction })
        await layOutAndSettle(page)

        expect((await readSettledPagination(page)).beginPageIndex).toBe(0)
        expect(await readStartOfFirstShownPage(page)).toMatchObject({
          text,
          offset: 0,
        })
      })
    }

    /**
     * A page that starts inside the quote starts with a line that runs
     * against the direction of its paragraph, from the other edge of the
     * page.
     */
    for (const {
      name,
      direction,
      textBeforeQuote,
      quote,
      textAfterQuote,
    } of PARAGRAPHS_THAT_QUOTE_AGAINST_THEIR_DIRECTION) {
      test(`starts a later page at the first character on screen of ${name}`, async ({
        page,
      }) => {
        const text = `${textBeforeQuote}${quote}${textAfterQuote}`

        await openBook(page, book, SINGLE_PAGE_WINDOW)
        const { chapterIndex } = await goToLongChapterOfTextDirectionBook(
          page,
          book,
        )

        await startShownChapterWithParagraph(page, { text, direction })
        await layOutAndSettle(page)
        await goToPageOfChapter(page, { chapterIndex, pageIndex: 1 })

        const startOfSecondPage = await readStartOfFirstShownPage(page)

        expect(
          startOfSecondPage.text,
          "the text the second page starts in",
        ).toBe(text)

        const offsetOfFirstCodeUnitOnScreen =
          await readOffsetOfFirstCodeUnitOnScreen(startOfSecondPage.node)

        expect(
          offsetOfFirstCodeUnitOnScreen,
          "the second page starts inside the quote",
        ).toBeGreaterThan(textBeforeQuote.length)
        expect(
          offsetOfFirstCodeUnitOnScreen,
          "the second page starts inside the quote",
        ).toBeLessThan(textBeforeQuote.length + quote.length)
        expect(
          startOfSecondPage.offset,
          "the offset the second page starts at",
        ).toBe(offsetOfFirstCodeUnitOnScreen)
        expect(
          (await readFirstShownNode(page)).pageIndex,
          "the page that the cfi of the second page resolves to",
        ).toBe(1)
      })
    }

    /**
     * A range is on the pages that hold its content. The first character
     * after a range that ends a page is on the next page, and that range is
     * not. A text node that a range only reaches the edge of holds none of
     * its content, and some engines still give the range a box there.
     */
    test("finds the pages that hold the content of a range, around the start of a page", async ({
      page,
    }) => {
      // Each word has three characters or more.
      const text = `${LATIN_SENTENCE} `.repeat(
        NUMBER_OF_SENTENCES_IN_LONG_QUOTE,
      )

      await openBook(page, book, SINGLE_PAGE_WINDOW)
      const { chapterIndex } = await goToLongChapterOfTextDirectionBook(
        page,
        book,
      )

      await startShownChapterWithParagraph(page, { text, direction: "ltr" })
      await layOutAndSettle(page)
      await goToPageOfChapter(page, { chapterIndex, pageIndex: 1 })

      const startOfSecondPage = await readStartOfFirstShownPage(page)

      expect(startOfSecondPage.text, "the text the second page starts in").toBe(
        text,
      )

      const textNode = startOfSecondPage.node
      const offsetOfSecondPage = startOfSecondPage.offset ?? 0
      const endOfFirstPage = text.slice(0, offsetOfSecondPage).trimEnd().length
      const lastCharactersOfFirstPage = {
        textNode,
        offset: endOfFirstPage - 3,
      }

      expect(
        endOfFirstPage,
        "the first page ends after a word of the text",
      ).toBeGreaterThanOrEqual(3)
      expect(
        await readPagesOfRangeInShownChapter(page, {
          start: lastCharactersOfFirstPage,
          end: { textNode, offset: endOfFirstPage },
        }),
        "the pages of a range that ends with the last character of the first page",
      ).toEqual({ beginPageIndex: 0, endPageIndex: 0 })
      expect(
        await readPagesOfRangeInShownChapter(page, {
          start: lastCharactersOfFirstPage,
          end: { textNode, offset: offsetOfSecondPage + 3 },
        }),
        "the pages of a range that goes from the first page to the second",
      ).toEqual({ beginPageIndex: 0, endPageIndex: 1 })

      const textOfSecondPage = await splitTextNodeOfShownChapter(
        textNode,
        offsetOfSecondPage,
      )

      expect(
        await readPagesOfRangeInShownChapter(page, {
          start: lastCharactersOfFirstPage,
          end: { textNode: textOfSecondPage, offset: 0 },
        }),
        "the pages of a range that ends at the edge of the text of the second page",
      ).toEqual({ beginPageIndex: 0, endPageIndex: 0 })
      expect(
        await readPagesOfRangeInShownChapter(page, {
          start: { textNode, offset: offsetOfSecondPage },
          end: { textNode: textOfSecondPage, offset: 3 },
        }),
        "the pages of a range that starts at the edge of the text of the first page",
      ).toEqual({ beginPageIndex: 1, endPageIndex: 1 })
    })

    /**
     * Blank lines of preformatted text have boxes, and can fill pages. Each
     * of those pages starts in the text of blank lines, not in the block
     * that holds it, which would give them all the same cfi.
     */
    for (const {
      name,
      blankLine,
      hasBoxWithArea,
    } of BLANK_LINES_OF_PREFORMATTED_TEXT) {
      test(`starts a page of ${name} of preformatted text at the first of those lines`, async ({
        page,
      }) => {
        await openBook(page, book, SINGLE_PAGE_WINDOW)
        const { chapterIndex } = await goToLongChapterOfTextDirectionBook(
          page,
          book,
        )

        await startShownChapterWithBlankLinesOfPreformattedText(page, blankLine)
        await layOutAndSettle(page)
        await goToPageOfChapter(page, { chapterIndex, pageIndex: 1 })

        const startOfSecondPage = await readStartOfFirstShownPage(page)

        expect(
          startOfSecondPage.text,
          "the text of the node the second page starts in",
        ).toMatch(/^\s+$/)

        const offsetOfFirstCodeUnitOnScreen =
          await readOffsetOfFirstCodeUnitOnScreen(startOfSecondPage.node, {
            countsBoxWithNoArea: !hasBoxWithArea,
          })

        expect(
          offsetOfFirstCodeUnitOnScreen,
          "a blank line has a box on screen",
        ).toBeDefined()
        expect(
          startOfSecondPage.offset,
          "the offset the second page starts at",
        ).toBe(offsetOfFirstCodeUnitOnScreen)
        expect(
          (await readFirstShownNode(page)).pageIndex,
          "the page that the cfi of the second page resolves to",
        ).toBe(1)

        const canOffsetBeInsideLine = blankLine.length > 1

        if (canOffsetBeInsideLine) {
          expect(
            (startOfSecondPage.offset ?? 0) % blankLine.length,
            "the offset of the start of the second page in its line",
          ).toBe(0)
        }
      })
    }

    test("gives a tap on its first page, and where in it, to the beforeTapGesture hooks", async ({
      page,
    }) => {
      await openBook(page, book, SINGLE_PAGE_WINDOW)
      const { chapterIndex } = await goToLongChapterOfTextDirectionBook(
        page,
        book,
      )

      expect(await tapAndReadTappedPage(page, TAP_POINT)).toEqual({
        spineItemIndex: chapterIndex,
        spineItemPageIndex: 0,
        spineItemPagePosition: TAP_POINT,
        pageSize: SINGLE_PAGE_WINDOW.size,
      })
    })

    test("gives a tap on a later page, and where in it, to the beforeTapGesture hooks", async ({
      page,
    }) => {
      await openBook(page, book, SINGLE_PAGE_WINDOW)
      const { chapterIndex } = await goToLongChapterOfTextDirectionBook(
        page,
        book,
      )

      await turnScreensOfChapter(page, {
        turnToNextPage,
        chapterIndex,
        pagesPerScreen: 1,
        numberOfScreens: 3,
      })

      expect(await tapAndReadTappedPage(page, TAP_POINT)).toEqual({
        spineItemIndex: chapterIndex,
        spineItemPageIndex: 3,
        spineItemPagePosition: TAP_POINT,
        pageSize: SINGLE_PAGE_WINDOW.size,
      })
    })

    test("gives a tap on the right half of a spread, and where in its page, to the beforeTapGesture hooks", async ({
      page,
    }) => {
      await openBook(page, book, SPREAD_WINDOW)
      const { chapterIndex } = await goToLongChapterOfTextDirectionBook(
        page,
        book,
      )

      expect(
        await tapAndReadTappedPage(page, TAP_POINT_IN_RIGHT_HALF_OF_SPREAD),
      ).toEqual({
        spineItemIndex: chapterIndex,
        ...pageTappedInRightHalfOfSpread,
      })
    })

    for (const { name, window } of WINDOWS) {
      const chapterScreen: ChapterScreen =
        window.pagesPerScreen === 2 ? screenInSpread : { pagesPerScreen: 1 }
      const { pagesPerScreen } = chapterScreen

      test.describe(`When the window shows ${name}`, () => {
        /**
         * A layout can move the text of a chapter to other pages and keep its
         * size, as a smaller font that keeps the page count does. The reader
         * then finds the node it showed again.
         */
        test("keeps the first node shown on screen as a layout moves the text", async ({
          page,
        }) => {
          await openBook(page, book, window)
          const { chapterIndex } = await goToLongChapterOfTextDirectionBook(
            page,
            book,
          )

          await addSpacersAroundTextOfShownChapter(page)
          await layOutAndSettle(page)
          await turnScreensOfChapter(page, {
            turnToNextPage,
            chapterIndex,
            pagesPerScreen,
            numberOfScreens: 3,
          })

          const { cfi } = await readFirstShownNode(page)
          const before = await readSettledPagination(page)
          const beginPageIndexBefore = before.beginPageIndex

          if (beginPageIndexBefore === undefined) {
            throw new Error("the reader shows no page")
          }

          await moveSpaceBeforeText(page)
          await layOutAndSettle(page)

          const after = await readSettledPagination(page)

          expect(
            after.numberOfPages,
            "the chapter's number of pages, which keeps its size",
          ).toBe(before.numberOfPages)
          expect(
            after.beginPageIndex,
            "the first page shown, two pages on",
          ).toBe(beginPageIndexBefore + 2)
          expect(
            await isCfiPositionVisible(page, cfi),
            "whether the first node shown is on screen",
          ).toBe(true)
        })

        test("lays out a chapter that fills one page in a frame of one page", async ({
          page,
        }) => {
          await openBook(page, book, window)
          await goToLongChapterOfTextDirectionBook(page, book)

          await cutShownChapterToParagraph(page, LATIN_SENTENCE)
          await layOutAndSettle(page)

          const { numberOfPages } = await readSettledPagination(page)
          const { pageSize } = await readPagesOfShownSpineItem(page)

          expect(
            numberOfPages,
            "the chapter's number of pages, which fill one screen",
          ).toBe(pagesPerScreen)
          expect(await readFrameSizeOfShownChapter(page)).toEqual(
            getFrameSizeOfOnePage({ windowSize: window.size, pageSize }),
          )
        })

        test("turns through the pages in reading order", async ({ page }) => {
          await openBook(page, book, window)
          const { chapterIndex } = await goToLongChapterOfTextDirectionBook(
            page,
            book,
          )

          await turnScreensOfChapter(page, {
            turnToNextPage,
            chapterIndex,
            pagesPerScreen,
            numberOfScreens: 3,
          })

          await turnToPreviousPage({ page })
          await expect
            .poll(() => readSettledPagination(page))
            .toMatchObject({
              spineItemIndex: chapterIndex,
              ...getScreenOfPage(2 * pagesPerScreen, pagesPerScreen),
            })
        })

        test("goes to a page, and to the last page", async ({ page }) => {
          await openBook(page, book, window)
          const { chapterIndex, numberOfPages } =
            await goToLongChapterOfTextDirectionBook(page, book)

          await navigateToPageOfSpineItem({
            page,
            spineItemIndex: chapterIndex,
            pageIndex: 5,
          })
          await expect
            .poll(() => readSettledPagination(page))
            .toMatchObject({
              spineItemIndex: chapterIndex,
              ...getScreenOfPage(5, pagesPerScreen),
            })

          const lastPageIndex = numberOfPages - 1

          await navigateToPageOfSpineItem({
            page,
            spineItemIndex: chapterIndex,
            pageIndex: lastPageIndex,
          })
          // The page after the last one may belong to the next spine item.
          await expect
            .poll(() => readSettledPagination(page))
            .toMatchObject({
              spineItemIndex: chapterIndex,
              beginPageIndex: getScreenOfPage(lastPageIndex, pagesPerScreen)
                .beginPageIndex,
            })
        })

        test("finds the first node shown on the first page shown", async ({
          page,
        }) => {
          await openBook(page, book, window)
          const { chapterIndex } = await goToLongChapterOfTextDirectionBook(
            page,
            book,
          )

          await turnScreensOfChapter(page, {
            turnToNextPage,
            chapterIndex,
            pagesPerScreen,
            numberOfScreens: 3,
          })

          const { cfi, pageIndex } = await readFirstShownNode(page)

          expect(pageIndex, "the page the reader finds the node on").toBe(
            3 * pagesPerScreen,
          )

          const position = await readCfiPositionInWindow(page, cfi)

          if (typeof position === "string") throw new Error(position)

          const firstPageWidth = position.window.width / pagesPerScreen
          const firstPageLeft =
            chapterScreen.pagesPerScreen === 2 &&
            chapterScreen.firstPageSide === "right"
              ? firstPageWidth
              : 0

          expect(
            position.x,
            "the node is on the first page shown",
          ).toBeGreaterThanOrEqual(firstPageLeft)
          expect(
            position.x,
            "the node is on the first page shown",
          ).toBeLessThan(firstPageLeft + firstPageWidth)
          expect(
            position.y,
            "the node is in the window",
          ).toBeGreaterThanOrEqual(0)
          expect(position.y, "the node is in the window").toBeLessThan(
            position.window.height,
          )
        })
      })
    }
  })
}
