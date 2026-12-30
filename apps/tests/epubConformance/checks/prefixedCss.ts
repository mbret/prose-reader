import type { Page } from "@playwright/test"
import { navigateToSpineItem } from "../../tests/utils"
import { waitForSettled } from "../../tests/utils/pagination"
import { getReader } from "../../tests/utils/reader"
import { getDocumentOfSpineItem } from "../screen"
import type { Check, Checks } from "./check"

/**
 * For each `-epub-` declaration of a document and each element it styles,
 * whether the browser applies it: the element has the style that the standard
 * declaration gives it.
 *
 * The CSSOM holds no declaration that the browser does not know, so this reads
 * them from the source of the document.
 */
const readWhichEpubDeclarationsApply = (page: Page, spineItemIndex: number) =>
  getDocumentOfSpineItem(page, spineItemIndex)
    .locator("html")
    .evaluate((html) => {
      const parseEpubDeclarations = (source: string) =>
        source
          .split(";")
          .filter((declaration) => declaration.includes("-epub-"))
          .map((declaration) => {
            const [property = "", value = ""] = declaration
              .replace("-epub-text-combine-horizontal", "text-combine-upright")
              .replace(
                /-epub-text-combine:.*horizontal/,
                "text-combine-upright:all",
              )
              .replace("-epub-text-combine", "text-combine-upright")
              .replace("sideways-right", "sideways")
              .replace("-epub-fullwidth", "full-width")
              .replace("-epub-", "")
              .split(":")

            return { property: property.trim(), value: value.trim() }
          })

      const isApplied = (
        element: HTMLElement,
        { property, value }: { property: string; value: string },
      ) => {
        const readValue = () =>
          getComputedStyle(element).getPropertyValue(property)
        const valueInBook = readValue()

        element.style.setProperty(property, value, "important")

        const isKnownToBrowser = element.style.getPropertyValue(property) !== ""

        return isKnownToBrowser && readValue() === valueInBook
      }

      const elements = [html, ...html.querySelectorAll("*")].filter(
        (element) => element instanceof HTMLElement,
      )
      const rulesOfSheets = elements
        .filter((element) => element instanceof HTMLStyleElement)
        .flatMap(({ textContent }) => [
          ...textContent.matchAll(/([^{}@]+)\{([^{}]*)\}/g),
        ])
        .map(([, selector = "", source = ""]) => ({ selector, source }))

      return elements.flatMap((element) =>
        [
          element.getAttribute("style") ?? "",
          ...rulesOfSheets
            .filter(({ selector }) => element.matches(selector))
            .map(({ source }) => source),
        ]
          .flatMap(parseEpubDeclarations)
          .map((declaration) => isApplied(element, declaration)),
      )
    })

const areEpubDeclarationsApplied: Check = async ({ page }) => {
  const numberOfSpineItems = await (await getReader(page)).evaluate(
    (reader) => reader.context.manifest.spineItems.length,
  )
  const applications: boolean[] = []

  for (let index = 0; index < numberOfSpineItems; index++) {
    await navigateToSpineItem({ page, index })
    await waitForSettled(page)
    applications.push(...(await readWhichEpubDeclarationsApply(page, index)))
  }

  return applications.length > 0 && applications.every(Boolean)
}

export const prefixedCssChecks: Checks = {
  "css-epub-hyphens": areEpubDeclarationsApplied,
  "css-epub-line-break": areEpubDeclarationsApplied,
  "css-epub-text-align-last": areEpubDeclarationsApplied,
  "css-epub-text-combine-horizontal": areEpubDeclarationsApplied,
  "css-epub-text-emphasis": areEpubDeclarationsApplied,
  "css-epub-text-orientation": areEpubDeclarationsApplied,
  "css-epub-text-transform": areEpubDeclarationsApplied,
  "css-epub-text-underline-position": areEpubDeclarationsApplied,
  "css-epub-word-break": areEpubDeclarationsApplied,
  "css-epub-writing-mode": areEpubDeclarationsApplied,
}
