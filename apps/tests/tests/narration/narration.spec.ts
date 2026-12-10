import { expect } from "@playwright/test"
import { getNumberOfSentence } from "../../server/numberedSentences"
import { goToLongChapter, navigateToPageOfSpineItem } from "../utils"
import {
  layOutAndSettle,
  readSettledPagination,
  waitForSettled,
} from "../utils/pagination"
import { getReader } from "../utils/reader"
import { test } from "../utils/test"
import {
  openScenarioInWindow,
  SINGLE_PAGE_WINDOW,
  SPREAD_WINDOW,
} from "../utils/windows"
import {
  isNumberedSentenceOnScreen,
  locatePaintedActiveUnit,
  type NarrationReader,
  playAndReadFirstSpokenText,
  playFromLastTextOfSpineItem,
  readPageOfActiveUnit,
  readPaintedActiveUnitAroundNumberedSentence,
  recordTargetTypesOfNavigationRequests,
  speakNextText,
} from "./narration"

test.describe("Given a reader that speaks its book, on a later page of a chapter", () => {
  test("a first play starts with the sentence the page starts in", async ({
    page,
  }) => {
    await openScenarioInWindow(
      page,
      "http://localhost:3333/tests/narration/index.html",
      SINGLE_PAGE_WINDOW,
    )
    const { chapterIndex } = await goToLongChapter(page)

    await navigateToPageOfSpineItem({
      page,
      spineItemIndex: chapterIndex,
      pageIndex: 2,
    })
    await expect
      .poll(() => readSettledPagination(page))
      .toMatchObject({ spineItemIndex: chapterIndex, beginPageIndex: 2 })

    const { firstSpokenText, spokenTexts } =
      await playAndReadFirstSpokenText(page)
    const sentenceNumber = getNumberOfSentence(firstSpokenText ?? "")

    expect(spokenTexts, "the voice speaks one text at a time").toHaveLength(1)

    if (sentenceNumber === undefined) {
      throw new Error(
        `the voice spoke "${firstSpokenText}", which is not a numbered sentence`,
      )
    }

    expect(
      await isNumberedSentenceOnScreen(page, sentenceNumber),
      "whether the sentence spoken has text on the page",
    ).toBe(true)
    expect(
      sentenceNumber,
      "the sentence spoken, on a page that the first sentence does not reach",
    ).toBeGreaterThan(1)
    expect(
      await isNumberedSentenceOnScreen(page, sentenceNumber - 1),
      "whether the sentence before it has text on the page",
    ).toBe(false)
  })

  test("paints the sentence it speaks on the page, until the narration stops", async ({
    page,
  }) => {
    await openScenarioInWindow(
      page,
      "http://localhost:3333/tests/narration/index.html",
      SINGLE_PAGE_WINDOW,
    )
    const { chapterIndex } = await goToLongChapter(page)

    await navigateToPageOfSpineItem({
      page,
      spineItemIndex: chapterIndex,
      pageIndex: 2,
    })
    await expect
      .poll(() => readSettledPagination(page))
      .toMatchObject({ spineItemIndex: chapterIndex, beginPageIndex: 2 })

    await expect(
      locatePaintedActiveUnit(page),
      "what the reader paints before the narration starts",
    ).toHaveCount(0)

    const { firstSpokenText } = await playAndReadFirstSpokenText(page)
    const sentenceNumber = getNumberOfSentence(firstSpokenText ?? "")

    if (sentenceNumber === undefined) {
      throw new Error(
        `the voice spoke "${firstSpokenText}", which is not a numbered sentence`,
      )
    }

    expect(
      await readPaintedActiveUnitAroundNumberedSentence(page, sentenceNumber),
      `what the reader paints around sentence ${sentenceNumber}, which is spoken`,
    ).toEqual({
      coversLastCharacterOfSentenceBefore: false,
      coversFirstCharacterOfSentence: true,
      coversLastCharacterOfSentence: true,
      coversFirstCharacterOfSentenceAfter: false,
      isOnScreen: true,
      // A tap goes through the boxes, to the document of the chapter.
      tagsOfElementsTappedThroughBoxesOnScreen: ["IFRAME"],
    })

    await (await getReader<NarrationReader>(page)).evaluate((reader) => {
      reader.narration.stop()
    })

    await expect(
      locatePaintedActiveUnit(page),
      "what the reader paints once the narration stopped",
    ).toHaveCount(0)
  })
})

test.describe("Given a reader that speaks its book, from the first page of a chapter", () => {
  /** More sentences than the pages a test goes through hold. */
  const MAX_NUMBER_OF_SENTENCES = 150

  const openChapterAndPlay = async (
    page: Parameters<typeof speakNextText>[0],
  ) => {
    await openScenarioInWindow(
      page,
      "http://localhost:3333/tests/narration/index.html",
      SINGLE_PAGE_WINDOW,
    )
    const { chapterIndex } = await goToLongChapter(page)

    await playAndReadFirstSpokenText(page)

    return { chapterIndex }
  }

  test("the reader turns the page with the narration, so that each sentence spoken has text on the page", async ({
    page,
  }) => {
    await openChapterAndPlay(page)

    const pagesShown = new Set<number | undefined>()

    for (
      let numberOfSentences = 0;
      numberOfSentences < MAX_NUMBER_OF_SENTENCES && pagesShown.size < 3;
      numberOfSentences++
    ) {
      const sentenceNumber = getNumberOfSentence(await speakNextText(page))

      if (sentenceNumber === undefined) {
        throw new Error(
          "the voice spoke a text that is not a numbered sentence",
        )
      }

      await expect
        .poll(() => isNumberedSentenceOnScreen(page, sentenceNumber), {
          message: `whether sentence ${sentenceNumber}, which is spoken, has text on the page`,
        })
        .toBe(true)
      pagesShown.add((await readSettledPagination(page)).beginPageIndex)
    }

    expect(
      [...pagesShown],
      "the pages the reader showed while the narration went through them",
    ).toEqual([0, 1, 2])
  })

  test("the reader stays where the user takes it, and follows again once it shows the sentence spoken", async ({
    page,
  }) => {
    const { chapterIndex } = await openChapterAndPlay(page)

    // The user goes to a later page while the first page is read.
    await navigateToPageOfSpineItem({
      page,
      spineItemIndex: chapterIndex,
      pageIndex: 5,
    })
    await expect
      .poll(() => readSettledPagination(page))
      .toMatchObject({ spineItemIndex: chapterIndex, beginPageIndex: 5 })

    // The narration goes on to the second page.
    let pageOfSentenceSpoken = await readPageOfActiveUnit(page)

    for (
      let numberOfSentences = 0;
      numberOfSentences < MAX_NUMBER_OF_SENTENCES && pageOfSentenceSpoken < 1;
      numberOfSentences++
    ) {
      await speakNextText(page)
      pageOfSentenceSpoken = await readPageOfActiveUnit(page)
    }

    expect(pageOfSentenceSpoken, "the page of the sentence spoken").toBe(1)
    expect(
      await readSettledPagination(page),
      "the page the reader shows, where the user took it",
    ).toMatchObject({ spineItemIndex: chapterIndex, beginPageIndex: 5 })

    // The user comes back to the page that is read.
    await navigateToPageOfSpineItem({
      page,
      spineItemIndex: chapterIndex,
      pageIndex: 1,
    })
    await expect
      .poll(() => readSettledPagination(page))
      .toMatchObject({ spineItemIndex: chapterIndex, beginPageIndex: 1 })

    for (
      let numberOfSentences = 0;
      numberOfSentences < MAX_NUMBER_OF_SENTENCES && pageOfSentenceSpoken < 2;
      numberOfSentences++
    ) {
      await speakNextText(page)
      pageOfSentenceSpoken = await readPageOfActiveUnit(page)
    }

    expect(pageOfSentenceSpoken, "the page of the sentence spoken").toBe(2)
    await expect
      .poll(() => readSettledPagination(page), {
        message: "the page the reader shows, with the narration again",
      })
      .toMatchObject({ spineItemIndex: chapterIndex, beginPageIndex: 2 })
  })

  test("the reader stays with the narration when a larger font moves the sentence spoken to another page", async ({
    page,
  }) => {
    const { chapterIndex } = await openChapterAndPlay(page)

    // The narration goes on to the second page, then some sentences into
    // it: the sentence spoken is not the one the page starts with, which a
    // layout keeps on the page by itself.
    let pageOfSentenceSpoken = await readPageOfActiveUnit(page)
    let textSpoken = ""

    for (
      let numberOfSentences = 0;
      numberOfSentences < MAX_NUMBER_OF_SENTENCES && pageOfSentenceSpoken < 1;
      numberOfSentences++
    ) {
      textSpoken = await speakNextText(page)
      pageOfSentenceSpoken = await readPageOfActiveUnit(page)
    }

    for (const _ of Array.from({ length: 4 })) {
      textSpoken = await speakNextText(page)
    }

    const sentenceNumber = getNumberOfSentence(textSpoken)

    if (sentenceNumber === undefined) {
      throw new Error("the voice spoke a text that is not a numbered sentence")
    }

    expect(
      await readPageOfActiveUnit(page),
      "the page of the sentence spoken, some sentences into the second page",
    ).toBe(1)
    await expect
      .poll(() => readSettledPagination(page))
      .toMatchObject({ spineItemIndex: chapterIndex, beginPageIndex: 1 })

    await layOutAndSettle(page, { settings: { fontScale: 3 } })

    expect(
      await readPageOfActiveUnit(page),
      "the page of the sentence spoken, which the larger font moved",
    ).toBeGreaterThan(3)
    await expect
      .poll(() => isNumberedSentenceOnScreen(page, sentenceNumber), {
        message: `whether sentence ${sentenceNumber}, which is spoken, has text on the page`,
      })
      .toBe(true)
  })

  test("the reader is asked nothing when a layout leaves the sentence spoken on the page", async ({
    page,
  }) => {
    const { chapterIndex } = await openChapterAndPlay(page)

    // The narration takes the reader to the third page: the sentence spoken
    // is the one that page starts with, which a layout keeps on the page.
    let textSpoken = ""

    for (
      let numberOfSentences = 0;
      numberOfSentences < MAX_NUMBER_OF_SENTENCES &&
      (await readSettledPagination(page)).beginPageIndex !== 2;
      numberOfSentences++
    ) {
      textSpoken = await speakNextText(page)
      await waitForSettled(page)
    }

    const sentenceNumber = getNumberOfSentence(textSpoken)

    if (sentenceNumber === undefined) {
      throw new Error("the voice spoke a text that is not a numbered sentence")
    }

    expect(
      await readSettledPagination(page),
      "the page the reader shows, where the narration took it",
    ).toMatchObject({ spineItemIndex: chapterIndex, beginPageIndex: 2 })

    const readTargetTypesOfNavigationRequests =
      await recordTargetTypesOfNavigationRequests(page)

    // A font that changes the pages of the chapters before this one too:
    // the page of the sentence gets another place in the book.
    await layOutAndSettle(page, { settings: { fontScale: 1.15 } })

    expect(
      await isNumberedSentenceOnScreen(page, sentenceNumber),
      `whether sentence ${sentenceNumber}, which is spoken, has text on the page`,
    ).toBe(true)
    expect(
      await readTargetTypesOfNavigationRequests(),
      "the navigation requests made over the layout",
    ).toEqual([])
  })
})

test.describe("Given a reader that speaks its book, in a spread of two pages", () => {
  /** More sentences than the pages the test goes through hold. */
  const MAX_NUMBER_OF_SENTENCES = 150

  test("the reader stays while the sentence spoken is on the right page, and goes to the next spread with one request", async ({
    page,
  }) => {
    await openScenarioInWindow(
      page,
      "http://localhost:3333/tests/narration/index.html",
      SPREAD_WINDOW,
    )
    const { chapterIndex } = await goToLongChapter(page)
    const { beginPageIndex: leftPage, endPageIndex: rightPage } =
      await readSettledPagination(page)

    if (leftPage === undefined || rightPage === undefined) {
      throw new Error("the reader shows no page of the chapter")
    }

    expect(rightPage, "the right page of the spread shown").toBe(leftPage + 1)

    const readTargetTypesOfNavigationRequests =
      await recordTargetTypesOfNavigationRequests(page)

    await playAndReadFirstSpokenText(page)

    // The narration goes on to the right page.
    let pageOfSentenceSpoken = await readPageOfActiveUnit(page)

    for (
      let numberOfSentences = 0;
      numberOfSentences < MAX_NUMBER_OF_SENTENCES &&
      pageOfSentenceSpoken < rightPage;
      numberOfSentences++
    ) {
      await speakNextText(page)
      pageOfSentenceSpoken = await readPageOfActiveUnit(page)
    }

    expect(pageOfSentenceSpoken, "the page of the sentence spoken").toBe(
      rightPage,
    )
    expect(
      await readTargetTypesOfNavigationRequests(),
      "the navigation requests made while the spread shows the sentence",
    ).toEqual([])
    expect(
      await readSettledPagination(page),
      "the spread the reader shows",
    ).toMatchObject({
      spineItemIndex: chapterIndex,
      beginPageIndex: leftPage,
      endPageIndex: rightPage,
    })

    // The narration goes on to the page after the spread.
    let textSpoken = ""

    for (
      let numberOfSentences = 0;
      numberOfSentences < MAX_NUMBER_OF_SENTENCES &&
      pageOfSentenceSpoken <= rightPage;
      numberOfSentences++
    ) {
      textSpoken = await speakNextText(page)
      pageOfSentenceSpoken = await readPageOfActiveUnit(page)
    }

    const sentenceNumber = getNumberOfSentence(textSpoken)

    if (sentenceNumber === undefined) {
      throw new Error("the voice spoke a text that is not a numbered sentence")
    }

    await expect
      .poll(() => readSettledPagination(page), {
        message: "the spread the reader shows, with the narration",
      })
      .toMatchObject({
        spineItemIndex: chapterIndex,
        beginPageIndex: rightPage + 1,
      })
    expect(
      await isNumberedSentenceOnScreen(page, sentenceNumber),
      `whether sentence ${sentenceNumber}, which is spoken, has text on the spread`,
    ).toBe(true)
    expect(
      await readTargetTypesOfNavigationRequests(),
      "the navigation requests made: the one to the next spread",
    ).toEqual(["cfi"])
  })
})

test.describe("Given a reader that speaks a book that scrolls", () => {
  /** More sentences than a screen of the chapter holds. */
  const MAX_NUMBER_OF_SENTENCES_ON_SCREEN = 150
  /** More sentences than there are from the last text of a chapter on. */
  const MAX_NUMBER_OF_SENTENCES_TO_END_OF_CHAPTER = 10

  test("the reader goes to the start of the spine item the narration reaches, and is not moved inside one", async ({
    page,
  }) => {
    await openScenarioInWindow(
      page,
      "http://localhost:3333/tests/narration/index.html",
      SINGLE_PAGE_WINDOW,
    )
    const { chapterIndex } = await goToLongChapter(page)

    await layOutAndSettle(page, { settings: { pageTurnMode: "scrollable" } })

    const reader = await getReader<NarrationReader>(page)
    const readTopOfScreenInBook = () =>
      reader.evaluate((reader) => reader.navigation.getNavigation().position.y)
    const readTopOfSpineItemInBook = (spineItemIndex: number) =>
      reader.evaluate(
        (reader, spineItemIndex) =>
          reader.spine.getSpineItemSpineLayoutInfo(spineItemIndex).top,
        spineItemIndex,
      )
    const topOfChapterInBook = await readTopOfSpineItemInBook(chapterIndex)

    expect(
      await readTopOfScreenInBook(),
      "the top of the screen, at the start of the chapter",
    ).toBe(topOfChapterInBook)

    const readTargetTypesOfNavigationRequests =
      await recordTargetTypesOfNavigationRequests(page)

    await playAndReadFirstSpokenText(page)

    // A spine item of a book that scrolls is one page, and the reader is
    // taken to a page: the narration goes on below the screen.
    let isSentenceSpokenOnScreen = true

    for (
      let numberOfSentences = 0;
      numberOfSentences < MAX_NUMBER_OF_SENTENCES_ON_SCREEN &&
      isSentenceSpokenOnScreen;
      numberOfSentences++
    ) {
      const sentenceNumber = getNumberOfSentence(await speakNextText(page))

      if (sentenceNumber === undefined) {
        throw new Error(
          "the voice spoke a text that is not a numbered sentence",
        )
      }

      await waitForSettled(page)
      isSentenceSpokenOnScreen = await isNumberedSentenceOnScreen(
        page,
        sentenceNumber,
      )
    }

    expect(
      isSentenceSpokenOnScreen,
      "whether the sentence spoken is on screen",
    ).toBe(false)
    expect(
      await readTargetTypesOfNavigationRequests(),
      "the navigation requests made inside the chapter",
    ).toEqual([])
    expect(
      await readTopOfScreenInBook(),
      "the top of the screen, still at the start of the chapter",
    ).toBe(topOfChapterInBook)

    // The narration reaches the chapter after this one.
    await playFromLastTextOfSpineItem(page, chapterIndex)

    const readSpineItemIndexOfSentenceSpoken = () =>
      reader.evaluate(
        (reader) => reader.narration.state.activeUnit?.spineItemIndex,
      )

    for (
      let numberOfSentences = 0;
      numberOfSentences < MAX_NUMBER_OF_SENTENCES_TO_END_OF_CHAPTER &&
      (await readSpineItemIndexOfSentenceSpoken()) === chapterIndex;
      numberOfSentences++
    ) {
      await speakNextText(page)
    }

    expect(
      await readSpineItemIndexOfSentenceSpoken(),
      "the spine item of the sentence spoken",
    ).toBe(chapterIndex + 1)
    await expect
      .poll(readTopOfScreenInBook, {
        message: "the top of the screen, at the start of the next chapter",
      })
      .toBe(await readTopOfSpineItemInBook(chapterIndex + 1))
    expect(
      await readTargetTypesOfNavigationRequests(),
      "the navigation requests made: the one to the next chapter",
    ).toEqual(["cfi"])
  })
})
