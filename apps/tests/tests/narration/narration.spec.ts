import { expect, type Page } from "@playwright/test"
import { getNumberOfSentence } from "../../server/numberedSentences"
import { goToLongChapter, navigateToPageOfSpineItem } from "../utils"
import { readSettledPagination } from "../utils/pagination"
import { getReader } from "../utils/reader"
import { test } from "../utils/test"
import { expectBoxToCoverCfiPosition } from "../utils/visibility"
import { openScenarioInWindow, SINGLE_PAGE_WINDOW } from "../utils/windows"
import {
  isNumberedSentenceOnScreen,
  locateBoxesOfPaintedActiveUnit,
  locatePaintedActiveUnit,
  type NarrationReader,
  playAndReadFirstSpokenText,
  readActiveUnit,
  readTagsOfElementsTappedOnPaintedActiveUnit,
} from "./narration"

test.describe("Given a reader that speaks its book, on a later page of a chapter", () => {
  const openThirdPageOfLongChapter = async (page: Page) => {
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
  }

  test("a first play starts with the sentence the page starts in", async ({
    page,
  }) => {
    await openThirdPageOfLongChapter(page)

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
    await openThirdPageOfLongChapter(page)

    await expect(
      locatePaintedActiveUnit(page),
      "what the reader paints before the narration starts",
    ).toHaveCount(0)

    const { firstSpokenText } = await playAndReadFirstSpokenText(page)
    const activeUnit = await readActiveUnit(page)

    expect(
      activeUnit.text,
      "the text of the active unit, which the voice speaks",
    ).toBe(firstSpokenText)
    await expectBoxToCoverCfiPosition(
      page,
      locateBoxesOfPaintedActiveUnit(page).first(),
      activeUnit.cfi,
    )
    expect(
      await readTagsOfElementsTappedOnPaintedActiveUnit(page),
      "what a tap reaches on the boxes on screen: the frame of the document, through the boxes",
    ).toEqual(["IFRAME"])

    await (await getReader<NarrationReader>(page)).evaluate((reader) => {
      reader.narration.stop()
    })

    await expect(
      locatePaintedActiveUnit(page),
      "what the reader paints once the narration stopped",
    ).toHaveCount(0)
  })
})
