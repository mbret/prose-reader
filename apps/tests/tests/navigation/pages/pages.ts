import { expect, type JSHandle, type Page } from "@playwright/test"
import { goToLongChapter, navigateToPageOfSpineItem } from "../../utils"
import { readSettledPagination } from "../../utils/pagination"
import { getReader } from "../../utils/reader"
import type { TextDirectionBook } from "../../utils/scenarioBooks"
import { openScenarioInWindow, type ScenarioWindow } from "../../utils/windows"
import type { TappedPage } from "./tappedPage"

export const openBook = (
  page: Page,
  book: TextDirectionBook,
  window: ScenarioWindow,
) =>
  openScenarioInWindow(
    page,
    `http://localhost:3333/tests/navigation/pages/index.html?book=${book}`,
    window,
  )

/** The pages a window shows together when it shows the page `pageIndex`. */
export const getScreenOfPage = (pageIndex: number, pagesPerScreen: number) => {
  const beginPageIndex = Math.floor(pageIndex / pagesPerScreen) * pagesPerScreen

  return {
    beginPageIndex,
    endPageIndex: beginPageIndex + pagesPerScreen - 1,
  }
}

/**
 * Goes to the long chapter, and checks that the reader reads `book` in its
 * direction of text.
 */
export const goToLongChapterOfTextDirectionBook = async (
  page: Page,
  book: TextDirectionBook,
) => {
  const { chapterIndex, numberOfPages } = await goToLongChapter(page)

  const bookAsRead = await (await getReader(page)).evaluate(
    (reader, chapterIndex) => ({
      isRTL: reader.context.isRTL(),
      isUsingVerticalWriting: Boolean(
        reader.spineItemsManager.get(chapterIndex)?.isUsingVerticalWriting(),
      ),
    }),
    chapterIndex,
  )

  expect(bookAsRead, `the reader reads the ${book} book as one`).toEqual({
    isRTL: book !== "ltr",
    isUsingVerticalWriting: book === "vertical-rl",
  })

  return { chapterIndex, numberOfPages }
}

/**
 * Turns `numberOfScreens` times from the first screen of a chapter, and
 * checks after each turn that the window shows the next screen of the
 * chapter.
 */
export const turnScreensOfChapter = async (
  page: Page,
  {
    turnToNextPage,
    chapterIndex,
    pagesPerScreen,
    numberOfScreens,
  }: {
    turnToNextPage: (params: { page: Page }) => Promise<void>
    chapterIndex: number
    pagesPerScreen: number
    numberOfScreens: number
  },
) => {
  for (let screen = 1; screen <= numberOfScreens; screen++) {
    await turnToNextPage({ page })
    await expect
      .poll(() => readSettledPagination(page))
      .toMatchObject({
        spineItemIndex: chapterIndex,
        ...getScreenOfPage(screen * pagesPerScreen, pagesPerScreen),
      })
  }
}

/**
 * Each page the reader lists for the spine item shown, with where it is in
 * the item: the position of its top-left corner, from the item's top-left
 * corner. Read once the result has settled on the current layout, so that
 * the pages, the item and the page count describe the same layout.
 */
export const readPagesOfShownSpineItem = async (page: Page) => {
  const reader = await getReader(page)
  const handle = await page.waitForFunction((reader) => {
    const { isSettled, begin } = reader.pagination.state
    const { spineItemIndex } = begin

    if (
      !isSettled ||
      spineItemIndex === undefined ||
      !reader.spine.isLayoutCurrentFor(spineItemIndex)
    ) {
      return undefined
    }

    const itemLayout = reader.spine.getSpineItemSpineLayoutInfo(spineItemIndex)

    return {
      numberOfPages: begin.numberOfPagesInSpineItem,
      pages: reader.spine.pages.value.pages
        .filter(({ itemIndex }) => itemIndex === spineItemIndex)
        .map(({ pageIndex, layout }) => ({
          pageIndex,
          x: layout.left,
          y: layout.top,
        })),
      itemSize: { width: itemLayout.width, height: itemLayout.height },
      pageSize: reader.viewport.value.pageSize,
    }
  }, reader)
  const pagesOfSpineItem = await handle.jsonValue()

  if (!pagesOfSpineItem) throw new Error("no settled pagination result")

  return pagesOfSpineItem
}

/**
 * The node the first page shown starts with, by its cfi, and the page the
 * reader finds it on, read with the settled result that names it.
 */
export const readFirstShownNode = async (page: Page) => {
  const reader = await getReader(page)
  const handle = await page.waitForFunction((reader) => {
    const { isSettled, begin } = reader.pagination.state

    if (!isSettled) return undefined

    const { cfi } = begin
    const parsedCfi = cfi ? reader.cfi.parseCfi(cfi) : undefined

    if (!parsedCfi || parsedCfi.isRootCfi) {
      throw new Error(`the first page shown has no node cfi: ${cfi}`)
    }

    const { node, offset, spineItem } = reader.cfi.resolveCfi(parsedCfi)

    if (!node || !spineItem) throw new Error(`${cfi} names no node`)

    return {
      cfi,
      pageIndex: reader.spine.locator.getSpineItemPageIndexFromNode(
        node,
        offset ?? 0,
        spineItem,
      ),
    }
  }, reader)
  const firstShownNode = await handle.jsonValue()

  if (!firstShownNode) throw new Error("no settled pagination result")

  return firstShownNode
}

/**
 * Goes to the page `pageIndex` of a chapter, and waits until the window
 * shows it.
 */
export const goToPageOfChapter = async (
  page: Page,
  { chapterIndex, pageIndex }: { chapterIndex: number; pageIndex: number },
) => {
  await navigateToPageOfSpineItem({
    page,
    spineItemIndex: chapterIndex,
    pageIndex,
  })
  await expect
    .poll(() => readSettledPagination(page))
    .toMatchObject({ spineItemIndex: chapterIndex, beginPageIndex: pageIndex })
}

const getDocumentOfShownChapter = async (page: Page) =>
  (await getReader(page)).evaluateHandle((reader) => {
    const chapterDocument = reader.spineItemsManager.get(
      reader.pagination.state.begin.spineItemIndex,
    )?.loadedDocument

    if (!chapterDocument) throw new Error("the chapter shown has no document")

    return chapterDocument
  })

/**
 * Puts a paragraph at the start of the chapter shown: `text`, then an inline
 * element, then more text. The first page of the chapter then starts with
 * `text`, once the reader has laid out.
 */
export const startShownChapterWithTextBeforeInlineElement = async (
  page: Page,
  text: string,
) =>
  (await getDocumentOfShownChapter(page)).evaluate((chapterDocument, text) => {
    const paragraph = chapterDocument.createElement("p")
    const inlineElement = chapterDocument.createElement("em")

    inlineElement.textContent = "an inline element"
    paragraph.append(text, inlineElement, " and the end of the sentence.")
    chapterDocument.body.prepend(paragraph)
  }, text)

/**
 * Puts a block of preformatted text at the start of the chapter shown: one
 * line of text, then a text of 200 times `blankLine`, long enough to fill
 * several pages, then one more line of text.
 */
export const startShownChapterWithBlankLinesOfPreformattedText = async (
  page: Page,
  blankLine: string,
) =>
  (await getDocumentOfShownChapter(page)).evaluate(
    (chapterDocument, blankLine) => {
      const preformattedBlock = chapterDocument.createElement("pre")

      preformattedBlock.append(
        "The first line of the block.\n",
        chapterDocument.createTextNode(blankLine.repeat(200)),
        "The last line of the block.",
      )
      chapterDocument.body.prepend(preformattedBlock)
    },
    blankLine,
  )

/**
 * Puts a paragraph of `text` at the start of the chapter shown, written in
 * `direction`. The first page of the chapter then starts with `text`, once
 * the reader has laid out.
 */
export const startShownChapterWithParagraph = async (
  page: Page,
  paragraph: { text: string; direction: "ltr" | "rtl" },
) =>
  (await getDocumentOfShownChapter(page)).evaluate(
    (chapterDocument, { text, direction }) => {
      const paragraph = chapterDocument.createElement("p")

      paragraph.dir = direction
      paragraph.textContent = text
      chapterDocument.body.prepend(paragraph)
    },
    paragraph,
  )

/**
 * Replaces the content of the chapter shown with one short paragraph, which
 * fills one page once the reader has laid out.
 */
export const cutShownChapterToParagraph = async (page: Page, text: string) =>
  (await getDocumentOfShownChapter(page)).evaluate((chapterDocument, text) => {
    const paragraph = chapterDocument.createElement("p")

    paragraph.textContent = text
    chapterDocument.body.replaceChildren(paragraph)
  }, text)

/** The size of the frame of the chapter shown, as the window lays it out. */
export const readFrameSizeOfShownChapter = async (page: Page) =>
  (await getDocumentOfShownChapter(page)).evaluate((chapterDocument) => {
    const frame = chapterDocument.defaultView?.frameElement

    if (!frame) throw new Error("the chapter shown has no frame")

    const { width, height } = frame.getBoundingClientRect()

    return { width, height }
  })

/**
 * Where the first page shown starts, as the reader lists it for that page:
 * its first node, the text of that node, and the offset in it. Read with the
 * settled result.
 */
export const readStartOfFirstShownPage = async (page: Page) => {
  const reader = await getReader(page)
  const start = await page.waitForFunction((reader) => {
    const { isSettled, begin } = reader.pagination.state

    if (!isSettled) return undefined

    const firstNode = reader.spine.pages.value.pages.find(
      ({ itemIndex, pageIndex }) =>
        itemIndex === begin.spineItemIndex &&
        pageIndex === begin.pageIndexInSpineItem,
    )?.firstVisibleNode

    if (!firstNode) throw new Error("the first page shown starts in no node")

    return firstNode
  }, reader)
  const node = await start.evaluateHandle((start) => {
    if (!start) throw new Error("no settled pagination result")

    return start.node
  })

  return {
    node,
    text: await node.evaluate((node) => node.textContent ?? ""),
    offset: await start.evaluate((start) => start?.offset),
  }
}

/**
 * Splits a text node of the chapter shown in two at `offset`, and gives the
 * node of the text after `offset`. The text is laid out as before.
 */
export const splitTextNodeOfShownChapter = (
  textNode: JSHandle<Node>,
  offset: number,
) =>
  textNode.evaluateHandle((textNode, offset) => {
    const text = textNode.textContent ?? ""
    const textAfterOffset = textNode.ownerDocument?.createTextNode(
      text.slice(offset),
    )

    if (!textAfterOffset) throw new Error("the text node is in no document")

    textNode.textContent = text.slice(0, offset)
    textNode.parentNode?.insertBefore(textAfterOffset, textNode.nextSibling)

    return textAfterOffset
  }, offset)

type PointInText = { textNode: JSHandle<Node>; offset: number }

/**
 * The pages of the chapter shown that the reader finds for a range of the
 * text of that chapter.
 */
export const readPagesOfRangeInShownChapter = async (
  page: Page,
  range: { start: PointInText; end: PointInText },
) =>
  (await getReader(page)).evaluate((reader, { start, end }) => {
    const spineItem = reader.spineItemsManager.get(
      reader.pagination.state.begin.spineItemIndex,
    )
    const range = start.textNode.ownerDocument?.createRange()

    if (!spineItem || !range) throw new Error("the reader shows no chapter")

    range.setStart(start.textNode, start.offset)
    range.setEnd(end.textNode, end.offset)

    return reader.spine.locator.getSpineItemPageIndexesFromRange(
      range,
      spineItem,
    )
  }, range)

/**
 * Puts a spacer before the text of the chapter shown and another after it,
 * two pages long, in the direction its blocks follow. `moveSpaceBeforeText`
 * then moves the text two pages on, while the chapter keeps its number of
 * pages. A transparent border keeps margins from collapsing through either
 * spacer, so moving the space moves nothing else.
 */
export const addSpacersAroundTextOfShownChapter = async (page: Page) =>
  (await getDocumentOfShownChapter(page)).evaluate((chapterDocument) => {
    const { body } = chapterDocument
    const pageBlockSize = Number.parseFloat(getComputedStyle(body).blockSize)
    const createSpacer = (id: string, blockSize: number) => {
      const spacer = chapterDocument.createElement("div")

      spacer.id = id
      spacer.style.cssText = `margin: 0; padding: 0; border-block-start: 1px solid transparent; block-size: ${blockSize}px;`

      return spacer
    }

    body.prepend(createSpacer("spacer-before-text", 0))
    body.append(createSpacer("spacer-after-text", 2 * pageBlockSize))
  })

/** Moves the space of the spacer after the text to the spacer before it. */
export const moveSpaceBeforeText = async (page: Page) =>
  (await getDocumentOfShownChapter(page)).evaluate((chapterDocument) => {
    const spacerBeforeText =
      chapterDocument.getElementById("spacer-before-text")
    const spacerAfterText = chapterDocument.getElementById("spacer-after-text")

    if (!spacerBeforeText || !spacerAfterText) {
      throw new Error("the chapter shown has no spacers")
    }

    spacerBeforeText.style.blockSize = spacerAfterText.style.blockSize
    spacerAfterText.style.blockSize = "0px"
  })

/**
 * A point in the top margin of a page of a spine item. The margin holds no
 * text, so no link of the book lies under it: a tap on a link does not reach
 * the beforeTapGesture hooks.
 */
export const readPointInTopMarginOfPage = async (
  page: Page,
  spineItemIndex: number,
) => {
  const topMargin = await (await getReader(page)).evaluate(
    (reader, spineItemIndex) => {
      const spineItem = reader.spineItemsManager.get(spineItemIndex)

      return spineItem ? reader.getPageMargins(spineItem).top : 0
    },
    spineItemIndex,
  )

  expect(topMargin, "the page has a top margin to tap").toBeGreaterThan(1)

  return { x: 200, y: Math.floor(topMargin / 2) }
}

export const tapAndReadTappedPage = async (
  page: Page,
  point: { x: number; y: number },
) => {
  const readTappedPages = () =>
    page.evaluate(
      () =>
        // @ts-expect-error set by this scenario's index.tsx
        window.tappedPages as TappedPage[],
    )
  const numberOfTapsBefore = (await readTappedPages()).length

  await page.mouse.click(point.x, point.y)
  await expect
    .poll(async () => (await readTappedPages()).length)
    .toBe(numberOfTapsBefore + 1)

  const tappedPages = await readTappedPages()

  return tappedPages[tappedPages.length - 1]
}
