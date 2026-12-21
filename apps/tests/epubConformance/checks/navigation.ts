import type { Page } from "@playwright/test"
import { waitForSettled } from "../../tests/utils/pagination"
import { getButton, openQuickMenu } from "../readerControls"
import { getDocumentOfSpineItem, isTextOnScreen } from "../screen"
import type { Checks } from "./check"

const openTableOfContents = async (page: Page) => {
  await openQuickMenu(page)
  await getButton(page, "Table of contents").click()

  const links = page.getByRole("dialog").getByRole("listitem")

  await page.getByRole("dialog").waitFor()

  return links
}

const readTableOfContents = async (page: Page) =>
  (await (await openTableOfContents(page)).allInnerTexts()).map((text) =>
    // react-reader adds the page the reader is on to the link of its chapter.
    text.replace(/\s*Currently on page \d+/, "").trim(),
  )

const isTableOfContents = async (page: Page, expectedLinks: string[]) =>
  JSON.stringify(await readTableOfContents(page)) ===
  JSON.stringify(expectedLinks)

const isImageNamedByItsAlternativeText = (page: Page) =>
  isTableOfContents(page, [
    "Start page",
    "Description of the Abbey of Sénanque",
  ])

/**
 * The table of contents lists the two links, and the navigation document in
 * the book hides the second one.
 */
const isSecondLinkHiddenInBookOnly = async (page: Page) => {
  const linksInBook = getDocumentOfSpineItem(page).getByRole("link")
  const isHiddenInBook =
    (await linksInBook.count()) === 1 &&
    (await linksInBook.innerText()) === "The first link"

  return (
    isHiddenInBook &&
    (await isTableOfContents(page, ["The first link", "The second link"]))
  )
}

export const navigationChecks: Checks = {
  "nav-access": ({ page }) =>
    isTableOfContents(page, ["Test passes if you can see this link"]),
  "nav-activation": async ({ page }) => {
    const links = await openTableOfContents(page)

    await links.getByText("Click to access 2nd content document").click()
    await waitForSettled(page)

    return isTextOnScreen(
      page,
      "Test passes if the navigation link leads here.",
    )
  },
  "nav-non-text_img": ({ page }) => isImageNamedByItsAlternativeText(page),
  "nav-non-text_img_title": ({ page }) =>
    isImageNamedByItsAlternativeText(page),
  "nav-spine_in-spine": ({ page }) =>
    isTableOfContents(page, [
      "Test passes if you can see two links (first link)",
      "Test passes if you can see two links (second link)",
    ]),
  "nav-spine_in-spine-hidden-toc-css": ({ page }) =>
    isSecondLinkHiddenInBookOnly(page),
  "nav-spine_in-spine-hidden-toc-html": ({ page }) =>
    isSecondLinkHiddenInBookOnly(page),
  "nav-spine_in-spine-no-list-style": async ({ page }) => {
    const links = await openTableOfContents(page)
    const markers = await links.evaluateAll((links) =>
      links.map((link) => {
        const { display, listStyleType } = getComputedStyle(link)

        return display === "list-item" ? listStyleType : "none"
      }),
    )

    return markers.length === 2 && markers.every((marker) => marker === "none")
  },
  "nav-spine_not-in-spine": ({ page }) =>
    isTableOfContents(page, [
      "Test passes if you can see two links (first link)",
      "Test passes if you can see two links (second link)",
    ]),
}
