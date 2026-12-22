import { expect, type Page } from "@playwright/test"
import {
  goToNextSpineItem,
  locateSpineItemFrame,
  waitForSpineItemReady,
} from "../../utils"
import { readSettledPagination, waitForSettled } from "../../utils/pagination"
import { test } from "../../utils/test"
import { SINGLE_PAGE_WINDOW } from "../../utils/windows"

const url = "http://localhost:3333/tests/highlights/react-reader/index.html"
const { size: windowSize } = SINGLE_PAGE_WINDOW

/** Selects the title on the first page with the mouse, as a user does. */
const selectTitle = async (page: Page) => {
  const title = (await locateSpineItemFrame(page, 0))
    .contentFrame()
    .locator("text")
  const box = await title.boundingBox()

  if (!box) throw new Error("the first page shows no title")

  const y = box.y + box.height / 2

  await page.mouse.move(box.x + 1, y)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width - 1, y, { steps: 5 })
  await page.mouse.up()
}

test.describe("Given a pre-paginated book, one page at a time", () => {
  test("the selection and its menu go once it is highlighted, and a tap on the next page opens the quick menu", async ({
    page,
  }) => {
    await page.setViewportSize(windowSize)
    await page.goto(url)
    await waitForSettled(page)
    await waitForSpineItemReady(page, [0])

    const annotateButton = page.getByRole("button", { name: "Annotate" })

    await selectTitle(page)
    await annotateButton.click()
    await page.getByRole("button", { name: "Highlight" }).click()

    // The drawer covers the page until it is gone.
    await expect(page.getByRole("dialog")).toBeHidden()
    await expect(annotateButton).toBeHidden()

    await goToNextSpineItem({ page })

    expect(await readSettledPagination(page)).toMatchObject({
      spineItemIndex: 1,
    })

    // The first page stays loaded, so a selection left in it would remain.
    await waitForSpineItemReady(page, [0, 1])
    await page.mouse.click(windowSize.width / 2, windowSize.height / 2)

    await expect(
      page.getByRole("button", { name: "Next chapter" }),
    ).toBeVisible()
  })
})
