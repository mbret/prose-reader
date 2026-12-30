import type { Page } from "@playwright/test"
import { waitForSettled } from "../../tests/utils/pagination"
import { openW3cBook } from "../openedBook"
import { openQuickMenu } from "../readerControls"
import {
  getDocumentOfSpineItem,
  getSpineItemIndexes,
  isImageOnScreen,
  isOnScreen,
  isTextOnScreen,
  readScreen,
  turnAllPages,
  turnPage,
} from "../screen"
import type { Checks } from "./check"

const isBookOpen = (page: Page) =>
  isTextOnScreen(page, "Test passes if the EPUB opens.")

/** Whether react-reader shows a title of the book, in the direction given. */
const isTitleShown = async (
  page: Page,
  title: string,
  direction: "ltr" | "rtl" = "ltr",
) => {
  await openQuickMenu(page)

  const titles = page.getByText(title, { exact: true })
  const directions = await titles.evaluateAll((titles) =>
    titles.map((title) => getComputedStyle(title).direction),
  )

  return (
    directions.length > 0 &&
    directions.every((directionOfTitle) => directionOfTitle === direction)
  )
}

const followLink = async (page: Page) => {
  await getDocumentOfSpineItem(page).getByRole("link").click()
  await waitForSettled(page)
}

/**
 * Whether the four documents of the book come in the order of the spine when
 * the pages turn towards `direction`, and turn back the other way.
 */
const isProgression = async (page: Page, direction: "left" | "right") => {
  await turnPage(page, direction === "left" ? "right" : "left")

  const screens = await turnAllPages(page, direction)
  const indexesInOrder = getSpineItemIndexes(screens)
    .flatMap((indexes) => (direction === "left" ? indexes.reverse() : indexes))
    .filter((index, position, indexes) => index !== indexes[position - 1])

  return indexesInOrder.join() === "0,1,2,3"
}

const RIGHT_TO_LEFT_TITLE = "CSS: הרפתקה חדשה!"
const RIGHT_TO_LEFT_ARABIC_TITLE = "CSS: مغامرة جديدة!"

export const packageChecks: Checks = {
  "pkg-collections-unknown": ({ page }) => isBookOpen(page),
  "pkg-dir-auto_root-rtl": ({ page }) =>
    isTitleShown(page, RIGHT_TO_LEFT_ARABIC_TITLE),
  "pkg-dir-auto_root-unset": ({ page }) =>
    isTitleShown(page, RIGHT_TO_LEFT_TITLE),
  "pkg-dir_but_not_content": ({ page }) =>
    getDocumentOfSpineItem(page)
      .getByRole("list")
      .evaluate((list) => getComputedStyle(list).direction === "ltr"),
  "pkg-dir_rtl-root-ltr": ({ page }) =>
    isTitleShown(page, RIGHT_TO_LEFT_TITLE, "rtl"),
  "pkg-dir_rtl-root-unset": ({ page }) =>
    isTitleShown(page, RIGHT_TO_LEFT_TITLE, "rtl"),
  "pkg-dir_unset-root-rtl": ({ page }) =>
    isTitleShown(page, RIGHT_TO_LEFT_ARABIC_TITLE, "rtl"),
  "pkg-dir_unset-root-unset": ({ page }) =>
    isTitleShown(page, RIGHT_TO_LEFT_ARABIC_TITLE),
  // The quotation marks of an element follow the language it inherits.
  "pkg-lang_but_not_content": ({ page }) =>
    getDocumentOfSpineItem(page)
      .locator("q")
      .evaluate((quotation) => !quotation.closest("[lang], [*|lang]")),
  "pkg-manifest-unknown": ({ page }) => isBookOpen(page),
  "pkg-manifest-unlisted-resource": async ({ page }) => {
    const image = getDocumentOfSpineItem(page).locator("img")

    return (await image.count()) === 1 && !(await isImageOnScreen(image))
  },
  "pkg-meta-unknown": ({ page }) => isBookOpen(page),
  "pkg-meta-whitespace": ({ page }) =>
    isTitleShown(page, "pkg-meta-whitespace"),
  "pkg-spine-duplicate-item-hyperlink": async ({ page }) => {
    await followLink(page)

    return getSpineItemIndexes([await readScreen(page)]).join() === "1"
  },
  "pkg-spine-duplicate-item-rendering": async ({ page }) =>
    getSpineItemIndexes(await turnAllPages(page)).join() === "0,1,2,3",
  "pkg-spine-duplicate-item-ui": async ({ page }) => {
    const windowSize = page.viewportSize()
    const bookmark = page.getByRole("img", { name: "Bookmarked page" })

    if (!windowSize) throw new Error("the page has no window size")

    await turnPage(page, "right")
    // The top right corner of the left page of the spread.
    await page.mouse.click(windowSize.width / 2 - 10, 10)
    await bookmark.waitFor()

    const isFirstDuplicateBookmarked = await isOnScreen(bookmark)

    await turnPage(page, "right")

    return isFirstDuplicateBookmarked && !(await isOnScreen(bookmark))
  },
  "pkg-spine-nonlinear-activation": async ({ page }) => {
    await followLink(page)

    return isTextOnScreen(page, "Test passes if following the link opens this")
  },
  "pkg-spine-order": async ({ page }) => {
    const places = ["first", "second", "third", "last"]

    for (const place of places) {
      if (!(await isTextOnScreen(page, `This page must appear ${place}.`))) {
        return false
      }

      await turnPage(page, "right")
    }

    return true
  },
  "pkg-spine-order-svg": async ({ page }) => {
    for (const text of ["Page 1", "Page 2", "Page 3", "Page 4"]) {
      if (!(await isTextOnScreen(page, text))) return false

      await turnPage(page, "right")
    }

    return true
  },
  "pkg-spine-progression-default": ({ page }) => isProgression(page, "left"),
  "pkg-spine-progression-pre-paginated": ({ page }) =>
    isProgression(page, "right"),
  "pkg-spine-progression_ltr": ({ page }) => isProgression(page, "right"),
  "pkg-spine-progression_rtl": ({ page }) => isProgression(page, "left"),
  "pkg-spine-unknown": ({ page }) => isBookOpen(page),
  "pkg-title-order": async ({ page }) =>
    // The page of the book names another first title than its package has.
    (await isTitleShown(page, "pkg-title-order")) &&
    !(await isTextOnScreen(page, /This title|this title/)),
  "pkg-unique-id": async ({ page }) => {
    const { book: otherBook } = await openW3cBook(
      await page.context().newPage(),
      "pkg-unique-id_duplicate",
    )

    return (
      (await isTextOnScreen(page, /This test requires the companion/)) &&
      (await isTextOnScreen(otherBook.page, /This publication is a companion/))
    )
  },
  "pkg-version-backward": ({ page }) => isBookOpen(page),
}
