import { expect, type Page } from "@playwright/test"
import { waitForSettled } from "../utils/pagination"
import { test } from "../utils/test"

const url = "http://localhost:3333/tests/quickmenu/index.html"

const findIconButtonsOverlappingTheTime = (page: Page) =>
  page.evaluate(async () => {
    await Promise.all(
      document.getAnimations().map((animation) => animation.finished),
    )

    const isTime = (element: Element) =>
      /^\d{1,2}:\d{2}/.test(element.textContent?.trim() ?? "") &&
      element.checkVisibility()
    const timeElements = [...document.querySelectorAll("p")].filter(isTime)

    if (timeElements.length !== 1) {
      throw new Error(`Expected one visible time, found ${timeElements.length}`)
    }

    // biome-ignore lint/style/noNonNullAssertion: checked above
    const time = timeElements[0]!.getBoundingClientRect()
    const overlapsTheTime = (button: Element) => {
      const { left, right, top, bottom } = button.getBoundingClientRect()

      return (
        left < time.right &&
        right > time.left &&
        top < time.bottom &&
        bottom > time.top
      )
    }

    return [...document.querySelectorAll("button[aria-label]")]
      .filter(overlapsTheTime)
      .map((button) => button.getAttribute("aria-label"))
  })

for (const windowSize of [
  { width: 390, height: 844 },
  { width: 1180, height: 820 },
]) {
  test.describe(`Given a ${windowSize.width}x${windowSize.height} screen`, () => {
    test("the open quick menu shows the time clear of its icon buttons", async ({
      page,
    }) => {
      await page.setViewportSize(windowSize)
      await page.goto(url)
      await waitForSettled(page)

      await page.mouse.click(windowSize.width / 2, windowSize.height / 2)
      await expect(
        page.getByRole("button", { name: "Table of contents" }),
      ).toBeVisible()

      expect(await findIconButtonsOverlappingTheTime(page)).toEqual([])
    })
  })
}
