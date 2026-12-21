import { expect, type Page } from "@playwright/test"
import { waitForSpineItemReady } from "../../utils"
import { waitForSettledOnCurrentLayout } from "../../utils/pagination"
import { getReader } from "../../utils/reader"
import { test } from "../../utils/test"

/**
 * Scrolls the book down as the user does, by some pixels at each frame,
 * without a pause. It stops once a spine item is ready, or at the end of the
 * book.
 */
const scrollWithoutPauseUntilReady = async (
  page: Page,
  { spineItemIndex }: { spineItemIndex: number },
) =>
  (await getReader(page)).evaluate(
    (reader, spineItemIndex) =>
      new Promise<{
        isSpineItemReady: boolean
        wasScrollOver: boolean
        framesWhereReaderScrolledBook: number
      }>((resolve, reject) => {
        const { element } =
          reader.book.navigator.scrollNavigationController.value
        const spineItem = reader.book.spineItemsManager.get(spineItemIndex)

        if (!element || !spineItem) {
          reject(new Error(`no scroll element or no item ${spineItemIndex}`))

          return
        }

        const distancePerFrame = 20
        const scroll = {
          wasInProgress: false,
          wasOver: false,
          framesWhereReaderScrolledBook: 0,
        }
        // The reader holds the lock from the first move of the user's scroll
        // until it is over.
        const scrollProgress = reader.navigation.isLocked$.subscribe(
          (isLocked) => {
            if (scroll.wasInProgress && !isLocked) scroll.wasOver = true

            scroll.wasInProgress = isLocked
          },
        )

        const scrollAtNextFrame = (topAfterLastMove: number) =>
          requestAnimationFrame(() => {
            const { scrollTop, scrollHeight, clientHeight } = element
            const isAtEndOfBook = scrollTop + clientHeight >= scrollHeight - 1

            if (Math.abs(scrollTop - topAfterLastMove) >= 1)
              scroll.framesWhereReaderScrolledBook += 1

            if (spineItem.value.isReady || isAtEndOfBook) {
              scrollProgress.unsubscribe()
              resolve({
                isSpineItemReady: spineItem.value.isReady,
                wasScrollOver: scroll.wasOver,
                framesWhereReaderScrolledBook:
                  scroll.framesWhereReaderScrolledBook,
              })

              return
            }

            element.scrollTo({ top: scrollTop + distancePerFrame })
            scrollAtNextFrame(element.scrollTop)
          })

        scrollAtNextFrame(element.scrollTop)
      }),
    spineItemIndex,
  )

const readLoadStatus = async (page: Page, spineItemIndex: number) =>
  (await getReader(page)).evaluate(
    (reader, spineItemIndex) =>
      reader.book.spineItemsManager.get(spineItemIndex)?.value.loadStatus,
    spineItemIndex,
  )

test.describe("Given a book that scrolls, with chapters further down that are not loaded", () => {
  for (const { book, url, spineItemIndex } of [
    {
      book: "a webtoon",
      url: "http://localhost:3333/tests/layout/webtoon/index.html",
      spineItemIndex: 6,
    },
    {
      book: "a text book",
      url: "http://localhost:3333/tests/layout/scrolled-text/index.html?pageTurnMode=scrollable",
      spineItemIndex: 2,
    },
  ]) {
    test(`in ${book}, they load while the user scrolls down to them without a pause, and the reader does not scroll the book itself`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 300, height: 400 })
      await page.goto(url)
      await waitForSpineItemReady(page, [0])
      await waitForSettledOnCurrentLayout(page)

      expect(await readLoadStatus(page, spineItemIndex)).toBe("idle")

      expect(
        await scrollWithoutPauseUntilReady(page, { spineItemIndex }),
      ).toEqual({
        isSpineItemReady: true,
        wasScrollOver: false,
        framesWhereReaderScrolledBook: 0,
      })
    })
  }
})
