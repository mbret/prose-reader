import { expect, type Page } from "@playwright/test"
import type { UnboundSpinePosition } from "@prose-reader/core"
import {
  navigateTo,
  navigateToPageOfSpineItem,
  waitForSpineItemReady,
} from "../../utils"
import {
  readSettledBeginWithReadingPosition,
  waitForSettled,
} from "../../utils/pagination"
import { getReader } from "../../utils/reader"
import { test } from "../../utils/test"

const url = "http://localhost:3333/tests/zoom/webtoon/index.html"

type BeginWithReadingPosition = Awaited<
  ReturnType<typeof readSettledBeginWithReadingPosition>
>

/**
 * The book asks to scroll, with its `rendition:flow`. An app can also set the
 * `pageTurnMode` setting to `scrollable`, and the reader then reads the
 * setting rather than the book.
 */
const waysTheBookIsOpened: {
  description: string
  pageTurnModeSetting: "controlled" | "scrollable"
}[] = [
  {
    description: "with the default settings",
    pageTurnModeSetting: "controlled",
  },
  {
    description: "with the pageTurnMode setting `scrollable`",
    pageTurnModeSetting: "scrollable",
  },
]

/** Opens the book on its first chapter, which is one image. */
const openOnFirstChapter = async (
  page: Page,
  pageTurnModeSetting: "controlled" | "scrollable",
) => {
  await page.setViewportSize({ width: 536, height: 842 })
  await page.goto(
    pageTurnModeSetting === "scrollable"
      ? `${url}?pageTurnMode=${pageTurnModeSetting}`
      : url,
  )
  await waitForSpineItemReady(page, [0])
  await waitForSettled(page)

  const reader = await getReader(page)
  const firstChapter = await reader.evaluate((reader) => {
    const { top, height } = reader.book.spine.getSpineItemSpineLayoutInfo(0)

    return {
      top,
      chapterHeight: height,
      viewportHeight: reader.book.spine.layoutInputs.viewportSize.height,
      pageTurnMode: reader.settings.values.pageTurnMode,
      computedPageTurnMode: reader.settings.values.computedPageTurnMode,
    }
  })

  expect(firstChapter.pageTurnMode, "the pageTurnMode setting").toBe(
    pageTurnModeSetting,
  )
  expect(
    firstChapter.computedPageTurnMode,
    "the page turn mode the reader uses",
  ).toBe("scrollable")
  expect(
    firstChapter.chapterHeight,
    "the first chapter is more than two viewports tall",
  ).toBeGreaterThan(2 * firstChapter.viewportHeight)

  return firstChapter
}

/**
 * Where the reader is a viewport down the first chapter: on its second page,
 * which the reading position names as a success. The chapter is one image, so
 * every page of it has the image's cfi, and the progress tells the pages
 * apart.
 */
const expectToBeginOnSecondPageOfFirstChapter = (
  { spineItemIndex, pageIndex, cfi, readingPosition }: BeginWithReadingPosition,
  atChapterStart: BeginWithReadingPosition,
) => {
  expect(spineItemIndex, "the first chapter is shown").toBe(0)
  expect(pageIndex, "pagination begins on the chapter's second page").toBe(1)
  expect(
    readingPosition,
    "the reading position is a success, with the cfi of pagination's begin edge",
  ).toMatchObject({ status: "success", cfi })
  expect(
    readingPosition.percentageEstimateOfBook,
    "the reading position is past the start of the chapter",
  ).toBeGreaterThan(atChapterStart.readingPosition.percentageEstimateOfBook)
}

/**
 * A page of a chapter of this book that scrolls is as tall as the viewport,
 * and the pages go down the chapter.
 */
for (const { description, pageTurnModeSetting } of waysTheBookIsOpened) {
  test.describe(`Given a book that scrolls, with chapters taller than the viewport, opened ${description}`, () => {
    test("a navigation a viewport down a chapter begins on the chapter's second page, where the reading position is a success", async ({
      page,
    }) => {
      const { top, viewportHeight } = await openOnFirstChapter(
        page,
        pageTurnModeSetting,
      )
      const atChapterStart = await readSettledBeginWithReadingPosition(page)

      await navigateTo({
        page,
        navigation: {
          target: {
            type: "position",
            // The navigation reaches the page as JSON, where any position is
            // a plain `{ x, y }`.
            value: { x: 0, y: top + viewportHeight } as UnboundSpinePosition,
          },
        },
      })

      const afterNavigation = await readSettledBeginWithReadingPosition(page)

      expect(
        afterNavigation.navigationPositionInSpineItem.y,
        "the navigation is a viewport down the chapter",
      ).toBeCloseTo(viewportHeight, 0)
      expectToBeginOnSecondPageOfFirstChapter(afterNavigation, atChapterStart)
    })

    test("a user's scroll a viewport down a chapter begins on the chapter's second page, where the reading position is a success", async ({
      page,
    }) => {
      const { top, viewportHeight } = await openOnFirstChapter(
        page,
        pageTurnModeSetting,
      )
      const atChapterStart = await readSettledBeginWithReadingPosition(page)
      const reader = await getReader(page)

      await reader.evaluate((reader, top) => {
        const scrollElement =
          reader.book.navigator.scrollNavigationController.value.element

        if (!scrollElement) throw new Error("the reader has no scroll element")

        scrollElement.scrollTo({ top })
      }, top + viewportHeight)

      // The reader makes a navigation of the scroll once the scroll is over.
      await expect
        .poll(
          async () =>
            (await readSettledBeginWithReadingPosition(page))
              .navigationPositionInSpineItem.y,
          {
            message:
              "the user's scroll becomes the navigation, a viewport down the chapter",
          },
        )
        .toBeCloseTo(viewportHeight, 0)

      expectToBeginOnSecondPageOfFirstChapter(
        await readSettledBeginWithReadingPosition(page),
        atChapterStart,
      )
    })

    test("the last page of a chapter ends with the chapter", async ({
      page,
    }) => {
      const { chapterHeight, viewportHeight } = await openOnFirstChapter(
        page,
        pageTurnModeSetting,
      )
      const { numberOfPagesInSpineItem } =
        await readSettledBeginWithReadingPosition(page)

      await navigateToPageOfSpineItem({
        page,
        spineItemIndex: 0,
        pageIndex: numberOfPagesInSpineItem - 1,
      })

      const {
        spineItemIndex,
        pageIndex,
        cfi,
        navigationPositionInSpineItem,
        readingPosition,
      } = await readSettledBeginWithReadingPosition(page)

      expect(spineItemIndex, "the first chapter is shown").toBe(0)
      expect(
        navigationPositionInSpineItem.y + viewportHeight,
        "the view ends where the chapter ends",
      ).toBeCloseTo(chapterHeight, 0)
      expect(
        numberOfPagesInSpineItem,
        "the chapter has a page for each viewport of its height",
      ).toBe(Math.ceil(chapterHeight / viewportHeight))
      expect(pageIndex, "pagination begins on the chapter's last page").toBe(
        numberOfPagesInSpineItem - 1,
      )
      expect(
        readingPosition,
        "the reading position is a success, with the cfi of pagination's begin edge",
      ).toMatchObject({ status: "success", cfi })
    })
  })
}
