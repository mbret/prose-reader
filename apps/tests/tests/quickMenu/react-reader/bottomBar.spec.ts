import { expect } from "@playwright/test"
import { waitForSettled } from "../../utils/pagination"
import { test } from "../../utils/test"

const url = "http://localhost:3333/tests/quickMenu/react-reader/index.html"

/** The narrowest phone in use, an iPhone SE of the first generation. */
const narrowestPhone = { width: 320, height: 568 }

test.describe("Given react-reader with every control of its quick menu, on the narrowest phone", () => {
  test("the bottom bar shows each of its controls whole, without scrolling, and leaves most of the page in view", async ({
    page,
  }) => {
    await page.setViewportSize(narrowestPhone)
    await page.goto(url)
    await waitForSettled(page)

    // The controls of the narration take a row of their own: the bar is at
    // its tallest with them.
    await page.getByRole("button", { name: "Read aloud" }).click()
    await expect(
      page.getByRole("button", { name: "Start reading aloud" }),
    ).toBeVisible()

    const nextChapterButton = page.getByRole("button", { name: "Next chapter" })

    await expect(nextChapterButton).toBeVisible()

    const bottomBar = await nextChapterButton.evaluate((button) => {
      // The bar is the nearest ancestor that react-reader places over the
      // reader, at the bottom of it.
      let bar = button.parentElement

      while (bar && getComputedStyle(bar).position !== "absolute") {
        bar = bar.parentElement
      }

      if (!bar) throw new Error("the button is in no bar")

      // The bar lays its content out in a box of its own, which scrolls
      // what does not fit.
      const scrollingBoxes = [bar, ...bar.querySelectorAll("*")].filter(
        (box) => {
          const { overflowX, overflowY } = getComputedStyle(box)

          return [overflowX, overflowY].some((overflow) =>
            ["auto", "scroll"].includes(overflow),
          )
        },
      )

      return {
        height: bar.getBoundingClientRect().height,
        scrollsHorizontally: scrollingBoxes.some(
          (box) => box.scrollWidth > box.clientWidth,
        ),
        scrollsVertically: scrollingBoxes.some(
          (box) => box.scrollHeight > box.clientHeight,
        ),
        controls: [...bar.querySelectorAll(`button, [role="slider"]`)].map(
          (control) => {
            const { left, right, top, bottom } = control.getBoundingClientRect()

            return {
              name: control.getAttribute("aria-label") ?? control.textContent,
              left,
              right,
              top,
              bottom,
            }
          },
        ),
      }
    })

    expect({
      controlsNotWhollyInWindow: bottomBar.controls
        .filter(
          ({ left, right, top, bottom }) =>
            left < 0 ||
            top < 0 ||
            right > narrowestPhone.width ||
            bottom > narrowestPhone.height,
        )
        .map(({ name }) => name),
      scrollsHorizontally: bottomBar.scrollsHorizontally,
      scrollsVertically: bottomBar.scrollsVertically,
      coversHalfOfTheWindowOrMore:
        bottomBar.height >= narrowestPhone.height / 2,
    }).toEqual({
      controlsNotWhollyInWindow: [],
      scrollsHorizontally: false,
      scrollsVertically: false,
      coversHalfOfTheWindowOrMore: false,
    })
  })
})
