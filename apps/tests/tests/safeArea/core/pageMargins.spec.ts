import { expect, type Page } from "@playwright/test"
import { goToLongChapter, navigateToPageOfSpineItem } from "../../utils"
import {
  layOutAndSettle,
  readSettledPagination,
  resizeAndSettle,
  waitForSettled,
} from "../../utils/pagination"
import { getReader } from "../../utils/reader"
import {
  emulateSafeAreaInsets,
  SAFE_AREA_INSETS_EMULATION_SKIP_REASON,
  type SafeAreaInsets,
} from "../../utils/safeArea"
import { test } from "../../utils/test"
import { readTextBoxOfBeginPage } from "../../utils/visibility"

const scenarioUrl = "http://localhost:3333/tests/safeArea/core/index.html"

/** A phone held upright: one page per view. */
const windowSize = { width: 390, height: 844 }

/**
 * What a notch, the system bars and rounded corners cover at each edge. Each
 * edge has its own value, so a margin grown by the wrong inset fails.
 */
const safeAreaInsets = { top: 48, right: 20, bottom: 34, left: 28 }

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
const windowSizeOf = (page: Page) => {
  const size = page.viewportSize()

  if (!size) throw new Error("the page has no window size")

  return size
}

/** The `pageVerticalMargin` and `pageHorizontalMargin` settings. */
const readPageMarginSettings = async (page: Page) =>
  (await getReader(page)).evaluate((reader) => {
    const { pageVerticalMargin, pageHorizontalMargin } = reader.settings.values

    return { vertical: pageVerticalMargin, horizontal: pageHorizontalMargin }
  })

/**
 * Checks that `reader.getPageMargins` gives the page the view begins with the
 * margin settings grown by `insetsInMargins`, and that its text lies inside
 * them: from the top, the bottom and the left edge of the window exactly, and
 * at least as far from the right edge, where a line can stop short.
 */
const expectTextOfBeginPageInsideMargins = async (
  page: Page,
  insetsInMargins: SafeAreaInsets,
) => {
  const settings = await readPageMarginSettings(page)
  const expectedMargins = {
    top: settings.vertical + insetsInMargins.top,
    right: settings.horizontal + insetsInMargins.right,
    bottom: settings.vertical + insetsInMargins.bottom,
    left: settings.horizontal + insetsInMargins.left,
  }
  const margins = await (await getReader(page)).evaluate((reader) => {
    const spineItemIndex = reader.pagination.state.begin.spineItemIndex
    const spineItem =
      spineItemIndex === undefined
        ? undefined
        : reader.spineItemsManager.get(spineItemIndex)

    if (!spineItem) throw new Error("the view begins with no spine item")

    return reader.getPageMargins(spineItem)
  })
  const textBox = await readTextBoxOfBeginPage(page)

  expect(margins, "the margins getPageMargins gives the page").toEqual({
    ...expectedMargins,
    safeAreaInsets: insetsInMargins,
  })
  expect(
    {
      top: Math.round(textBox.top),
      bottom: Math.round(windowSizeOf(page).height - textBox.bottom),
      left: Math.round(textBox.left),
      isClearOfRightMargin:
        Math.round(windowSizeOf(page).width - textBox.right) >=
        expectedMargins.right,
    },
    "the text of the page, from the edges of the window",
  ).toEqual({
    top: expectedMargins.top,
    bottom: expectedMargins.bottom,
    left: expectedMargins.left,
    isClearOfRightMargin: true,
  })
}

test.describe("Given a phone whose notch and system bars cover the edges of a reflowable page", () => {
  test.skip(
    ({ browserName }) => browserName !== "chromium",
    SAFE_AREA_INSETS_EMULATION_SKIP_REASON,
  )

  test("the text of the page keeps clear of them by the page margins, as getPageMargins says", async ({
    page,
  }) => {
    await openPageOfTextOnScreenWithNotch(page)

    // A phone turned from one landscape to the other moves its notch to the
    // other side without a resize, so both sides keep clear of the larger.
    const sideInset = Math.max(safeAreaInsets.left, safeAreaInsets.right)

    await expectTextOfBeginPageInsideMargins(page, {
      ...safeAreaInsets,
      right: sideInset,
      left: sideInset,
    })
  })

  test("with pageMarginsIncludeSafeArea off, the text keeps only the page margins", async ({
    page,
  }) => {
    await openPageOfTextOnScreenWithNotch(page)
    await layOutAndSettle(page, {
      settings: { pageMarginsIncludeSafeArea: false },
    })

    await expectTextOfBeginPageInsideMargins(page, {
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
    })
  })

  test("once the phone turns, the text keeps clear of where they are then", async ({
    page,
  }) => {
    await openPageOfTextOnScreenWithNotch(page)

    // Turned to its left, the phone has its notch on the left and its
    // navigation bar at the bottom, thinner than when upright.
    const insetsOfTurnedPhone = { top: 0, right: 0, bottom: 21, left: 48 }

    await emulateSafeAreaInsets(page, insetsOfTurnedPhone)
    await resizeAndSettle(page, {
      width: windowSize.height,
      height: windowSize.width,
    })

    await expectTextOfBeginPageInsideMargins(page, {
      ...insetsOfTurnedPhone,
      right: insetsOfTurnedPhone.left,
    })
  })
})
