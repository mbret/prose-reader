import type { Page } from "@playwright/test"
import {
  getDocumentOfSpineItem,
  isImageOnScreen,
  isOnScreen,
  isTextOnScreen,
} from "../screen"
import type { Checks } from "./check"

/** Whether the first font family of the text is one the browser could load. */
export const isFontOfBookUsed = async (page: Page, text: string) =>
  getDocumentOfSpineItem(page)
    .getByText(text)
    .evaluate(async (element) => {
      const { fonts } = element.ownerDocument
      const removeQuotes = (family?: string) => family?.replace(/"/g, "")
      const [fontFamily] = getComputedStyle(element).fontFamily.split(",")

      await fonts.ready

      return [...fonts].some(
        ({ family, status }) =>
          status === "loaded" &&
          removeQuotes(family) === removeQuotes(fontFamily),
      )
    })

const isFilledWithStars = async (page: Page) => {
  const shape = getDocumentOfSpineItem(page).locator("path.fil0").first()

  return (
    (await shape.count()) === 1 &&
    (await isOnScreen(shape)) &&
    (await shape.evaluate((shape) => getComputedStyle(shape).fill)).includes(
      "#star",
    )
  )
}

export const contentChecks: Checks = {
  "cnt-css-fonts_ot": ({ page }) =>
    isFontOfBookUsed(page, "This should be an unusual font in OpenType"),
  "cnt-css-fonts_tt": ({ page }) =>
    isFontOfBookUsed(page, "This should be an unusual font in TrueType"),
  "cnt-css-fonts_woff": ({ page }) =>
    isFontOfBookUsed(page, "This should be an unusual font in WOFF"),
  "cnt-css-fonts_woff2": ({ page }) =>
    isFontOfBookUsed(page, "This should be an unusual font in WOFF2"),

  "cnt-mathml-support": async ({ page }) => {
    const chapter = getDocumentOfSpineItem(page)
    const base = await chapter.locator("msup mi").last().boundingBox()
    const exponent = await chapter.locator("msup > mn").boundingBox()

    return (
      base !== null &&
      exponent !== null &&
      exponent.x >= base.x + base.width &&
      exponent.y < base.y &&
      exponent.height < base.height * 1.5
    )
  },

  "cnt-svg-css": ({ page }) => isFilledWithStars(page),
  "cnt-svg-css-inclusion": ({ page }) => isFilledWithStars(page),
  // A document styles none of the svg files that its images show.
  "cnt-svg-css-reference": ({ page }) =>
    isImageOnScreen(getDocumentOfSpineItem(page).locator("img")),
  "cnt-svg-embedded": ({ page }) =>
    isOnScreen(getDocumentOfSpineItem(page).locator("svg path").first()),
  "cnt-svg-support": ({ page }) =>
    isTextOnScreen(page, "Test passes if you see this text on top an image."),
  "cnt-xhtml-support": ({ page }) =>
    isTextOnScreen(page, "Test passes if you see this."),
}
