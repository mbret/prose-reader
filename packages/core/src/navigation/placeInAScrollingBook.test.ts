// @vitest-environment jsdom
import { filter, firstValueFrom } from "rxjs"
import { describe, expect, it } from "vitest"
import type { DocumentRendererParams } from "../spineItem/renderer/DocumentRenderer.ts"
import {
  createRendererOfOneColumn,
  createTestReader,
  defaultTestViewport,
  deliverScrollEvent,
  holdItem,
  installReaderTestEnvironment,
  mountTestReader,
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

const createRendererOfChapters = (topOfParagraph = TOP_OF_PARAGRAPH) =>
  createRendererOfOneColumn({
    height: CHAPTER_HEIGHT,
    topMargin: TOP_MARGIN,
    topOfTitle: TOP_MARGIN + 60,
    topOfParagraph,
  })

/** A book of two chapters, each a column of five screens, that scrolls. */
const openScrollingBook = (
  options: Parameters<typeof createTestReader>[0] = {},
) => {
  stubElementScrolling()

  const ChapterRenderer = createRendererOfChapters()
  const reader = createTestReader({
    manifest: createTestManifest({
      spineItems: createTestManifestSpineItems(2),
    }),
    getRenderer: () => (props: DocumentRendererParams) =>
      new ChapterRenderer(props),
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
      const ChapterRenderer = createRendererOfChapters(topOfLastLine)
      const { reader, scrollElement } = openScrollingBook({
        getRenderer: () => (props: DocumentRendererParams) =>
          new ChapterRenderer(props),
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
      const secondChapter = holdItem("item-1.xhtml", createRendererOfChapters())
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
})
