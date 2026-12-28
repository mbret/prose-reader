import { expect, type Page } from "@playwright/test"
import { getChapterIndex, navigateToSpineItem } from "../utils"
import { waitForSettled } from "../utils/pagination"
import { getReader } from "../utils/reader"
import { test } from "../utils/test"

const url = "http://localhost:3333/tests/otherOrigin/index.html"

/** A chapter that links a stylesheet, shows an image, and uses a font. */
const CHAPTER_HREF = "ch04.xhtml"

const readAssetsOfChapter = async (page: Page, chapterIndex: number) =>
  (await getReader(page)).evaluate((reader, chapterIndex) => {
    const chapter = reader.spineItemsManager.get(chapterIndex)
    const document = chapter?.loadedDocument

    if (!document) throw new Error("the chapter is not loaded")

    return {
      chapterHref: chapter.item.href,
      documentProtocol: new URL(document.URL).protocol,
      stylesheets: Array.from(document.styleSheets, ({ href }) => href).filter(
        (href) => href !== null,
      ),
      images: Array.from(
        document.images,
        ({ currentSrc, complete, naturalWidth }) => ({
          url: currentSrc,
          isShown: complete && naturalWidth > 0,
        }),
      ),
      loadedFontFamilies: Array.from(document.fonts)
        .filter(({ status }) => status === "loaded")
        // Firefox and WebKit keep the quotes of a family name
        .map(({ family }) => family.replace(/["']/g, "")),
    }
  }, chapterIndex)

test.describe("Given a book served by url from another origin than the page's", () => {
  test("loads a chapter with its stylesheet, its image and its font", async ({
    page,
  }) => {
    await page.goto(url)
    await waitForSettled(page)

    const chapterIndex = await getChapterIndex(page, CHAPTER_HREF)

    await navigateToSpineItem({ page, index: chapterIndex })
    await waitForSettled(page)

    const {
      chapterHref,
      documentProtocol,
      stylesheets,
      images,
      loadedFontFamilies,
    } = await readAssetsOfChapter(page, chapterIndex)
    const urlOfBookFile = (path: string) => new URL(path, chapterHref).href

    expect(
      new URL(chapterHref).origin,
      "the chapter is served from another origin than the page's",
    ).not.toBe(new URL(url).origin)
    expect(documentProtocol, "the frame loads the chapter from a blob").toBe(
      "blob:",
    )
    expect(stylesheets).toEqual([urlOfBookFile("css/epub.css")])
    expect(images).toEqual([
      { url: urlOfBookFile("images/web/epub3_0401.png"), isShown: true },
    ])
    // Declared in the stylesheet, against whose url it resolves
    expect(loadedFontFamilies).toContain("Embedded Liberation Sans")
  })
})
