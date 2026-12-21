import { expect, type Page } from "@playwright/test"
import {
  getChapterIndex,
  getNumberOfPagesOfSpineItem,
  navigateToPageOfSpineItem,
} from "../utils"
import { readSettledPagination } from "../utils/pagination"
import { getReader } from "../utils/reader"
import { test } from "../utils/test"
import { openScenarioInWindow, SINGLE_PAGE_WINDOW } from "../utils/windows"

/** Where Tab moved the focus, inside the reader. */
type TabStop = {
  /** The link's `href`, or which spine item's frame it is. */
  description: string
  isLink: boolean
  /** Whether some area of its box is inside the window. */
  isOnScreen: boolean
}

/**
 * More presses of Tab than the focus needs to go once through the reader,
 * even through every link of the table of contents and its neighbours.
 */
const MAX_TAB_PRESSES = 100

/**
 * Resolves once the page's intersection observers have reported what it
 * renders now. A browser reports to every observer of a document in one task,
 * in the order they were created, so the reader's observers have had their
 * report once an observer created now has its first one.
 */
const waitForIntersectionObserversToReport = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const observer = new IntersectionObserver(() => {
          observer.disconnect()
          resolve()
        })

        observer.observe(document.body)
      }),
  )

/**
 * The element the focus is on inside the reader, a frame of a spine item or an
 * element of its document, as a tab stop. `undefined` when the focus is
 * outside the reader. With it, the focused element, to tell two stops apart.
 */
const readTabStop = async (page: Page) => {
  const focusedElement = await page.evaluateHandle(() => {
    const focusedInPage = document.activeElement

    if (!(focusedInPage instanceof HTMLIFrameElement)) return focusedInPage

    const focusedInFrame = focusedInPage.contentDocument?.activeElement
    const isFrameFocused =
      !focusedInFrame ||
      focusedInFrame === focusedInFrame.ownerDocument.body ||
      focusedInFrame === focusedInFrame.ownerDocument.documentElement

    return isFrameFocused ? focusedInPage : focusedInFrame
  })
  const tabStop = await (await getReader(page)).evaluate(
    (reader, focusedElement): TabStop | undefined => {
      const focusedSpineItem = reader.book.spineItemsManager.items.find(
        (spineItem) => {
          const frame = spineItem.renderer.getDocumentFrame()

          return (
            frame !== undefined &&
            (frame === focusedElement ||
              frame.contentDocument === focusedElement?.ownerDocument)
          )
        },
      )
      const frame = focusedSpineItem?.renderer.getDocumentFrame()

      if (!focusedSpineItem || !frame || !focusedElement) return undefined

      const isFrameFocused = focusedElement === frame
      const frameBox = frame.getBoundingClientRect()
      const elementBox = focusedElement.getBoundingClientRect()
      const box = isFrameFocused
        ? frameBox
        : {
            top: frameBox.top + elementBox.top,
            right: frameBox.left + elementBox.right,
            bottom: frameBox.top + elementBox.bottom,
            left: frameBox.left + elementBox.left,
          }

      return {
        description: isFrameFocused
          ? `the frame of spine item ${focusedSpineItem.index}`
          : `${focusedElement.tagName} ${focusedElement.getAttribute("href")} of spine item ${focusedSpineItem.index}`,
        isLink: !isFrameFocused && focusedElement.hasAttribute("href"),
        isOnScreen:
          box.bottom > 0 &&
          box.top < window.innerHeight &&
          box.right > 0 &&
          box.left < window.innerWidth,
      }
    },
    focusedElement,
  )

  return { tabStop, focusedElement }
}

/**
 * Presses Tab from outside the reader until the focus has gone through the
 * reader once, and gives where it stopped inside, in order. The focus has gone
 * through once it leaves the reader, or, where a browser keeps it in the page,
 * once it comes back to an element it already stopped on.
 */
const tabThroughReader = async (page: Page) => {
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur()
    }
  })

  const tabStops: TabStop[] = []
  const focusedElements = await page.evaluateHandle(() => new Set<Element>())

  for (let presses = 0; presses < MAX_TAB_PRESSES; presses++) {
    await page.keyboard.press("Tab")

    const { tabStop, focusedElement } = await readTabStop(page)

    if (!tabStop) {
      if (tabStops.length > 0) return tabStops

      continue
    }

    const hasStoppedThereBefore = await focusedElements.evaluate(
      (focusedElements, focusedElement) => {
        if (!focusedElement) return false
        if (focusedElements.has(focusedElement)) return true

        focusedElements.add(focusedElement)

        return false
      },
      focusedElement,
    )

    if (hasStoppedThereBefore) return tabStops

    tabStops.push(tabStop)
  }

  throw new Error(
    `the focus did not go through the reader in ${MAX_TAB_PRESSES} presses of Tab: ${JSON.stringify(tabStops)}`,
  )
}

/**
 * Shows a page of a spine item, and waits for the reader's observers to have
 * reported it, so that the tab order is the one of that page.
 */
const showPage = async (
  page: Page,
  { spineItemIndex, pageIndex }: { spineItemIndex: number; pageIndex: number },
) => {
  await navigateToPageOfSpineItem({ page, spineItemIndex, pageIndex })

  const pagination = await readSettledPagination(page)

  expect(
    pagination,
    `the page ${pageIndex} of the spine item ${spineItemIndex} is shown`,
  ).toMatchObject({ spineItemIndex, beginPageIndex: pageIndex })

  await waitForIntersectionObserversToReport(page)

  return pagination
}

/**
 * Tabs through the reader, expects each stop to be on screen, and gives the
 * links Tab reached.
 */
const tabThroughReaderOnScreen = async (page: Page, shownPage: string) => {
  const tabStops = await tabThroughReader(page)

  expect(
    tabStops.filter(({ isOnScreen }) => !isOnScreen),
    `the stops of Tab off screen, with ${shownPage} shown`,
  ).toEqual([])

  return tabStops
    .filter(({ isLink }) => isLink)
    .map(({ description }) => description)
}

test.describe("tab order", () => {
  test("Tab stops only on what is on screen, whichever page is shown", async ({
    page,
  }) => {
    await openScenarioInWindow(
      page,
      "http://localhost:3333/tests/tab-order/index.html",
      SINGLE_PAGE_WINDOW,
    )

    const tableOfContentsIndex = await getChapterIndex(page, "bk01-toc.xhtml")
    const spineItemBeforeIndex = tableOfContentsIndex - 1
    const { numberOfPages } = await showPage(page, {
      spineItemIndex: tableOfContentsIndex,
      pageIndex: 0,
    })

    expect(
      numberOfPages,
      "the links of the table of contents go on after its first page",
    ).toBeGreaterThan(1)

    await expect
      .poll(
        async () =>
          (await getReader(page)).evaluate(
            (reader, index) =>
              reader.book.spineItemsManager.get(index)?.value.loadStatus,
            spineItemBeforeIndex,
          ),
        {
          message:
            "the spine item before the table of contents is loaded, off screen",
        },
      )
      .toBe("loaded")
    await waitForIntersectionObserversToReport(page)

    const linksOfFirstPage = await tabThroughReaderOnScreen(
      page,
      "the first page of the table of contents",
    )

    expect(
      linksOfFirstPage.length,
      "Tab reaches links of the first page",
    ).toBeGreaterThan(0)

    await showPage(page, {
      spineItemIndex: tableOfContentsIndex,
      pageIndex: 1,
    })

    const linksOfSecondPage = await tabThroughReaderOnScreen(
      page,
      "the second page of the table of contents",
    )

    expect(
      linksOfSecondPage.filter((link) => !linksOfFirstPage.includes(link))
        .length,
      "Tab reaches links that were off screen on the first page",
    ).toBeGreaterThan(0)

    const numberOfPagesOfSpineItemBefore = await getNumberOfPagesOfSpineItem(
      page,
      spineItemBeforeIndex,
    )

    if (numberOfPagesOfSpineItemBefore === undefined) {
      throw new Error(
        "the spine item before the table of contents has no pages",
      )
    }

    await showPage(page, {
      spineItemIndex: spineItemBeforeIndex,
      pageIndex: numberOfPagesOfSpineItemBefore - 1,
    })

    expect(
      await (await getReader(page)).evaluate(
        (reader, index) =>
          reader.book.spineItemsManager
            .get(index)
            ?.renderer.getDocumentFrame()
            ?.getBoundingClientRect().left,
        tableOfContentsIndex,
      ),
      "the frame of the table of contents starts where the screen ends, touching it",
    ).toBeCloseTo(SINGLE_PAGE_WINDOW.size.width)

    await tabThroughReaderOnScreen(
      page,
      "the last page of the spine item before the table of contents",
    )
  })
})
