import type { Page } from "@playwright/test"
import { openW3cBook } from "../openedBook"
import {
  getDocumentOfSpineItem,
  getSpineItemIndexes,
  isImageOnScreen,
  isTextOnScreen,
  turnAllPages,
} from "../screen"
import type { Checks } from "./check"
import { isFontOfBookUsed } from "./content"

const isPhotographOnScreen = (page: Page) =>
  isImageOnScreen(getDocumentOfSpineItem(page).locator("img"))

/**
 * Whether the url that the book resolves is that of the photograph: the root of
 * the container, then the path of the photograph.
 */
const isUrlInsideContainer = async (page: Page, idOfUrl: string) => {
  const chapter = getDocumentOfSpineItem(page)
  const containerRootUrl = await chapter
    .locator("#container_root_url")
    .innerText()

  return (
    (await chapter.locator(`#${idOfUrl}`).innerText()) ===
    `${containerRootUrl}media/imgs/monastery.jpg`
  )
}

/** The origin that a book of the origin tests shows. */
export const readOriginShown = (page: Page) =>
  getDocumentOfSpineItem(page).locator("#origin").innerText()

export const containerChecks: Checks = {
  "ocf-font_obfuscation": ({ page }) =>
    isFontOfBookUsed(page, "This should be an unusual TrueType font."),
  "ocf-font_obfuscation_bis": async ({ page }) =>
    !(await isFontOfBookUsed(page, "This should be an unusual TrueType font.")),
  "ocf-metainf-inc": ({ page }) =>
    isTextOnScreen(page, "Test passes if this page of the book can be"),
  "ocf-metainf-manifest": async ({ page }) =>
    (await isTextOnScreen(page, "Test passes if only this page")) &&
    getSpineItemIndexes(await turnAllPages(page)).join() === "0",
  "ocf-package_arbitrary": ({ page }) =>
    isTextOnScreen(page, "Test passes if you see this."),
  "ocf-package_multiple": ({ page }) =>
    isTextOnScreen(page, "Test passes if you see this."),
  "ocf-url_link-leaking-relative": ({ page }) => isPhotographOnScreen(page),
  "ocf-url_link-path-absolute": ({ page }) => isPhotographOnScreen(page),
  "ocf-url_link-relative": ({ page }) => isPhotographOnScreen(page),
  "ocf-url_manifest": ({ page }) =>
    isTextOnScreen(page, "Test passes if this page opens."),
  "ocf-url_origin": async ({ page }) => {
    const contextOfOtherUser = await page.context().browser()?.newContext()

    if (!contextOfOtherUser) throw new Error("the page is in no browser")

    const { book: bookOfOtherUser } = await openW3cBook(
      await contextOfOtherUser.newPage(),
      "ocf-url_origin",
    )
    const originOfOtherUser = await readOriginShown(bookOfOtherUser.page)

    await contextOfOtherUser.close()

    return (await readOriginShown(page)) !== originOfOtherUser
  },
  "ocf-url_parse-leaking-relative": ({ page }) =>
    isUrlInsideContainer(page, "image_url_parent_paths"),
  "ocf-url_parse-path-absolute": ({ page }) =>
    isUrlInsideContainer(page, "image_url_path_absolute"),
  "ocf-url_relative": ({ page }) =>
    isTextOnScreen(page, "Test passes if this page opens."),
  // A book that opens did not raise the error that these ask for.
  "ocf-zip-comp": async () => false,
  "ocf-zip-mult": async () => false,
}
