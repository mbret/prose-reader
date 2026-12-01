import { expect } from "@playwright/test"
import { getNumberOfSentence } from "../../server/numberedSentences"
import { goToLongChapter, navigateToPageOfSpineItem } from "../utils"
import { layOutAndSettle, readSettledPagination } from "../utils/pagination"
import { getReader } from "../utils/reader"
import { test } from "../utils/test"
import { openScenarioInWindow, SINGLE_PAGE_WINDOW } from "../utils/windows"
import {
  isNumberedSentenceOnScreen,
  type NarrationReader,
  playAndReadFirstSpokenText,
  readPageOfActiveUnit,
  readPaintedActiveUnit,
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

    expect(
      await readPaintedActiveUnit(page),
      "what the chapter paints before the narration starts",
    ).toBeUndefined()

    const { firstSpokenText } = await playAndReadFirstSpokenText(page)

    expect(await readPaintedActiveUnit(page)).toEqual({
      text: firstSpokenText,
      isOnScreen: true,
    })

    await (await getReader<NarrationReader>(page)).evaluate((reader) => {
      reader.narration.stop()
    })

    expect(
      await readPaintedActiveUnit(page),
      "what the chapter paints once the narration stopped",
    ).toBeUndefined()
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
})
