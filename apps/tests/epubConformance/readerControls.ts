import type { Page } from "@playwright/test"

export const getButton = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true })

/** Opens the bars of react-reader, the way a tap on the page does. */
export const openQuickMenu = async (page: Page) => {
  const windowSize = page.viewportSize()

  if (!windowSize) throw new Error("the page has no window size")

  await page.mouse.click(windowSize.width / 2, windowSize.height / 2)
  await getButton(page, "Back").waitFor()
}
