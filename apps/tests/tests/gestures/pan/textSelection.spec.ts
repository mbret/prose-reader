import { expect, type Page } from "@playwright/test"
import { goToLongChapter } from "../../utils"
import { readSettledPagination, waitForSettled } from "../../utils/pagination"
import { pan } from "../../utils/pan"
import { getReader } from "../../utils/reader"
import { test } from "../../utils/test"

const url = "http://localhost:3333/tests/gestures/pan/index.html?book=text"
// portrait, so a single page spans the window
const windowSize = { width: 400, height: 600 }

const selectFirstParagraph = async (page: Page, chapterIndex: number) => {
  const reader = await getReader(page)

  await reader.evaluate((reader, chapterIndex) => {
    const chapter = reader.spineItemsManager.get(chapterIndex)?.loadedDocument
    const paragraph = chapter?.querySelector("p")

    if (!paragraph) throw new Error("the chapter has no paragraph")

    chapter?.getSelection()?.selectAllChildren(paragraph)
  }, chapterIndex)
  await page.waitForFunction(
    (reader) => reader.selection.getSelection() !== undefined,
    reader,
  )
}

const clearSelection = async (page: Page, chapterIndex: number) => {
  const reader = await getReader(page)

  await reader.evaluate((reader, chapterIndex) => {
    reader.spineItemsManager
      .get(chapterIndex)
      ?.loadedDocument?.getSelection()
      ?.removeAllRanges()
  }, chapterIndex)
  await page.waitForFunction(
    (reader) => reader.selection.getSelection() === undefined,
    reader,
  )
}

/**
 * The events are dispatched on the reader's element: a mouse pressed on the
 * text would clear the selection, and its drag would make another one.
 */
const panToNextPage = (page: Page) =>
  pan(page.locator("[data-prose-reader-container]"), -300)

test("a pan turns no page while text is selected, and turns one again once the selection is gone", async ({
  page,
}) => {
  await page.setViewportSize(windowSize)
  await page.goto(url)
  await waitForSettled(page)

  const { chapterIndex } = await goToLongChapter(page)

  await selectFirstParagraph(page, chapterIndex)
  await panToNextPage(page)

  expect(
    await readSettledPagination(page),
    "the page shown after a pan with text selected",
  ).toMatchObject({ spineItemIndex: chapterIndex, beginPageIndex: 0 })

  await clearSelection(page, chapterIndex)
  await panToNextPage(page)

  expect(
    await readSettledPagination(page),
    "the page shown after a pan once the selection is gone",
  ).toMatchObject({ spineItemIndex: chapterIndex, beginPageIndex: 1 })
})
