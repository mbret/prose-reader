import { expect, type JSHandle, type Page } from "@playwright/test"
import type { Reader } from "@prose-reader/core"

/** Where the capture serves the demo's production build. */
export const DEMO_ORIGIN = "http://localhost:9100"

/**
 * The reader the demo exposes as `window.reader` once a book is open, as a
 * handle to evaluate against. The handle lives as long as the page's document.
 */
export const getDemoReader = (page: Page): Promise<JSHandle<Reader>> =>
  page.waitForFunction(
    // The page's window is untyped here: the demo declares `reader` on it.
    () => (window as unknown as { reader: Reader }).reader,
  )

/**
 * Waits until the reader shows its pages as they stay: the pagination has
 * settled, and each spine item it shows has faded its document in over its
 * placeholder, with the document's fonts and images loaded.
 */
export async function waitForReaderToSettle(page: Page) {
  const reader = await getDemoReader(page)

  await page.waitForFunction((reader) => {
    const { isSettled, begin, end } = reader.pagination.state

    if (
      !isSettled ||
      !reader.book ||
      begin.spineItemIndex === undefined ||
      end.spineItemIndex === undefined
    ) {
      return false
    }

    const shownSpineItems = reader.book.spineItemsManager.items.slice(
      begin.spineItemIndex,
      end.spineItemIndex + 1,
    )

    return shownSpineItems.every((spineItem) => {
      const { documentContainer } = spineItem.renderer
      const shownDocument = spineItem.loadedDocument

      return (
        spineItem.value.isReady &&
        documentContainer !== undefined &&
        getComputedStyle(documentContainer).opacity === "1" &&
        shownDocument !== undefined &&
        shownDocument.fonts.status === "loaded" &&
        Array.from(shownDocument.images).every((image) => image.complete)
      )
    })
  }, reader)
}

/** Opens a book from the demo's page, by the title its shelf gives it. */
export async function openDemoBook(page: Page, name: string) {
  await page.goto("/demo")
  await page.getByRole("link", { name, exact: true }).click()
  await waitForReaderToSettle(page)
}

/**
 * Turns to a spine item, without the page turn animation, and waits for it.
 */
export async function goToSpineItem(page: Page, spineItemIndex: number) {
  const reader = await getDemoReader(page)

  await reader.evaluate((reader, indexOrId) => {
    reader.navigation.goToSpineItem({ indexOrId, animation: false })
  }, spineItemIndex)
  await waitForReaderToSettle(page)
}

/**
 * Taps the middle of the page to show the reader's menu, and waits for its
 * bottom bar.
 */
export async function showReaderMenu(page: Page) {
  const viewport = page.viewportSize()

  if (!viewport) throw new Error("the page has no viewport")

  await page.mouse.click(viewport.width / 2, viewport.height / 2)
  await expect(
    page.getByRole("button", { name: "Table of contents" }),
  ).toBeVisible()
}

/** The frame of a book document, by its path in the book. */
export const documentFrame = (page: Page, pathInBook: string) =>
  page.locator(`iframe[src$="/${pathInBook}"]`).contentFrame()
