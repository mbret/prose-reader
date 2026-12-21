import { expect, type Page } from "@playwright/test"
import { waitForSpineItemReady } from "../../utils"
import {
  layOutAndSettle,
  readSettledBeginWithReadingPosition,
  resizeAndSettle,
  waitForSettledOnCurrentLayout,
} from "../../utils/pagination"
import { getReader } from "../../utils/reader"
import { test } from "../../utils/test"

/**
 * A chapter of this book is one image, several screens tall. A place in the
 * chapter is a point of the image, which its cfi names in percent (EPUB CFI
 * 3.1.6): the image has another height at each width of the screen.
 */

const url = "http://localhost:3333/tests/layout/webtoon/index.html"

const portrait = { width: 536, height: 842 }
const landscape = { width: 900, height: 600 }

const openBook = async (page: Page, cfi?: string) => {
  await page.setViewportSize(portrait)
  await page.goto(cfi ? `${url}?cfi=${encodeURIComponent(cfi)}` : url)
  await waitForSpineItemReady(page, [0, 1])
  await waitForSettledOnCurrentLayout(page)
}

/** How much of the image of a chapter is above the screen, from 0 to 1. */
const readShareOfImageAboveScreen = async (page: Page, chapterIndex: number) =>
  (await getReader(page)).evaluate((reader, chapterIndex) => {
    const spineItem = reader.book.spineItemsManager.get(chapterIndex)
    const image = spineItem?.loadedDocument?.querySelector("img")
    const frame = spineItem?.renderer.getDocumentFrame()

    if (!image || !frame) throw new Error("the chapter has no loaded image")

    const { top, height } = image.getBoundingClientRect()

    return -(frame.getBoundingClientRect().top + top) / height
  }, chapterIndex)

/** Scrolls the start of the book to a share of its first image. */
const scrollIntoFirstImage = async (page: Page, share: number) => {
  const { readingPosition: atStart } =
    await readSettledBeginWithReadingPosition(page)

  await (await getReader(page)).evaluate((reader, share) => {
    const { element } = reader.book.navigator.scrollNavigationController.value

    element?.scrollTo({
      top: Math.round(
        reader.book.spine.getSpineItemSpineLayoutInfo(0).height * share,
      ),
    })
  }, share)

  await expect
    .poll(
      async () =>
        (await readSettledBeginWithReadingPosition(page)).readingPosition.cfi,
      "the reading position once the scroll is over",
    )
    .not.toBe(atStart.cfi)
  await waitForSettledOnCurrentLayout(page)

  return (await readSettledBeginWithReadingPosition(page)).readingPosition
}

const expectShareOfFirstImageAboveScreen = (page: Page, share: number) =>
  expect
    .poll(
      async () =>
        Math.abs((await readShareOfImageAboveScreen(page, 0)) - share),
      "how far the top of the screen is from the point of the image",
    )
    // A pixel or two of the image.
    .toBeLessThan(0.001)

test.describe("Given a book that the user scrolled into a tall image", () => {
  test("the reading position is the point of the image at the top of the screen, and the book opens there", async ({
    page,
  }) => {
    await openBook(page)

    const { cfi, status } = await scrollIntoFirstImage(page, 0.4)

    expect(status).toBe("success")
    expect(Number(cfi.match(/@0:([\d.]+)\)$/)?.[1])).toBeCloseTo(40, 0)

    await openBook(page, cfi)

    await expectShareOfFirstImageAboveScreen(page, 0.4)
    expect(
      (await readSettledBeginWithReadingPosition(page)).readingPosition.cfi,
    ).toBe(cfi)
  })

  test("the point stays at the top of the screen when the window takes another width, and back", async ({
    page,
  }) => {
    await openBook(page)
    await scrollIntoFirstImage(page, 0.4)

    await resizeAndSettle(page, landscape)
    await expectShareOfFirstImageAboveScreen(page, 0.4)

    await resizeAndSettle(page, portrait)
    await expectShareOfFirstImageAboveScreen(page, 0.4)
  })

  test("the point stays at the top of the screen after a layout that changes nothing", async ({
    page,
  }) => {
    await openBook(page)
    await scrollIntoFirstImage(page, 0.4)

    const readScroll = async () =>
      (await getReader(page)).evaluate(
        ({ navigation }) => navigation.getNavigation().position.y,
      )
    const scroll = await readScroll()

    await layOutAndSettle(page)

    expect(await readScroll()).toBe(scroll)
  })
})

test.describe("Given the page of a tall image that pagination shows", () => {
  test("its cfi is the one of that page: it is located there, and takes the reader back there", async ({
    page,
  }) => {
    await openBook(page)
    await scrollIntoFirstImage(page, 0.5)

    const { cfi, pageIndex } = await readSettledBeginWithReadingPosition(page)

    if (!cfi) throw new Error("the page has no cfi")

    expect(pageIndex).toBeGreaterThan(0)
    expect(
      await (await getReader(page)).evaluate(
        (reader, cfi) =>
          new Promise<number>((resolve) => {
            reader
              .locateResource({ cfi }, { mode: "shallow" })
              .subscribe(({ meta: { itemPageIndex } }) => {
                if (itemPageIndex !== undefined) resolve(itemPageIndex)
              })
          }),
        cfi,
      ),
    ).toBe(pageIndex)

    await openBook(page, cfi)

    expect((await readSettledBeginWithReadingPosition(page)).pageIndex).toBe(
      pageIndex,
    )
  })
})
