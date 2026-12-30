import type { Page } from "@playwright/test"
import { navigateToSpineItem, zoomAt } from "../../tests/utils"
import { resizeAndSettle, waitForSettled } from "../../tests/utils/pagination"
import { getReader } from "../../tests/utils/reader"
import {
  getDocumentOfSpineItem,
  getSpineItemIndexes,
  isTextOnScreen,
  readScreen,
  readShareOfRed,
  type Screen,
  type SpineItemOnScreen,
  turnAllPages,
  turnPage,
} from "../screen"
import type { Check, Checks } from "./check"

const PORTRAIT_WINDOW = { width: 720, height: 1280 }

const areScreens = (screens: Screen[], expectedIndexes: number[][]) =>
  JSON.stringify(getSpineItemIndexes(screens)) ===
  JSON.stringify(expectedIndexes)

/**
 * Whether the reader draws a page with the proportions of the viewport that
 * the fixed layout documents of these books declare.
 */
const isPageOfDeclaredSize = ({ box }: SpineItemOnScreen) =>
  Math.abs((box.right - box.left) / (box.bottom - box.top) - 900 / 600) < 0.01

/** One page for each spine item, in their order, alone or in spreads. */
const showsFourPagesInOrder: Check = async ({ page }) => {
  const pages = (await turnAllPages(page)).flat()

  return (
    pages.map(({ index }) => index).join() === "0,1,2,3" &&
    pages.every(isPageOfDeclaredSize)
  )
}

const isCentered = (page: Page, { box }: SpineItemOnScreen) =>
  Math.abs(box.left + box.right - (page.viewportSize()?.width ?? 0)) <= 2

const areAllPagesAlone = async (page: Page) => {
  const screens = await turnAllPages(page)

  return (
    areScreens(screens, [[0], [1], [2], [3]]) &&
    screens.flat().every((spineItem) => isCentered(page, spineItem))
  )
}

const areAllPagesInSpreads = async (page: Page) =>
  areScreens(await turnAllPages(page), [
    [0, 1],
    [2, 3],
  ])

/**
 * A reflowable document fills the pages it is on, whatever their size. A fixed
 * layout one keeps the proportions that it gives itself.
 */
const isReflowable = (page: Page, { box, side }: SpineItemOnScreen) => {
  const windowSize = page.viewportSize()

  if (!windowSize) throw new Error("the page has no window size")

  const middleOfWindow = windowSize.width / 2

  return (
    box.top === 0 &&
    box.bottom === windowSize.height &&
    box.left === (side === "right" ? middleOfWindow : 0) &&
    box.right === (side === "left" ? middleOfWindow : windowSize.width)
  )
}

const goToSpineItem = async (page: Page, index: number) => {
  await navigateToSpineItem({ page, index })
  await waitForSettled(page)

  return (await readScreen(page)).find((spineItem) => spineItem.index === index)
}

/** Whether each spine item of the book has the layout given, in their order. */
const hasLayouts =
  (expectedLayouts: ("reflowable" | "pre-paginated")[]): Check =>
  async ({ page }) => {
    for (const [index, expectedLayout] of expectedLayouts.entries()) {
      const spineItem = await goToSpineItem(page, index)

      if (!spineItem) return false

      const layout = isReflowable(page, spineItem)
        ? "reflowable"
        : "pre-paginated"

      if (layout !== expectedLayout) return false
    }

    return true
  }

const showsBothAloneAndInSpreadsByOrientation: Check = async ({ page }) => {
  const areInSpreadsInLandscape = await areAllPagesInSpreads(page)

  await goToSpineItem(page, 0)
  await resizeAndSettle(page, PORTRAIT_WINDOW)

  return areInSpreadsInLandscape && (await areAllPagesAlone(page))
}

const showsSpreadsInBothOrientations: Check = async ({ page }) => {
  const areInSpreadsInLandscape = await areAllPagesInSpreads(page)

  await goToSpineItem(page, 0)
  await resizeAndSettle(page, PORTRAIT_WINDOW)

  return areInSpreadsInLandscape && (await areAllPagesInSpreads(page))
}

/** Where a spine item is on screen, and the share of red in it. */
const readRedOfSpineItem = async (page: Page, index: number) => {
  const spineItem = await goToSpineItem(page, index)

  if (!spineItem) throw new Error(`spine item ${index} is not on screen`)

  return {
    spineItem,
    shareOfRed: await readShareOfRed(page, spineItem.box),
  }
}

/** The red outside of the viewport that the documents declare is cut off. */
const showsNoRedOn =
  (spineItemIndexes: number[]): Check =>
  async ({ page }) => {
    for (const index of spineItemIndexes) {
      const { spineItem, shareOfRed } = await readRedOfSpineItem(page, index)

      if (!isPageOfDeclaredSize(spineItem) || shareOfRed > 0) return false
    }

    return true
  }

const showsTwoPagesThatLookTheSame: Check = async ({ page }) => {
  const first = await readRedOfSpineItem(page, 0)
  const second = await readRedOfSpineItem(page, 1)

  return (
    JSON.stringify(first.spineItem.box) ===
      JSON.stringify(second.spineItem.box) &&
    first.shareOfRed > 0 &&
    // react-reader writes the progress, another one on each page, on the red.
    Math.abs(first.shareOfRed - second.shareOfRed) < 0.01
  )
}

/** Every page shows its picture, in the order of the spine. */
const showsPictureOnEachOfNinePages: Check = async ({ page }) => {
  const reader = await getReader(page)

  for (let index = 0; index < 9; index++) {
    if (!(await goToSpineItem(page, index))) return false

    const isPictureDrawn = await reader.evaluate(async (reader, index) => {
      const picture = reader.spineItemsManager
        .get(index)
        ?.loadedDocument?.querySelector("img, image")
      const url =
        picture?.getAttribute("src") ??
        picture?.getAttribute("href") ??
        picture?.getAttribute("xlink:href")

      if (!picture || !url) return false

      const { width, height } = picture.getBoundingClientRect()

      return fetch(new URL(url, picture.baseURI))
        .then((response) => response.blob())
        .then(createImageBitmap)
        .then(
          () => width > 0 && height > 0,
          () => false,
        )
    }, index)

    if (!isPictureDrawn) return false
  }

  return true
}

/** The height that the chapters of the book scroll in, in windows. */
const readHeightsScrolled = async (page: Page) =>
  (await getReader(page)).evaluate((reader) => {
    const heights: number[] = []

    for (
      let element: Element | null =
        reader.spineItemsManager.items[0]?.containerElement ?? null;
      element;
      element = element.parentElement
    ) {
      const { overflowY } = getComputedStyle(element)

      if (
        ["auto", "scroll"].includes(overflowY) &&
        element.scrollHeight > element.clientHeight + 1
      ) {
        heights.push(element.scrollHeight / element.clientHeight)
      }
    }

    return heights
  })

const isScrolledAsOneDocument: Check = async ({ page }) => {
  const heights = await readHeightsScrolled(page)

  // The book has four chapters, each at least a window high.
  return heights.length === 1 && heights.every((height) => height > 3.5)
}

/** Each chapter scrolls, and a turn of the page goes to the next one. */
const isEachChapterScrolled: Check = async ({ page }) => {
  await goToSpineItem(page, 1)

  const [chapter, ...otherChapters] = await readScreen(page)
  const heights = await readHeightsScrolled(page)

  return (
    heights.length === 1 &&
    chapter?.index === 1 &&
    chapter.numberOfPages === 1 &&
    otherChapters.length === 0
  )
}

/** A turn of the page shows more of the same chapter, which does not scroll. */
const isPaginated: Check = async ({ page }) => {
  await goToSpineItem(page, 1)
  await turnPage(page, "right")

  return (
    (await readHeightsScrolled(page)).length === 0 &&
    getSpineItemIndexes([await readScreen(page)]).join() === "1"
  )
}

const areFixedLayoutPagesPaginated: Check = async ({ page }) => {
  const pages = [await goToSpineItem(page, 1), await goToSpineItem(page, 2)]

  return (
    (await readHeightsScrolled(page)).length === 0 &&
    pages.every((page) => page !== undefined && isPageOfDeclaredSize(page))
  )
}

const showsFirstPageThenSpread: Check = async ({ page }) => {
  const screens = await turnAllPages(page)

  return (
    areScreens(screens, [[0], [1, 2], [3]]) &&
    screens.flat().every(isPageOfDeclaredSize)
  )
}

const PAGE_SPREAD_CHECKS = {
  left: showsFirstPageThenSpread,
  right: async (book) =>
    (await readScreen(book.page))[0]?.side === "right" &&
    (await showsFirstPageThenSpread(book)),
  combined: showsFirstPageThenSpread,
} satisfies Record<string, Check>

const showsSpreadsWithNoGap: Check = async ({ page }) => {
  const screens = await turnAllPages(page)

  return (
    areScreens(screens, [
      [0, 1],
      [2, 3],
    ]) &&
    screens.every(
      ([left, right]) =>
        left !== undefined &&
        right !== undefined &&
        Math.abs(left.box.right - right.box.left) <= 1,
    )
  )
}

const showsRedBandOnSecondPageOnly: Check = async ({ page }) =>
  (await readRedOfSpineItem(page, 0)).shareOfRed === 0 &&
  (await readRedOfSpineItem(page, 1)).shareOfRed > 0

const showsStarsBesideRedOnThirdPageOnly: Check = async ({ page }) => {
  const second = await readRedOfSpineItem(page, 1)
  const third = await readRedOfSpineItem(page, 2)

  return (
    second.shareOfRed > 0.99 && third.shareOfRed > 0.3 && third.shareOfRed < 0.9
  )
}

export const layoutChecks: Checks = {
  "fxl-page-spread-break": showsSpreadsWithNoGap,
  "fxl-page-spread-center": async ({ page }) => {
    const [firstPage, ...otherPages] = await readScreen(page)

    return (
      firstPage?.index === 0 &&
      otherPages.length === 0 &&
      isCentered(page, firstPage)
    )
  },
  "fxl-spine-overrides_behave-as-global": hasLayouts([
    "pre-paginated",
    "reflowable",
  ]),
  "fxl-spine-overrides_behave-as-global-bis": hasLayouts([
    "reflowable",
    "pre-paginated",
    "reflowable",
  ]),
  "fxl-spine-overrides_duplicate": hasLayouts(["pre-paginated", "reflowable"]),

  "lay-fxl-layout-default": hasLayouts(["reflowable"]),
  "lay-fxl-layout-pre-paginated": showsFourPagesInOrder,
  "lay-fxl-layout-pre-paginated-spreads": showsSpreadsWithNoGap,
  "lay-fxl-orientation-default": showsFourPagesInOrder,
  "lay-fxl-orientation-landscape": async ({ page }) => {
    await resizeAndSettle(page, PORTRAIT_WINDOW)

    return isTextOnScreen(page, /rotate|landscape orientation is/i)
  },
  "lay-fxl-page-spread-combined": PAGE_SPREAD_CHECKS.combined,
  "lay-fxl-page-spread-left": PAGE_SPREAD_CHECKS.left,
  "lay-fxl-page-spread-right": PAGE_SPREAD_CHECKS.right,
  "lay-fxl-spread-auto": showsFourPagesInOrder,
  "lay-fxl-spread-both": showsSpreadsInBothOrientations,
  "lay-fxl-spread-default": showsFourPagesInOrder,
  "lay-fxl-spread-landscape": showsBothAloneAndInSpreadsByOrientation,
  "lay-fxl-spread-none": ({ page }) => areAllPagesAlone(page),
  "lay-fxl-svg-icb_multi": showsStarsBesideRedOnThirdPageOnly,
  "lay-fxl-xhtml-icb": showsNoRedOn([0]),
  "lay-fxl-xhtml-icb_device_sizes": async ({ page }) => {
    const [spineItem] = await readScreen(page)
    const windowSize = page.viewportSize()

    return (
      spineItem !== undefined &&
      windowSize !== null &&
      spineItem.box.left === 0 &&
      spineItem.box.top === 0 &&
      spineItem.box.right === windowSize.width &&
      spineItem.box.bottom === windowSize.height &&
      (await readShareOfRed(page, spineItem.box)) > 0
    )
  },
  "lay-fxl-xhtml-icb_invalid_meta": showsNoRedOn([0, 1]),
  "lay-fxl-xhtml-icb_multi": showsRedBandOnSecondPageOnly,
  "lay-fxl-xhtml-icb_multi_declarations": showsTwoPagesThatLookTheSame,
  "lay-fxl-xhtml-icb_repeated-in-meta": showsNoRedOn([0, 1]),
  "lay-fxl-xhtml-icb_units": showsTwoPagesThatLookTheSame,

  "lay-page-layout-both": hasLayouts([
    "pre-paginated",
    "reflowable",
    "pre-paginated",
    "pre-paginated",
  ]),
  "lay-page-layout-both-spread": async (book) =>
    (await hasLayouts([
      "pre-paginated",
      "reflowable",
      "pre-paginated",
      "reflowable",
      "pre-paginated",
    ])(book)) &&
    (await goToSpineItem(book.page, 1))?.side === "left" &&
    (await goToSpineItem(book.page, 4))?.side === "left",
  "lay-pkg-flow-paginated": isPaginated,
  "lay-pkg-flow-scrolled-continuous": isScrolledAsOneDocument,
  "lay-pkg-flow-scrolled-doc": isEachChapterScrolled,

  "lay-pp-embedded-images": showsPictureOnEachOfNinePages,
  "lay-pp-embedded-images-svg": showsPictureOnEachOfNinePages,
  "lay-pp-images-in-spine": showsPictureOnEachOfNinePages,
  "lay-pp-images-mixed": showsPictureOnEachOfNinePages,
  "lay-pp-layout-default": hasLayouts(["reflowable"]),
  "lay-pp-layout-pre-paginated": showsFourPagesInOrder,
  "lay-pp-layout-pre-paginated-spreads": showsSpreadsWithNoGap,
  "lay-pp-page-spread-combined": PAGE_SPREAD_CHECKS.combined,
  "lay-pp-page-spread-left": PAGE_SPREAD_CHECKS.left,
  "lay-pp-page-spread-right": PAGE_SPREAD_CHECKS.right,
  "lay-pp-spine-overrides_behave-as-global": hasLayouts([
    "pre-paginated",
    "reflowable",
  ]),
  "lay-pp-spine-overrides_behave-as-global-bis": hasLayouts([
    "reflowable",
    "pre-paginated",
    "reflowable",
  ]),
  "lay-pp-spine-overrides_image-only-pp": hasLayouts([
    "pre-paginated",
    "reflowable",
  ]),
  "lay-pp-spine-overrides_image-only-reflow": hasLayouts([
    "reflowable",
    "pre-paginated",
    "reflowable",
  ]),
  "lay-pp-spine-overrides_image-spine-pp": hasLayouts([
    "pre-paginated",
    "reflowable",
  ]),
  "lay-pp-spine-overrides_image-spine-reflow": hasLayouts([
    "reflowable",
    "pre-paginated",
    "reflowable",
  ]),
  "lay-pp-spread-none": ({ page }) => areAllPagesAlone(page),
  "lay-pp-svg-icb_multi": showsStarsBesideRedOnThirdPageOnly,
  "lay-pp-xhtml-icb": showsNoRedOn([0]),
  "lay-pp-xhtml-icb_invalid_meta": showsNoRedOn([0, 1]),
  "lay-pp-xhtml-icb_multi": showsRedBandOnSecondPageOnly,
  "lay-pp-xhtml-icb_multi_declarations": showsTwoPagesThatLookTheSame,
  "lay-pp-xhtml-icb_repeated-in-meta": showsNoRedOn([0, 1]),
  "lay-pp-xhtml-icb_units": showsTwoPagesThatLookTheSame,
  "lay-rendition-flow-pre-pag": areFixedLayoutPagesPaginated,
  "lay-viewport-meta-prop": async ({ page }) => {
    const pages = (await turnAllPages(page)).flat()
    const sizes = pages.map(
      ({ box }) => `${box.right - box.left}x${box.bottom - box.top}`,
    )

    await goToSpineItem(page, 2)

    const text = getDocumentOfSpineItem(page, 2).getByRole("paragraph").first()
    const widthBeforeZoom = (await text.boundingBox())?.width ?? 0

    await zoomAt({ page, scale: 2 })

    const widthAfterZoom = (await text.boundingBox())?.width ?? 0

    return (
      pages.length === 4 &&
      pages.every(isPageOfDeclaredSize) &&
      new Set(sizes).size === 1 &&
      Math.abs(widthAfterZoom / widthBeforeZoom - 2) < 0.1
    )
  },

  "scr-support_scrolled-continuous": isScrolledAsOneDocument,
  "scr-support_scrolled-doc": isEachChapterScrolled,
}
