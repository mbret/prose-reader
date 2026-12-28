import { expect } from "@playwright/test"
import { navigateToSpineItem, waitForSpineItemReady } from "../utils"
import { getReader } from "../utils/reader"
import { test } from "../utils/test"
import { expectLoadedSpineItemsToBeTheOnesOnScreen } from "../utils/visibility"

test.describe("Given no page preloaded, in a container whose width is not a whole number of pixels", () => {
  test("it loads the page on screen, and only that one", async ({ page }) => {
    await page.setViewportSize({ width: 300, height: 400 })
    await page.goto(
      "http://localhost:3333/tests/prepaginated/index.html?preload=0",
    )
    await waitForSpineItemReady(page, [0])
    await page.addStyleTag({
      content: "#app { width: calc(100% - 0.3px); }",
    })

    const { renderedWidth, laidOutWidth } = await (
      await getReader(page)
    ).evaluate(({ viewport }) => ({
      renderedWidth: viewport.value.element.getBoundingClientRect().width,
      laidOutWidth: viewport.value.width,
    }))

    expect(laidOutWidth, "the pages are as wide as the window").toBe(300)
    expect(
      renderedWidth,
      "the viewport is rendered narrower than its pages",
    ).toBeLessThan(laidOutWidth)

    await navigateToSpineItem({ page, index: 3 })
    await waitForSpineItemReady(page, [3])
    await expectLoadedSpineItemsToBeTheOnesOnScreen(page)
  })
})
