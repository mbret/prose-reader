import { expect, type Page } from "@playwright/test"
import type { Annotation } from "@prose-reader/enhancer-annotations"
import {
  getLongChapterIndex,
  navigateToPageOfSpineItem,
  navigateToSpineItem,
} from "../../utils"
import { readSettledPagination, waitForSettled } from "../../utils/pagination"
import { getReader } from "../../utils/reader"
import { test } from "../../utils/test"
import { marker, tapTopRightCorner, url, windowSize } from "./bookmarksPage"

const readAnnotationIdsOfApp = (page: Page) =>
  page.evaluate(() => {
    const annotations: Annotation[] = JSON.parse(
      sessionStorage.getItem("annotations") ?? "[]",
    )

    return annotations.map(({ id }) => id)
  })

const expectNumberOfAnnotationsOfApp = (page: Page, expected: number) =>
  expect
    .poll(async () => (await readAnnotationIdsOfApp(page)).length)
    .toBe(expected)

/**
 * Holds the idle callbacks the page asks for from now on, until `release` is
 * called. The reader first locates a bookmark's cfi on one, so a new bookmark
 * has no page in that time.
 */
const holdIdleCallbacks = (page: Page) =>
  page.evaluateHandle(() => {
    // WebKit has neither, and the reader then uses a timer. Once defined here,
    // the reader uses them there too.
    const { requestIdleCallback, cancelIdleCallback } = window
    const heldCallbacks = new Map<number, IdleRequestCallback>()
    let lastHandle = 0

    // Negative, so that none is a handle of the browser.
    window.requestIdleCallback = (callback) => {
      lastHandle--
      heldCallbacks.set(lastHandle, callback)

      return lastHandle
    }
    window.cancelIdleCallback = (handle) => {
      if (!heldCallbacks.delete(handle)) cancelIdleCallback?.(handle)
    }

    return {
      release: () => {
        window.requestIdleCallback = requestIdleCallback

        for (const callback of heldCallbacks.values()) {
          callback({ didTimeout: false, timeRemaining: () => 0 })
        }

        heldCallbacks.clear()
      },
    }
  })

/**
 * Makes the chapter at `chapterIndex` one empty element, a few pages long,
 * once its document loads. No page of it has a node of its own.
 */
const replaceChapterByOneLongElement = async (
  page: Page,
  chapterIndex: number,
) =>
  (await getReader(page)).evaluate((reader, chapterIndex) => {
    const chapter = reader.spineItemsManager.get(chapterIndex)

    reader.hookManager.register("item.onDocumentLoad", async ({ itemId }) => {
      const chapterDocument =
        chapter?.renderer.getDocumentFrame()?.contentDocument

      if (itemId !== chapter?.item.id || !chapterDocument) return

      const longElement = chapterDocument.createElement("div")

      longElement.style.height = "3000px"
      chapterDocument.body.replaceChildren(longElement)
    })
  }, chapterIndex)

test.beforeEach(async ({ page }) => {
  await page.setViewportSize(windowSize)
  await page.goto(url)
  await waitForSettled(page)
})

test("each tap on the corner of a page undoes the one before it, before the reader locates the bookmark", async ({
  page,
}) => {
  const chapterIndex = await getLongChapterIndex(page)

  await navigateToSpineItem({ page, index: chapterIndex })
  await waitForSettled(page)
  await navigateToPageOfSpineItem({
    page,
    spineItemIndex: chapterIndex,
    pageIndex: 3,
  })
  expect(await readSettledPagination(page)).toMatchObject({
    spineItemIndex: chapterIndex,
    beginPageIndex: 3,
  })

  const heldIdleCallbacks = await holdIdleCallbacks(page)

  for (const numberOfAnnotations of [1, 0, 1]) {
    await tapTopRightCorner(page)
    await expectNumberOfAnnotationsOfApp(page, numberOfAnnotations)
  }

  await expect(page.locator(marker)).toHaveCount(0)

  await heldIdleCallbacks.evaluate(({ release }) => release())
  await expect(page.locator(marker)).toBeInViewport()
})

test("a tap on a page keeps the bookmark of another page whose cfi is the same", async ({
  page,
}) => {
  const chapterIndex = await getLongChapterIndex(page)

  await replaceChapterByOneLongElement(page, chapterIndex)
  await navigateToSpineItem({ page, index: chapterIndex })

  const firstPage = await readSettledPagination(page)

  expect(firstPage).toMatchObject({
    spineItemIndex: chapterIndex,
    beginPageIndex: 0,
  })

  await tapTopRightCorner(page)
  await expect(page.locator(marker)).toBeInViewport()

  const [idOfBookmarkOfFirstPage] = await readAnnotationIdsOfApp(page)

  await navigateToPageOfSpineItem({
    page,
    spineItemIndex: chapterIndex,
    pageIndex: 1,
  })

  const secondPage = await readSettledPagination(page)

  expect(secondPage).toMatchObject({
    spineItemIndex: chapterIndex,
    beginPageIndex: 1,
  })
  expect(secondPage.cfi, "the two pages have the same cfi").toBe(firstPage.cfi)

  await tapTopRightCorner(page)
  await expect
    .poll(() => readAnnotationIdsOfApp(page), "the app got the tap")
    .not.toEqual([idOfBookmarkOfFirstPage])

  expect(await readAnnotationIdsOfApp(page)).toContain(idOfBookmarkOfFirstPage)
})
