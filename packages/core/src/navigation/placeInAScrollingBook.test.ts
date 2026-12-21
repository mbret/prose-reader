// @vitest-environment jsdom
import { filter, firstValueFrom } from "rxjs"
import { describe, expect, it } from "vitest"
import type { DocumentRendererParams } from "../spineItem/renderer/DocumentRenderer.ts"
import {
  createRendererOfOneColumn,
  createTestReader,
  defaultTestViewport,
  deliverScrollEvent,
  HEIGHT_OF_LINE,
  holdItem,
  installReaderTestEnvironment,
  mountTestReader,
  type OneColumnLayout,
  settledOn,
  stubElementScrolling,
} from "../tests/readerHarness.ts"
import {
  createTestManifest,
  createTestManifestSpineItems,
} from "../tests/utils.ts"

installReaderTestEnvironment()

const { height: screenHeight } = defaultTestViewport
const CHAPTER_HEIGHT = 5 * screenHeight
const TOP_MARGIN = 24
/** In the third screen of its chapter. */
const TOP_OF_PARAGRAPH = 2 * screenHeight + 90

const CFI_OF_TITLE_OF_SECOND_CHAPTER = "epubcfi(/6/4[item-1]!/4/2/1:0)"
const CFI_OF_PARAGRAPH_OF_SECOND_CHAPTER = "epubcfi(/6/4[item-1]!/4/4/1:0)"

/** A title, then a paragraph. */
const chapterLayout: OneColumnLayout = {
  height: CHAPTER_HEIGHT,
  topMargin: TOP_MARGIN,
  topsOfLines: [TOP_MARGIN + 60, TOP_OF_PARAGRAPH],
}

const renderChapters = (getLayout = () => chapterLayout) => {
  const ChapterRenderer = createRendererOfOneColumn(getLayout)

  return () => (props: DocumentRendererParams) => new ChapterRenderer(props)
}

/** A book of two chapters, each a column of five screens, that scrolls. */
const openScrollingBook = (
  options: Parameters<typeof createTestReader>[0] = {},
) => {
  stubElementScrolling()

  const reader = createTestReader({
    manifest: createTestManifest({
      spineItems: createTestManifestSpineItems(2),
    }),
    getRenderer: renderChapters(),
    pageTurnMode: "scrollable",
    ...options,
  })

  mountTestReader(reader)

  const { element: scrollElement } =
    reader.book.navigator.scrollNavigationController.value

  if (!scrollElement) throw new Error("the reader has no scroll element")

  return { reader, scrollElement }
}

/** Where the reader scrolls to, for the paragraph of the second chapter. */
const SCROLL_TOP_OF_PARAGRAPH = CHAPTER_HEIGHT + TOP_OF_PARAGRAPH - TOP_MARGIN

describe("Given a book that scrolls", () => {
  describe("When the reader goes to a cfi in a chapter that is laid out", () => {
    it("scrolls to the line the cfi names, below the top margin of its document", async () => {
      const { reader, scrollElement } = openScrollingBook()

      await settledOn(reader, 0)
      reader.navigation.goToSpineItem({ indexOrId: 1, animation: false })
      await settledOn(reader, 1)

      reader.navigation.goToCfi(CFI_OF_PARAGRAPH_OF_SECOND_CHAPTER, {
        animate: false,
      })

      expect(scrollElement.scrollTop).toBe(SCROLL_TOP_OF_PARAGRAPH)
    })

    it("scrolls to the start of the chapter when the cfi names its first line, with the space above that line", async () => {
      const { reader, scrollElement } = openScrollingBook()

      await settledOn(reader, 0)
      reader.navigation.goToCfi(CFI_OF_PARAGRAPH_OF_SECOND_CHAPTER, {
        animate: false,
      })
      await settledOn(reader, 1)

      reader.navigation.goToCfi(CFI_OF_TITLE_OF_SECOND_CHAPTER, {
        animate: false,
      })

      expect(scrollElement.scrollTop).toBe(CHAPTER_HEIGHT)
    })

    it("scrolls to the end of the book when the line is on its last screen", async () => {
      const topOfLastLine = CHAPTER_HEIGHT - 50
      const { reader, scrollElement } = openScrollingBook({
        getRenderer: renderChapters(() => ({
          ...chapterLayout,
          topsOfLines: [TOP_MARGIN + 60, topOfLastLine],
        })),
      })

      await settledOn(reader, 0)
      reader.navigation.goToSpineItem({ indexOrId: 1, animation: false })
      await settledOn(reader, 1)

      reader.navigation.goToCfi(CFI_OF_PARAGRAPH_OF_SECOND_CHAPTER, {
        animate: false,
      })

      expect(scrollElement.scrollTop).toBe(2 * CHAPTER_HEIGHT - screenHeight)
      expect(reader.navigation.getNavigation().position.y).toBe(
        2 * CHAPTER_HEIGHT - screenHeight,
      )
    })
  })

  describe("When it opens at a cfi in a chapter that loads later", () => {
    const openAtParagraphOfSecondChapter = async () => {
      const secondChapter = holdItem(
        "item-1.xhtml",
        createRendererOfOneColumn(() => chapterLayout),
      )
      const { reader, scrollElement } = openScrollingBook({
        getRenderer: secondChapter.getRenderer,
        target: { type: "cfi", value: CFI_OF_PARAGRAPH_OF_SECOND_CHAPTER },
      })

      await firstValueFrom(reader.book.spine.layout$)

      return { reader, scrollElement, secondChapter }
    }

    const secondChapterLaidOut = (
      reader: ReturnType<typeof createTestReader>,
    ) =>
      firstValueFrom(
        reader.book.spine.itemsLayout$.pipe(
          filter(
            () => reader.book.spineItemsManager.get(1)?.value.isReady === true,
          ),
        ),
      )

    it("scrolls to the line once the chapter is laid out, before its pages are published", async () => {
      const { reader, scrollElement, secondChapter } =
        await openAtParagraphOfSecondChapter()
      const { top: topOfSecondChapter } =
        reader.book.spine.getSpineItemSpineLayoutInfo(1)

      expect(scrollElement.scrollTop).toBe(topOfSecondChapter)

      secondChapter.release()
      await secondChapterLaidOut(reader)

      expect(scrollElement.scrollTop).toBe(SCROLL_TOP_OF_PARAGRAPH)

      await settledOn(reader, 1)

      expect(scrollElement.scrollTop).toBe(SCROLL_TOP_OF_PARAGRAPH)
    })

    it("leaves the reader where the user scrolls from there, when the book is laid out again during the scroll", async () => {
      const { reader, scrollElement, secondChapter } =
        await openAtParagraphOfSecondChapter()
      const scrollTopOfUser = SCROLL_TOP_OF_PARAGRAPH + 130

      secondChapter.release()
      await secondChapterLaidOut(reader)

      scrollElement.scrollTop = scrollTopOfUser
      deliverScrollEvent(scrollElement)
      reader.layout()
      await firstValueFrom(reader.book.spine.itemsLayout$)

      expect(await firstValueFrom(reader.navigation.isLocked$)).toBe(true)
      expect(scrollElement.scrollTop).toBe(scrollTopOfUser)

      await settledOn(reader, 1)

      expect(scrollElement.scrollTop).toBe(scrollTopOfUser)
    })
  })

  describe("When the user scrolls into a chapter", () => {
    const topsOfLines = [84, 490, 515, 540, 565]
    const linesLayout: OneColumnLayout = { ...chapterLayout, topsOfLines }

    /** The layout that text of another size has. */
    const scaleLayout = (scale: number): OneColumnLayout => ({
      height: CHAPTER_HEIGHT * scale,
      topMargin: TOP_MARGIN,
      topsOfLines: topsOfLines.map((top) => top * scale),
    })

    const getCfiOfLine = (chapterIndex: number, lineIndex: number) =>
      `epubcfi(/6/${2 * (chapterIndex + 1)}[item-${chapterIndex}]!/4/${2 * (lineIndex + 1)}/1:0)`

    const openAtSecondChapter = async (initialLayout = linesLayout) => {
      let layoutOfChapters = initialLayout
      const { reader, scrollElement } = openScrollingBook({
        getRenderer: renderChapters(() => layoutOfChapters),
      })

      await settledOn(reader, 0)
      reader.navigation.goToSpineItem({ indexOrId: 1, animation: false })
      await settledOn(reader, 1)

      return {
        reader,
        scrollElement,
        readReadingPosition: () =>
          firstValueFrom(reader.navigation.readingPosition$),
        scrollTo: async (scrollTop: number) => {
          scrollElement.scrollTop = scrollTop
          deliverScrollEvent(scrollElement)
          await firstValueFrom(
            reader.navigation.isLocked$.pipe(filter((isLocked) => !isLocked)),
          )
          await settledOn(reader)
        },
        layOut: async (layout = layoutOfChapters) => {
          layoutOfChapters = layout
          reader.layout()
          await firstValueFrom(reader.book.spine.layout$)
          await settledOn(reader)
        },
      }
    }

    /** Where to scroll for a line of the second chapter to be at the top. */
    const getScrollTopOfLine = (
      lineIndex: number,
      { height, topsOfLines }: OneColumnLayout = linesLayout,
    ) => height + (topsOfLines[lineIndex] ?? 0) - TOP_MARGIN

    it("reports the first line on screen, and how far down the book the screen is", async () => {
      const { readReadingPosition, scrollTo } = await openAtSecondChapter()

      await scrollTo(getScrollTopOfLine(2))

      expect(await readReadingPosition()).toEqual({
        cfi: getCfiOfLine(1, 2),
        percentageEstimateOfBook: getScrollTopOfLine(2) / (2 * CHAPTER_HEIGHT),
        status: "success",
      })
    })

    it.each([
      { shown: "most", distance: 0.4 * HEIGHT_OF_LINE, lineIndex: 2 },
      { shown: "less than half", distance: 0.6 * HEIGHT_OF_LINE, lineIndex: 3 },
    ])(
      "reports line $lineIndex when $shown of the third line is on screen",
      async ({ distance, lineIndex }) => {
        const { readReadingPosition, scrollTo } = await openAtSecondChapter()

        await scrollTo(getScrollTopOfLine(2) + distance)

        expect((await readReadingPosition()).cfi).toBe(
          getCfiOfLine(1, lineIndex),
        )
      },
    )

    it("reports the line at the top, not the one before it whose box reaches into it", async () => {
      const layoutWithTightLines: OneColumnLayout = {
        ...linesLayout,
        topsOfLines: [84, 490, 505, 520, 535],
      }
      const { readReadingPosition, scrollTo } =
        await openAtSecondChapter(layoutWithTightLines)

      await scrollTo(getScrollTopOfLine(3, layoutWithTightLines))

      expect((await readReadingPosition()).cfi).toBe(getCfiOfLine(1, 3))
    })

    it("reports the first line of the next chapter when the end of a chapter shows only blank space", async () => {
      const { readReadingPosition, scrollTo } = await openAtSecondChapter()

      await scrollTo(CHAPTER_HEIGHT - screenHeight / 2)

      expect((await readReadingPosition()).cfi).toBe(getCfiOfLine(1, 0))
    })

    it("brings the reader back to the line after each layout that moves it, and to where it was once the text has its first size again", async () => {
      const { layOut, readReadingPosition, scrollElement, scrollTo } =
        await openAtSecondChapter()
      const distancePastLine = 6
      const scrollTop = getScrollTopOfLine(2) + distancePastLine

      await scrollTo(scrollTop)

      const { cfi } = await readReadingPosition()

      for (const scale of [1.5, 1.13, 0.87]) {
        const layout = scaleLayout(scale)

        await layOut(layout)

        expect(scrollElement.scrollTop).toBeCloseTo(
          getScrollTopOfLine(2, layout) + distancePastLine,
        )
        expect((await readReadingPosition()).cfi).toBe(cfi)
      }

      await layOut(linesLayout)

      expect(scrollElement.scrollTop).toBeCloseTo(scrollTop)
    })

    it("stays where it is after a layout that moves nothing", async () => {
      const { layOut, reader, scrollElement, scrollTo } =
        await openAtSecondChapter()

      await scrollTo(getScrollTopOfLine(2) + 0.3)

      const { position } = reader.navigation.getNavigation()

      await layOut()

      expect(reader.navigation.getNavigation().position).toBe(position)
      expect(scrollElement.scrollTop).toBe(getScrollTopOfLine(2) + 0.3)
    })
  })
})
