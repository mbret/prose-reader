import type { Page } from "@playwright/test"
import { navigateToSpineItem } from "../../tests/utils"
import { waitForSettled } from "../../tests/utils/pagination"
import { getReader } from "../../tests/utils/reader"
import { getDocumentOfSpineItem } from "../screen"
import { readW3cBookTextFile } from "../w3cBooks"
import type { Check, Checks } from "./check"

/**
 * For each `-epub-` declaration of a document and each element it styles,
 * whether the reader applies it: the element has the style that the standard
 * declaration gives it.
 *
 * The document that the reader shows can hold other declarations, so this
 * reads them from the document of the book.
 */
const readWhichEpubDeclarationsApply = (
  page: Page,
  { index, documentOfBook }: { index: number; documentOfBook: string },
) =>
  getDocumentOfSpineItem(page, index)
    .locator("html")
    .evaluate((html, documentOfBook) => {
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

      const getStyledElements = ({ documentElement, body }: Document) => [
        documentElement,
        body,
        ...body.querySelectorAll<HTMLElement>("*"),
      ]
      const book = new DOMParser().parseFromString(
        documentOfBook,
        "application/xhtml+xml",
      )
      const elementsOfBook = getStyledElements(book)
      const elementsOnScreen = getStyledElements(html.ownerDocument)

      if (elementsOfBook.length !== elementsOnScreen.length) {
        throw new Error("the reader shows other elements than the book has")
      }

      const rulesOfBook = [...book.querySelectorAll("style")]
        .flatMap(({ textContent }) => [
          ...textContent.matchAll(/([^{}@]+)\{([^{}]*)\}/g),
        ])
        .map(([, selector = "", source = ""]) => ({ selector, source }))

      return elementsOnScreen.flatMap((elementOnScreen, position) => {
        const elementOfBook = elementsOfBook[position]

        return [
          elementOfBook?.getAttribute("style") ?? "",
          ...rulesOfBook
            .filter(({ selector }) => elementOfBook?.matches(selector))
            .map(({ source }) => source),
        ]
          .flatMap(parseEpubDeclarations)
          .map((declaration) => isApplied(elementOnScreen, declaration))
      })
    }, documentOfBook)

const areEpubDeclarationsApplied: Check = async ({ testId, page }) => {
  const spineItems = await (await getReader(page)).evaluate(
    (reader) => reader.context.manifest.spineItems,
  )
  const applications: boolean[] = []

  for (const { index, containerUri } of spineItems) {
    const documentOfBook = await readW3cBookTextFile(testId, containerUri)

    await navigateToSpineItem({ page, index })
    await waitForSettled(page)
    applications.push(
      ...(await readWhichEpubDeclarationsApply(page, {
        index,
        documentOfBook,
      })),
    )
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
