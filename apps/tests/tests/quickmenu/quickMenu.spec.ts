import { expect, type Page } from "@playwright/test"
import { waitForSettled } from "../utils/pagination"
import { test } from "../utils/test"

const url = "http://localhost:3333/tests/quickmenu/index.html"

/**
 * The height of the book left visible between the quick menu's top and bottom
 * bars, once both are open and done sliding in.
 */
const readBookHeightBetweenQuickMenuBars = (page: Page) =>
  page.evaluate(async () => {
    const quickMenuBars = [
      ...document.querySelectorAll('button[aria-label="left"]'),
    ].map((backOrPreviousButton) =>
      backOrPreviousButton.closest('[data-state="open"]'),
    )

    if (quickMenuBars.length !== 2 || quickMenuBars.includes(null)) {
      throw new Error("Expected the quick menu's two bars to be open")
    }

    await Promise.all(
      document.getAnimations().map((animation) => animation.finished),
    )

    const [topBar, bottomBar] = quickMenuBars.map((bar) =>
      // biome-ignore lint/style/noNonNullAssertion: checked above
      bar!.getBoundingClientRect(),
    )

    // biome-ignore lint/style/noNonNullAssertion: checked above
    return bottomBar!.top - topBar!.bottom
  })

test.describe("Given a tablet held in landscape", () => {
  test("the open quick menu leaves at least two thirds of the screen to the book", async ({
    page,
  }) => {
    const windowSize = { width: 1180, height: 820 }

    await page.setViewportSize(windowSize)
    await page.goto(url)
    await waitForSettled(page)

    await page.mouse.click(windowSize.width / 2, windowSize.height / 2)
    await expect(
      page.getByRole("button", { name: "Table of contents" }),
    ).toBeVisible()

    expect(
      await readBookHeightBetweenQuickMenuBars(page),
    ).toBeGreaterThanOrEqual((windowSize.height * 2) / 3)
  })
})
