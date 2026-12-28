import { expect } from "@playwright/test"
import { waitForSpineItemReady } from "../../utils"
import { test } from "../../utils/test"
import { getSpineItemIndexesOnScreen } from "../../utils/visibility"

/**
 * react-reader asks before it opens a link to a website. The first chapter of
 * the fixture links to the third one, with a relative href.
 */

const url = "http://localhost:3333/tests/navigation/links/index.html"

test("react-reader follows a link to another chapter without asking", async ({
  page,
}) => {
  const messagesOfDialogs: string[] = []

  page.on("dialog", async (dialog) => {
    messagesOfDialogs.push(dialog.message())
    await dialog.dismiss()
  })

  await page.setViewportSize({ width: 400, height: 600 })
  await page.goto(url)
  await waitForSpineItemReady(page, [0])

  await page
    .frameLocator("iframe")
    .first()
    .locator(`a[href="chapter-3.xhtml"]`)
    .click()

  await expect.poll(() => getSpineItemIndexesOnScreen(page)).toEqual([2])
  expect(messagesOfDialogs).toEqual([])
})
