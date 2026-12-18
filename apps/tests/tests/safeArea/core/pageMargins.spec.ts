import { expect, type Page } from "@playwright/test"
import {
  goToLongChapter,
  navigateToPageOfSpineItem,
  updateSettings,
} from "../../utils"
import { readSettledPagination, waitForSettled } from "../../utils/pagination"
import { getReader } from "../../utils/reader"
import {
  emulateSafeAreaInsets,
  SAFE_AREA_INSETS_EMULATION_SKIP_REASON,
  type SafeAreaInsets,
} from "../../utils/safeArea"
import { test } from "../../utils/test"
import { readTextColumnOfPageShown } from "../../utils/visibility"

const scenarioUrl = "http://localhost:3333/tests/safeArea/core/index.html"

/** A phone held upright: one page per view. */
const windowSize = { width: 390, height: 844 }

/**
 * What a notch, the system bars and rounded corners cover at each edge. Each
 * edge has its own value, so a margin grown by the inset of another side
 * fails.
 */
const safeAreaInsets = { top: 48, right: 20, bottom: 34, left: 28 }

const NO_SAFE_AREA_INSETS = { top: 0, right: 0, bottom: 0, left: 0 }

/**
 * Opens the book on a page of text in the middle of a chapter, on a screen
 * that reports `safeAreaInsets`.
 */
const openPageOfTextOnScreenWithNotch = async (page: Page) => {
  await emulateSafeAreaInsets(page, safeAreaInsets)
  await page.setViewportSize(windowSize)
  await page.goto(scenarioUrl)
  await waitForSettled(page)

  const { chapterIndex } = await goToLongChapter(page)

  await navigateToPageOfSpineItem({
    page,
    spineItemIndex: chapterIndex,
    pageIndex: 2,
  })

  expect(await readSettledPagination(page)).toMatchObject({
    spineItemIndex: chapterIndex,
    beginPageIndex: 2,
    endPageIndex: 2,
  })
}

/** The size of the window, as the spec last set it. */
const getWindowSize = (page: Page) => {
  const size = page.viewportSize()

  if (!size) throw new Error("the page has no window size")

  return size
}

/**
 * The space between each edge of the window and the column the text of the
 * page shown flows in, rounded to whole pixels: a frame can sit on a
 * sub-pixel.
 */
const readSpaceAroundTextOfPageShown = async (page: Page) => {
  const column = await readTextColumnOfPageShown(page)
  const { width, height } = getWindowSize(page)

  return {
    top: Math.round(column.top),
    right: Math.round(width - column.right),
    bottom: Math.round(height - column.bottom),
    left: Math.round(column.left),
  }
}

/**
 * The page margin settings, each grown by the inset of its side: where the
 * text of a page should be.
 */
const getMarginsGrownBy = async (page: Page, insets: SafeAreaInsets) => {
  const settings = await (await getReader(page)).evaluate(
    ({ settings: { values } }) => ({
      top: values.pageMarginTop,
      right: values.pageMarginRight,
      bottom: values.pageMarginBottom,
      left: values.pageMarginLeft,
    }),
  )

  return {
    top: settings.top + insets.top,
    right: settings.right + insets.right,
    bottom: settings.bottom + insets.bottom,
    left: settings.left + insets.left,
  }
}

/** The margins the reader reports for the page shown. */
const readPageMarginsOfPageShown = async (page: Page) =>
  (await getReader(page)).evaluate((reader) => {
    const spineItem = reader.spineItemsManager.get(
      reader.pagination.state.begin.spineItemIndex,
    )

    if (!spineItem) throw new Error("the view shows no spine item")

    return reader.getPageMargins(spineItem)
  })

/**
 * Checks that the text of the page shown sits inside the margin settings,
 * each grown by the inset of its side, as `getPageMargins` reports them.
 */
const expectTextOfPageShownInsideMarginsGrownBy = async (
  page: Page,
  insets: SafeAreaInsets,
) => {
  const expectedMargins = await getMarginsGrownBy(page, insets)

  await expect
    .poll(
      () => readSpaceAroundTextOfPageShown(page),
      "the space around the text of the page, from the edges of the window",
    )
    .toEqual(expectedMargins)
  expect(
    await readPageMarginsOfPageShown(page),
    "the margins getPageMargins reports for the page",
  ).toEqual({ ...expectedMargins, safeAreaInsets: insets })
}

test.describe("Given a phone whose notch and system bars cover the edges of a reflowable page", () => {
  test.skip(
    ({ browserName }) => browserName !== "chromium",
    SAFE_AREA_INSETS_EMULATION_SKIP_REASON,
  )

  test("the text keeps clear of each of them by the page margin on its side", async ({
    page,
  }) => {
    await openPageOfTextOnScreenWithNotch(page)

    await expectTextOfPageShownInsideMarginsGrownBy(page, safeAreaInsets)
  })

  test("with insets the app gives, the text keeps clear of those, whatever the screen reports", async ({
    page,
  }) => {
    await openPageOfTextOnScreenWithNotch(page)

    const insetsOfApp = { top: 10, right: 0, bottom: 6, left: 4 }

    await updateSettings({ page, settings: { safeAreaInsets: insetsOfApp } })

    await expectTextOfPageShownInsideMarginsGrownBy(page, insetsOfApp)
  })

  test("with safeAreaInsets false, the text keeps only the page margins", async ({
    page,
  }) => {
    await openPageOfTextOnScreenWithNotch(page)
    await updateSettings({ page, settings: { safeAreaInsets: false } })

    await expectTextOfPageShownInsideMarginsGrownBy(page, NO_SAFE_AREA_INSETS)
  })

  test("once the phone turns to landscape, the text keeps clear of where they are then", async ({
    page,
  }) => {
    await openPageOfTextOnScreenWithNotch(page)

    // Turned to its left, the phone has its notch on the left and its
    // navigation bar at the bottom, thinner than when upright.
    const insetsOfTurnedPhone = { top: 0, right: 0, bottom: 21, left: 48 }

    await emulateSafeAreaInsets(page, insetsOfTurnedPhone)
    // A phone browser can report the turn before the resize, and the reader
    // lays out for the new size on whichever comes first. The text moves, so
    // polling for where it lands waits for that layout.
    await page.setViewportSize({
      width: windowSize.height,
      height: windowSize.width,
    })

    await expectTextOfPageShownInsideMarginsGrownBy(page, insetsOfTurnedPhone)
  })

  test("once the phone turns from one landscape to the other, which resizes nothing, the text follows the notch to the other side", async ({
    page,
    isMobile,
    deviceScaleFactor,
  }) => {
    await openPageOfTextOnScreenWithNotch(page)

    const landscapeSize = { width: windowSize.height, height: windowSize.width }
    const session = await page.context().newCDPSession(page)
    /**
     * Turns the screen of the page to `orientation`, at the same size, which
     * fires a change of `screen.orientation` and no resize.
     */
    const turnScreen = (orientation: {
      type: "landscapePrimary" | "landscapeSecondary"
      angle: number
    }) =>
      session.send("Emulation.setDeviceMetricsOverride", {
        ...landscapeSize,
        deviceScaleFactor: deviceScaleFactor ?? 1,
        mobile: isMobile ?? false,
        screenOrientation: orientation,
      })
    const insetsWithNotchOnLeft = { top: 0, right: 0, bottom: 21, left: 48 }
    const insetsWithNotchOnRight = { top: 0, right: 48, bottom: 21, left: 0 }

    await emulateSafeAreaInsets(page, insetsWithNotchOnLeft)
    await page.setViewportSize(landscapeSize)
    await turnScreen({ type: "landscapePrimary", angle: 90 })
    await expectTextOfPageShownInsideMarginsGrownBy(page, insetsWithNotchOnLeft)

    await emulateSafeAreaInsets(page, insetsWithNotchOnRight)
    await turnScreen({ type: "landscapeSecondary", angle: 270 })

    await expectTextOfPageShownInsideMarginsGrownBy(
      page,
      insetsWithNotchOnRight,
    )
  })
})
