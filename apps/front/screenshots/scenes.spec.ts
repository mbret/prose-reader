import { mkdir, readdir, writeFile } from "node:fs/promises"
import path from "node:path"
import { expect, type Page, test } from "@playwright/test"
import sharp, { type Sharp } from "sharp"
import {
  documentFrame,
  goToSpineItem,
  openDemoBook,
  showReaderMenu,
  waitForReaderToSettle,
} from "./demo.ts"

/** Shows the screen to capture, from a page with nothing open yet. */
type Scene = (page: Page) => Promise<void>

/**
 * In _Sous le vent_, a map of Southeast Asia, which a spread shows beside the
 * page of text after it, and a page of text alone.
 */
const SOUS_LE_VENT_MAP_SPINE_ITEM_INDEX = 7
const SOUS_LE_VENT_TEXT_SPINE_ITEM_INDEX = 9

/** A spread of _Haruko_ with a page full of panels on each side. */
const HARUKO_SPREAD_SPINE_ITEM_INDEX = 4

const ACCESSIBLE_EPUB_CHAPTER_ONE = {
  spineItemIndex: 9,
  path: "EPUB/ch01.xhtml",
  heading: "Chapter 1. Introduction",
}

async function openAccessibleEpubOnChapterOne(page: Page) {
  await openDemoBook(page, "Accessible EPUB 3")
  await goToSpineItem(page, ACCESSIBLE_EPUB_CHAPTER_ONE.spineItemIndex)
  const chapterOne = documentFrame(page, ACCESSIBLE_EPUB_CHAPTER_ONE.path)

  await expect(
    chapterOne.getByRole("heading", {
      name: ACCESSIBLE_EPUB_CHAPTER_ONE.heading,
    }),
  ).toBeInViewport()

  return chapterOne
}

/**
 * Highlights a paragraph on the first page of chapter one, found by the start
 * of its text, the way a user does, with a note when one is given.
 */
const highlightParagraph = async (
  page: Page,
  paragraphStart: string,
  note?: string,
) => {
  const chapterOne = documentFrame(page, ACCESSIBLE_EPUB_CHAPTER_ONE.path)

  await chapterOne.getByText(paragraphStart).click({ clickCount: 3 })
  await page.getByRole("button", { name: "Annotate" }).click()

  if (note) await page.getByRole("dialog").getByRole("textbox").fill(note)

  await page.getByRole("button", { name: "Highlight", exact: true }).click()
  await expect(page.getByRole("dialog")).toHaveCount(0)
  await chapterOne.locator("body").evaluate(function clearSelection(body) {
    body.ownerDocument.getSelection()?.removeAllRanges()
  })
}

/**
 * Waits until each thumbnail of the gallery on the screen shows the copy of
 * its page, with the page's fonts and images loaded. A thumbnail's frame
 * loads empty first, and gets the copy of its page after.
 */
async function waitForGalleryThumbnailsOnScreen(page: Page) {
  await page.waitForFunction(() => {
    const cellsOnScreen = Array.from(
      document.querySelectorAll("[data-grid-item]"),
    ).filter((cell) => {
      const { top, bottom } = cell.getBoundingClientRect()

      return bottom > 0 && top < window.innerHeight
    })

    return (
      cellsOnScreen.length > 0 &&
      cellsOnScreen.every((cell) => {
        const thumbnailDocuments = Array.from(
          cell.querySelectorAll("iframe"),
          (frame) => frame.contentDocument,
        )

        return (
          thumbnailDocuments.length > 0 &&
          thumbnailDocuments.every(
            (thumbnailDocument) =>
              thumbnailDocument !== null &&
              // A frame's document has no body while it loads.
              thumbnailDocument.body !== null &&
              thumbnailDocument.body.childElementCount > 0 &&
              thumbnailDocument.fonts.status === "loaded" &&
              Array.from(thumbnailDocument.images).every(
                (image) => image.complete,
              ),
          )
        )
      })
    )
  })
}

/**
 * Each scene opens its book itself, in a page of its own, so the scenes of a
 * target run in parallel.
 */
const SCENES = {
  "fixed-layout-spread": async function showMapSpread(page) {
    await openDemoBook(page, "Sous le vent")
    await goToSpineItem(page, SOUS_LE_VENT_MAP_SPINE_ITEM_INDEX)
  },
  "fixed-layout-page": async function showTextPage(page) {
    await openDemoBook(page, "Sous le vent")
    await goToSpineItem(page, SOUS_LE_VENT_TEXT_SPINE_ITEM_INDEX)
  },
  "reflowable-with-menu": async function showChapterOneWithTheMenu(page) {
    await openAccessibleEpubOnChapterOne(page)
    await showReaderMenu(page)
  },
  highlights: async function showHighlightsOnChapterOne(page) {
    await openAccessibleEpubOnChapterOne(page)
    await highlightParagraph(page, "Accessibility is not a feel-good")
    await highlightParagraph(
      page,
      "It’s a common misconception",
      "Worth quoting in our own guidelines.",
    )
  },
  search: async function showSearchResults(page) {
    await openAccessibleEpubOnChapterOne(page)
    await showReaderMenu(page)
    await page.getByRole("button", { name: "Search", exact: true }).click()
    await page.getByPlaceholder("Type something...").fill("metadata")
    const resultCount = page.getByText(/^\d+ result\(s\)$/)

    await expect(resultCount).toBeVisible()
    await expect(page.getByText(/^Book page: /)).toHaveCount(
      Number.parseInt((await resultCount.textContent()) ?? "", 10),
    )
  },
  "manga-spread": async function showMangaSpread(page) {
    await openDemoBook(page, "ハルコさんの彼氏")
    await goToSpineItem(page, HARUKO_SPREAD_SPINE_ITEM_INDEX)
  },
  pdf: async function showPdf(page) {
    await openDemoBook(page, "Sample report")
  },
  "manga-gallery": async function showMangaGallery(page) {
    await openDemoBook(page, "ハルコさんの彼氏")
    await showReaderMenu(page)
    await page.getByRole("button", { name: "More tools", exact: true }).click()
    await page.getByRole("menuitem", { name: "Gallery", exact: true }).click()
    await expect(page.getByRole("dialog")).toBeVisible()
    await waitForGalleryThumbnailsOnScreen(page)
  },
} satisfies Record<string, Scene>

type SceneName = keyof typeof SCENES

type Target = {
  name: string
  viewport: { width: number; height: number }
  /** The widths each scene is saved at, in pixels, as `<scene>-<width>.webp`. */
  widths: number[]
  scenes: SceneName[]
}

/**
 * Each target captures at twice its viewport, and scales the capture down to
 * each width it saves.
 */
const DEVICE_SCALE_FACTOR = 2

const SCREENSHOTS_DIR = path.join(import.meta.dirname, "../src/screenshots")

/**
 * `Hero.tsx` and `Showcase.tsx` give each image its size in pixels. Change
 * them with a viewport or a width.
 */
const TARGETS: Target[] = [
  {
    name: "desktop",
    viewport: { width: 1024, height: 640 },
    widths: [1600, 800],
    scenes: [
      "fixed-layout-spread",
      "reflowable-with-menu",
      "highlights",
      "search",
      "manga-spread",
      "pdf",
      "manga-gallery",
    ],
  },
  {
    name: "phone",
    viewport: { width: 390, height: 780 },
    widths: [520],
    scenes: ["fixed-layout-page"],
  },
]

/**
 * Lossless is smaller for a page of text and flat colours, lossy for one with
 * pictures.
 */
async function encodeSmallerWebp(image: Sharp) {
  const [lossy, lossless] = await Promise.all([
    image.clone().webp({ quality: 90 }).toBuffer(),
    image.clone().webp({ lossless: true }).toBuffer(),
  ])
  const isLosslessSmaller = lossless.length < lossy.length

  return isLosslessSmaller ? lossless : lossy
}

const imageNameOf = (scene: SceneName, width: number) =>
  `${scene}-${width}.webp`

for (const target of TARGETS) {
  const outputDir = path.join(SCREENSHOTS_DIR, target.name)

  test.describe(target.name, () => {
    test.use({
      viewport: target.viewport,
      deviceScaleFactor: DEVICE_SCALE_FACTOR,
    })

    for (const scene of target.scenes) {
      test(`captures ${scene}`, async ({ page }) => {
        await SCENES[scene](page)
        await waitForReaderToSettle(page)
        const screenshot = sharp(
          await page.screenshot({ animations: "disabled" }),
        )

        await mkdir(outputDir, { recursive: true })

        for (const width of target.widths) {
          await writeFile(
            path.join(outputDir, imageNameOf(scene, width)),
            await encodeSmallerWebp(screenshot.clone().resize({ width })),
          )
        }
      })
    }

    test("keeps no image of another scene", async () => {
      const isHiddenFile = (fileName: string) => fileName.startsWith(".")
      const savedImages = await readdir(outputDir).catch(
        function noImageWhenNoDirectory(error: NodeJS.ErrnoException) {
          if (error.code === "ENOENT") return []

          throw error
        },
      )
      const targetImages = target.scenes.flatMap((scene) =>
        target.widths.map((width) => imageNameOf(scene, width)),
      )

      expect(
        savedImages.filter(
          (fileName) =>
            !isHiddenFile(fileName) && !targetImages.includes(fileName),
        ),
        `${outputDir} holds only the images of the target's scenes`,
      ).toEqual([])
    })
  })
}
