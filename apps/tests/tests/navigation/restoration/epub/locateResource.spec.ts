import { expect } from "@playwright/test"
import {
  getLongChapterIndex,
  navigateToPageOfSpineItem,
  navigateToSpineItem,
  waitForSpineItemUnloaded,
} from "../../../utils"
import {
  layOutAndSettle,
  readSettledPagination,
  waitForSettled,
} from "../../../utils/pagination"
import { getReader } from "../../../utils/reader"
import { test } from "../../../utils/test"

const url = "http://localhost:3333/tests/navigation/restoration/epub/index.html"

/**
 * The first reading of a located resource waits for the browser to be idle,
 * so a reader destroyed right after `locateResource()` is destroyed before
 * that reading.
 */
test.describe("Given a resource located on a reader destroyed right away", () => {
  test("its result completes as the reader is destroyed", async ({ page }) => {
    await page.goto(url)
    await waitForSettled(page)

    const locateResult = await (await getReader(page)).evaluate((reader) => {
      const item = reader.book.spineItemsManager.get(1)

      if (!item) return "the book has no second item"

      let isComplete = false

      reader.locateResource(item).subscribe({
        complete: () => {
          isComplete = true
        },
      })
      reader.destroy()

      return isComplete ? "complete" : "still open"
    })

    expect(locateResult).toBe("complete")
  })
})

/**
 * A shallow locate loads nothing. Until the chapter is laid out, it gives the
 * cfi no page: the chapter's first page would be a page the cfi is not on, and
 * a bookmark marker would show there from the moment the chapter is ready
 * until the locate catches up with its layout.
 */
test.describe("Given a cfi past the first page of a chapter that is not loaded, located without loading it", () => {
  test("it gives no page until the chapter is laid out, then the page of the cfi", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 536, height: 842 })
    await page.goto(`${url}?preload=0`)
    await waitForSettled(page)

    const chapterIndex = await getLongChapterIndex(page)

    // Its pages exist once it is laid out.
    await navigateToSpineItem({ page, index: chapterIndex })
    await waitForSettled(page)
    await navigateToPageOfSpineItem({
      page,
      spineItemIndex: chapterIndex,
      pageIndex: 3,
    })
    await waitForSettled(page)

    const { cfi, spineItemIndex, beginPageIndex } =
      await readSettledPagination(page)
    const reader = await getReader(page)

    // The cfi of page 3's first visible node may start on page 2: not on the
    // chapter's first page either way.
    expect({
      spineItemIndex,
      beginPageIndex,
      isRootCfi: await reader.evaluate(
        (reader, cfi) => reader.book.cfi.parseCfi(cfi)?.isRootCfi,
        cfi,
      ),
    }).toEqual({
      spineItemIndex: chapterIndex,
      beginPageIndex: 3,
      isRootCfi: false,
    })

    await navigateToSpineItem({ page, index: 0 })
    await waitForSettled(page)
    await waitForSpineItemUnloaded(page, [chapterIndex])

    const locatedPages = await reader.evaluateHandle((reader, cfi) => {
      const chapter = reader.book.spineItemsManager.get(
        reader.book.cfi.parseCfi(cfi)?.itemIndex,
      )
      const pages: {
        isChapterReady: boolean | undefined
        itemPageIndex?: number
        absolutePageIndex?: number
      }[] = []

      reader
        .locateResource({ cfi }, { mode: "shallow" })
        .subscribe(({ meta: { itemPageIndex, absolutePageIndex } }) => {
          pages.push({
            isChapterReady: chapter?.value.isReady,
            itemPageIndex,
            absolutePageIndex,
          })
        })

      return pages
    }, cfi)

    // Located once with the chapter unloaded.
    await expect
      .poll(() => locatedPages.evaluate((pages) => pages.length))
      .toBeGreaterThan(0)

    await navigateToSpineItem({ page, index: chapterIndex })
    await waitForSettled(page)

    // Then located again once the chapter is laid out.
    await expect
      .poll(() =>
        locatedPages.evaluate((pages) =>
          pages.some(({ isChapterReady }) => isChapterReady),
        ),
      )
      .toBe(true)

    const pages = await locatedPages.jsonValue()
    const pageWhileChapterReady = pages.find(
      ({ isChapterReady }) => isChapterReady,
    )?.itemPageIndex

    expect(pageWhileChapterReady).toBeGreaterThan(0)
    expect(
      pages.map(({ itemPageIndex }) => itemPageIndex),
      "every page given is the page of the cfi",
    ).toEqual(
      pages.map(({ itemPageIndex }) =>
        itemPageIndex === undefined ? undefined : pageWhileChapterReady,
      ),
    )
    expect(
      pages.map(({ absolutePageIndex }) => absolutePageIndex === undefined),
      "no absolute page without a page in the chapter",
    ).toEqual(pages.map(({ itemPageIndex }) => itemPageIndex === undefined))
  })
})

/**
 * A larger font lays the chapter out again. Until its pages are published, the
 * chapter's document may already differ from the layout the published pages
 * describe, and a page measured then could be neither the page before nor the
 * one after.
 */
test.describe("Given cfis of a chapter that a change of font size lays out again", () => {
  test("each one has the page the reader shows for it once the new pages are published, and before that only a page kept from the pages published before", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 536, height: 842 })
    await page.goto(url)
    await waitForSettled(page)

    const chapterIndex = await getLongChapterIndex(page)
    const reader = await getReader(page)

    await navigateToSpineItem({ page, index: chapterIndex })
    await waitForSettled(page)
    await navigateToPageOfSpineItem({
      page,
      spineItemIndex: chapterIndex,
      pageIndex: 5,
    })

    const { cfi: cfiLocatedMeanwhile } = await readSettledPagination(page)

    await navigateToPageOfSpineItem({
      page,
      spineItemIndex: chapterIndex,
      pageIndex: 3,
    })

    const { cfi: cfiLocatedBefore } = await readSettledPagination(page)

    // Show the cfi's own page: the cfi of page 3's first visible node may
    // start on page 2.
    await reader.evaluate(
      (reader, cfi) => reader.navigation.goToCfi(cfi),
      cfiLocatedBefore,
    )

    const shownBefore = await readSettledPagination(page)
    const locatedPages = await reader.evaluateHandle(
      (reader, { cfiLocatedBefore, cfiLocatedMeanwhile }) => {
        type LocatedPage = {
          itemPageIndex: number | undefined
          isChapterLayoutCurrent: boolean
        }

        const located: {
          before: LocatedPage[]
          meanwhile: LocatedPage[]
          isChapterLayoutCurrentAsLocatedMeanwhile?: boolean
        } = { before: [], meanwhile: [] }
        const record =
          (pages: LocatedPage[]) =>
          ({
            meta: { itemIndex, itemPageIndex },
          }: {
            meta: { itemIndex?: number; itemPageIndex?: number }
          }) => {
            if (itemIndex === undefined) {
              throw new Error("A located cfi has no spine item")
            }

            pages.push({
              itemPageIndex,
              isChapterLayoutCurrent:
                reader.book.spine.isLayoutCurrentFor(itemIndex),
            })
          }

        reader
          .locateResource({ cfi: cfiLocatedBefore }, { mode: "shallow" })
          .subscribe(record(located.before))

        // Located as the pass of the next layout starts.
        reader.book.spine.itemsLayoutStart$.subscribe(() => {
          if (located.isChapterLayoutCurrentAsLocatedMeanwhile !== undefined)
            return

          const chapterLocatedMeanwhile = reader.book.spineItemsManager.get(
            reader.book.cfi.parseCfi(cfiLocatedMeanwhile)?.itemIndex,
          )

          if (!chapterLocatedMeanwhile) {
            throw new Error("The cfi located meanwhile has no spine item")
          }

          located.isChapterLayoutCurrentAsLocatedMeanwhile =
            reader.book.spine.isLayoutCurrentFor(chapterLocatedMeanwhile)

          reader
            .locateResource({ cfi: cfiLocatedMeanwhile }, { mode: "shallow" })
            .subscribe(record(located.meanwhile))
        })

        return located
      },
      { cfiLocatedBefore, cfiLocatedMeanwhile },
    )
    const readLastLocatedPage = (which: "before" | "meanwhile") =>
      locatedPages.evaluate(
        (located, which) =>
          located[which][located[which].length - 1]?.itemPageIndex,
        which,
      )

    await expect
      .poll(() => readLastLocatedPage("before"))
      .toBe(shownBefore.beginPageIndex)

    await layOutAndSettle(page, { settings: { fontScale: 1.5 } })
    await reader.evaluate(
      (reader, cfi) => reader.navigation.goToCfi(cfi),
      cfiLocatedBefore,
    )

    const shownAfter = await readSettledPagination(page)

    await expect
      .poll(() => readLastLocatedPage("before"))
      .toBe(shownAfter.beginPageIndex)

    await reader.evaluate(
      (reader, cfi) => reader.navigation.goToCfi(cfi),
      cfiLocatedMeanwhile,
    )

    const shownForCfiLocatedMeanwhile = await readSettledPagination(page)

    await expect
      .poll(() => readLastLocatedPage("meanwhile"))
      .toBe(shownForCfiLocatedMeanwhile.beginPageIndex)

    const located = await locatedPages.jsonValue()

    /**
     * A page given while the published pages do not describe the chapter's
     * latest layout is one kept from a reading made while they did.
     */
    const getPagesNotKeptFromACurrentReading = (
      pages: { itemPageIndex?: number; isChapterLayoutCurrent: boolean }[],
    ) =>
      pages.filter(
        ({ itemPageIndex, isChapterLayoutCurrent }, index) =>
          itemPageIndex !== undefined &&
          !isChapterLayoutCurrent &&
          !pages
            .slice(0, index)
            .some(
              (earlier) =>
                earlier.isChapterLayoutCurrent &&
                earlier.itemPageIndex === itemPageIndex,
            ),
      )

    expect({
      spineItemIndex: shownAfter.spineItemIndex,
      isRootCfi: await reader.evaluate(
        (reader, cfis) =>
          cfis.some((cfi) => reader.book.cfi.parseCfi(cfi)?.isRootCfi),
        [cfiLocatedBefore, cfiLocatedMeanwhile],
      ),
      hasPageOfCfiMoved:
        shownAfter.beginPageIndex !== shownBefore.beginPageIndex,
      isChapterLayoutCurrentAsLocatedMeanwhile:
        located.isChapterLayoutCurrentAsLocatedMeanwhile,
    }).toEqual({
      spineItemIndex: chapterIndex,
      isRootCfi: false,
      hasPageOfCfiMoved: true,
      isChapterLayoutCurrentAsLocatedMeanwhile: false,
    })
    expect(
      {
        locatedBefore: getPagesNotKeptFromACurrentReading(located.before),
        locatedMeanwhile: getPagesNotKeptFromACurrentReading(located.meanwhile),
      },
      "the pages given while the published pages did not describe the chapter's latest layout, and not kept from a reading made while they did",
    ).toEqual({ locatedBefore: [], locatedMeanwhile: [] })
  })
})
