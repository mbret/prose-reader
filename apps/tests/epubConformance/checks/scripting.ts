import type { Page } from "@playwright/test"
import { openW3cBook } from "../openedBook"
import {
  getDocumentOfSpineItem,
  isOnScreen,
  isTextOnScreen,
  turnAllPages,
} from "../screen"
import type { Checks } from "./check"
import { readOriginShown } from "./container"

const NAMES_OF_FEATURES = [
  "dom-manipulation",
  "layout-changes",
  "touch-events",
  "mouse-events",
  "keyboard-events",
  "spine-scripting",
]

/**
 * A script of the book ran, and showed that the test passes. The patterns tell
 * its sentence, with a capital, from one that explains when the test fails.
 */
const isPassOnScreen = async (page: Page) =>
  (await isTextOnScreen(page, /Test passes\./)) &&
  !(await isTextOnScreen(page, /Test fails\./))

export const scriptingChecks: Checks = {
  "scr-not-support_ccscript-modify-host": async ({ page }) =>
    (await isTextOnScreen(page, "If indeed this text is visible")) &&
    isOnScreen(getDocumentOfSpineItem(page).locator("iframe")),
  "scr-not-support_ccscript-modify-size": async ({ page }) => {
    const box = await getDocumentOfSpineItem(page)
      .locator("#the_frame")
      .boundingBox()

    return box !== null && box.width > box.height * 2
  },
  "scr-readingsystem-features": async ({ page }) => {
    const chapter = getDocumentOfSpineItem(page)

    if (!(await isOnScreen(chapter.locator("#pass")))) return false

    const supports = await Promise.all(
      NAMES_OF_FEATURES.map((name) =>
        chapter.locator(`[id="${name}"]`).innerText(),
      ),
    )

    return supports.every((support) => ["true", "false"].includes(support))
  },
  "scr-readingsystem-support": ({ page }) => isPassOnScreen(page),
  "scr-readingsystem-support_iframe": ({ page }) => isPassOnScreen(page),
  "scr-readingsystem-support_iframe_svg": ({ page }) => isPassOnScreen(page),
  "scr-readingsystem-support_svg": ({ page }) => isPassOnScreen(page),
  "scr-storage-delete": async ({ page }) => {
    await openW3cBook(page, "scr-storage-delete")

    return !(await isTextOnScreen(page, "Persistent data is supported."))
  },
  "scr-support": ({ page }) => isPassOnScreen(page),
  "scr-support_iframe": ({ page }) => isPassOnScreen(page),
  "scr-support_origin": async ({ page }) => {
    const origin = await readOriginShown(page)

    await turnAllPages(page)

    return (
      origin !== "" &&
      (await getDocumentOfSpineItem(page, 1).locator("#origin").innerText()) ===
        origin
    )
  },
  "scr-support_origin_unique": async ({ page }) => {
    const { book: otherBook } = await openW3cBook(
      await page.context().newPage(),
      "scr-support_origin",
    )

    return (
      (await readOriginShown(page)) !== (await readOriginShown(otherBook.page))
    )
  },
  "scr-support_svg": ({ page }) => isPassOnScreen(page),
  "sec-untrusted-consent_network": async ({ externalRequests }) =>
    externalRequests.length === 0,
  "sec-untrusted-consent_scripting": async ({ page }) => {
    const frameOfChapter = page
      .frames()
      .find((frame) => frame.url().endsWith("/iframe_content.xhtml"))

    if (!frameOfChapter) throw new Error("the document shows no frame")

    const reports = await Promise.all(
      [getDocumentOfSpineItem(page), frameOfChapter].map((document) =>
        document.locator("#scripting_support").innerText(),
      ),
    )

    return reports.every((report) => report === "No script has been executed.")
  },
}
