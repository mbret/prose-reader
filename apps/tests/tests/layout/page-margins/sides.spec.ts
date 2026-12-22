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
} from "../../utils/safeArea"
import {
  TEXT_DIRECTION_BOOKS,
  type TextDirectionBook,
} from "../../utils/scenarioBooks"
import { test } from "../../utils/test"
import { readTextColumnOfPageShown } from "../../utils/visibility"

/**
 * The reader shows one page at a time, as large as the window. Each step that
 * changes a margin polls for the new text position: the position on screen
 * before the change cannot match it. The window is narrower than the maximum
 * text width and the margins, unless a test says otherwise.
 */

const url = "http://localhost:3333/tests/layout/page-margins/index.html"
const windowSize = { width: 400, height: 800 }

/**
 * The space between each edge of the window and the column the text of the
 * page shown flows in, rounded to whole pixels: a frame can sit on a
 * sub-pixel.
 */
const readSpaceAroundTextOfPageShown = async (page: Page) => {
  const column = await readTextColumnOfPageShown(page)
  const { width, height } = page.viewportSize() ?? windowSize

  return {
    top: Math.round(column.top),
    right: Math.round(width - column.right),
    bottom: Math.round(height - column.bottom),
    left: Math.round(column.left),
  }
}

const readPageMarginSettings = async (page: Page) =>
  (await getReader(page)).evaluate(({ settings: { values } }) => ({
    top: values.pageMarginTop,
    right: values.pageMarginRight,
    bottom: values.pageMarginBottom,
    left: values.pageMarginLeft,
  }))

/** The maximum text width of the settings, which caps it by default. */
const readPageMaxTextWidth = async (page: Page) => {
  const pageMaxTextWidth = await (await getReader(page)).evaluate(
    (reader) => reader.settings.values.pageMaxTextWidth,
  )

  if (pageMaxTextWidth === false) {
    throw new Error("the settings do not cap the width of the text")
  }

  return pageMaxTextWidth
}

/**
 * The left and right margin that centers text of `maxTextWidth` on a page as
 * wide as the window.
 */
const getSideMarginThatCentersText = (page: Page, maxTextWidth: number) =>
  Math.floor(((page.viewportSize() ?? windowSize).width - maxTextWidth) / 2)

/** No notch or system bars cover the edges of a desktop window. */
const NO_SAFE_AREA_INSETS = { top: 0, right: 0, bottom: 0, left: 0 }

type Sides = typeof NO_SAFE_AREA_INSETS

/** `margins`, each grown by the safe area inset on its side. */
const growMarginsBy = (margins: Sides, safeAreaInsets: Sides) => ({
  top: margins.top + safeAreaInsets.top,
  right: margins.right + safeAreaInsets.right,
  bottom: margins.bottom + safeAreaInsets.bottom,
  left: margins.left + safeAreaInsets.left,
})

/** The margins the reader reports for the page shown. */
const readPageMarginsOfPageShown = async (page: Page) =>
  (await getReader(page)).evaluate((reader) => {
    const spineItem = reader.spineItemsManager.get(
      reader.pagination.state.begin.spineItemIndex,
    )

    if (!spineItem) throw new Error("the view shows no spine item")

    return reader.getPageMargins(spineItem)
  })

const openBook = async (
  page: Page,
  book: TextDirectionBook,
  window = windowSize,
) => {
  await page.setViewportSize(window)
  await page.goto(`${url}?book=${book}`)
  await waitForSettled(page)
}

test.describe("Given a reflowable book", () => {
  test("the text of a page sits at the margin settings on each side, as the reader reports them", async ({
    page,
  }) => {
    await openBook(page, "ltr")
    await goToLongChapter(page)

    const settings = await readPageMarginSettings(page)

    expect({
      reported: await readPageMarginsOfPageShown(page),
      onScreen: await readSpaceAroundTextOfPageShown(page),
    }).toEqual({
      reported: { ...settings, safeAreaInsets: NO_SAFE_AREA_INSETS },
      onScreen: settings,
    })
  })

  test("a change of the top margin moves only the top of the text, and a change of the bottom margin only its bottom", async ({
    page,
  }) => {
    await openBook(page, "ltr")
    await goToLongChapter(page)

    const initialMargins = await readPageMarginSettings(page)

    await updateSettings({ page, settings: { pageMarginTop: 60 } })

    await expect
      .poll(() => readSpaceAroundTextOfPageShown(page))
      .toEqual({ ...initialMargins, top: 60 })

    await updateSettings({ page, settings: { pageMarginBottom: 8 } })

    await expect
      .poll(() => readSpaceAroundTextOfPageShown(page))
      .toEqual({ ...initialMargins, top: 60, bottom: 8 })
    expect(await readPageMarginsOfPageShown(page)).toEqual({
      ...initialMargins,
      top: 60,
      bottom: 8,
      safeAreaInsets: NO_SAFE_AREA_INSETS,
    })
  })

  test("with the safe area insets that the app gives, each side of the text moves by the inset on its side", async ({
    page,
  }) => {
    await openBook(page, "ltr")
    await goToLongChapter(page)

    const safeAreaInsets = { top: 30, right: 0, bottom: 12, left: 20 }
    const marginsGrownByInsets = growMarginsBy(
      await readPageMarginSettings(page),
      safeAreaInsets,
    )

    await updateSettings({ page, settings: { safeAreaInsets } })

    await expect
      .poll(() => readSpaceAroundTextOfPageShown(page))
      .toEqual(marginsGrownByInsets)
    expect(await readPageMarginsOfPageShown(page)).toEqual({
      ...marginsGrownByInsets,
      safeAreaInsets,
    })
  })
})

test.describe("Given a reflowable book on a page wider than the maximum text width and the margins", () => {
  const wideWindow = { width: 1200, height: 800 }

  test("the text is that wide and centered on the page, and fills the page between the margins without a maximum", async ({
    page,
  }) => {
    await openBook(page, "ltr", wideWindow)
    await goToLongChapter(page)

    const margins = await readPageMarginSettings(page)
    const sideMarginThatCentersText = getSideMarginThatCentersText(
      page,
      await readPageMaxTextWidth(page),
    )

    expect(await readSpaceAroundTextOfPageShown(page)).toEqual({
      ...margins,
      right: sideMarginThatCentersText,
      left: sideMarginThatCentersText,
    })

    await updateSettings({ page, settings: { pageMaxTextWidth: false } })

    await expect
      .poll(() => readSpaceAroundTextOfPageShown(page))
      .toEqual(margins)
  })
})

test.describe("Given a reflowable book on a phone whose notch and system bars cover the edges of the window", () => {
  test.skip(
    ({ browserName }) => browserName !== "chromium",
    SAFE_AREA_INSETS_EMULATION_SKIP_REASON,
  )

  test("each side of the text keeps clear of the safe area inset on its side by the margin", async ({
    page,
  }) => {
    const safeAreaInsets = { top: 48, right: 20, bottom: 34, left: 28 }

    await emulateSafeAreaInsets(page, safeAreaInsets)
    await openBook(page, "ltr")
    await goToLongChapter(page)

    const marginsGrownByInsets = growMarginsBy(
      await readPageMarginSettings(page),
      safeAreaInsets,
    )

    await expect
      .poll(() => readSpaceAroundTextOfPageShown(page))
      .toEqual(marginsGrownByInsets)
    expect(await readPageMarginsOfPageShown(page)).toEqual({
      ...marginsGrownByInsets,
      safeAreaInsets,
    })
  })

  test("in landscape, the text stays centered while the notch lies in the margin that centers it, and keeps clear of it by the margin once it reaches past", async ({
    page,
  }) => {
    const landscapeSize = { width: windowSize.height, height: windowSize.width }
    const insetsWithNotchOnLeft = { top: 0, right: 0, bottom: 21, left: 48 }

    await emulateSafeAreaInsets(page, insetsWithNotchOnLeft)
    await openBook(page, "ltr", landscapeSize)
    await goToLongChapter(page)

    const marginsGrownByInsets = growMarginsBy(
      await readPageMarginSettings(page),
      insetsWithNotchOnLeft,
    )
    const sideMarginThatCentersDefaultText = getSideMarginThatCentersText(
      page,
      await readPageMaxTextWidth(page),
    )

    expect(
      sideMarginThatCentersDefaultText,
      "the margin that centers the text holds the notch",
    ).toBeGreaterThan(marginsGrownByInsets.left)
    await expect
      .poll(() => readSpaceAroundTextOfPageShown(page))
      .toEqual({
        ...marginsGrownByInsets,
        right: sideMarginThatCentersDefaultText,
        left: sideMarginThatCentersDefaultText,
      })

    const widerMaxTextWidth = landscapeSize.width - 100
    const sideMarginThatCentersWiderText = getSideMarginThatCentersText(
      page,
      widerMaxTextWidth,
    )

    expect(
      sideMarginThatCentersWiderText,
      "the notch reaches past the margin that centers the text, on its side only",
    ).toBeLessThan(marginsGrownByInsets.left)
    expect(sideMarginThatCentersWiderText).toBeGreaterThan(
      marginsGrownByInsets.right,
    )

    await updateSettings({
      page,
      settings: { pageMaxTextWidth: widerMaxTextWidth },
    })

    await expect
      .poll(() => readSpaceAroundTextOfPageShown(page))
      .toEqual({
        ...marginsGrownByInsets,
        right: sideMarginThatCentersWiderText,
      })
  })

  test("once the phone turns from one landscape to the other, which resizes nothing, the text follows the notch to the other side", async ({
    page,
    isMobile,
    deviceScaleFactor,
  }) => {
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
    await openBook(page, "ltr", landscapeSize)
    await goToLongChapter(page)
    // The text fills the page, so that it moves with the notch: text of the
    // maximum width, centered, would clear the notch on both sides.
    await updateSettings({ page, settings: { pageMaxTextWidth: false } })
    await turnScreen({ type: "landscapePrimary", angle: 90 })

    const margins = await readPageMarginSettings(page)

    await expect
      .poll(() => readSpaceAroundTextOfPageShown(page))
      .toEqual(growMarginsBy(margins, insetsWithNotchOnLeft))

    await emulateSafeAreaInsets(page, insetsWithNotchOnRight)
    await turnScreen({ type: "landscapeSecondary", angle: 270 })

    await expect
      .poll(() => readSpaceAroundTextOfPageShown(page))
      .toEqual(growMarginsBy(margins, insetsWithNotchOnRight))
  })
})

const marginsUnlikeOnEachSide = { top: 40, right: 56, bottom: 16, left: 8 }

for (const book of Object.keys(TEXT_DIRECTION_BOOKS) as TextDirectionBook[]) {
  test.describe(`Given a reflowable ${book} book with a different margin on each side`, () => {
    test("a later page of a chapter has its text at each of them", async ({
      page,
    }) => {
      await openBook(page, book)

      const { chapterIndex } = await goToLongChapter(page)

      expect(
        await (await getReader(page)).evaluate(
          (reader, chapterIndex) => ({
            isRTL: reader.context.isRTL(),
            isUsingVerticalWriting: Boolean(
              reader.spineItemsManager
                .get(chapterIndex)
                ?.isUsingVerticalWriting(),
            ),
          }),
          chapterIndex,
        ),
        `the reader reads the ${book} book as one`,
      ).toEqual({
        isRTL: book !== "ltr",
        isUsingVerticalWriting: book === "vertical-rl",
      })

      await updateSettings({
        page,
        settings: {
          pageMarginTop: marginsUnlikeOnEachSide.top,
          pageMarginRight: marginsUnlikeOnEachSide.right,
          pageMarginBottom: marginsUnlikeOnEachSide.bottom,
          pageMarginLeft: marginsUnlikeOnEachSide.left,
        },
      })
      await navigateToPageOfSpineItem({
        page,
        spineItemIndex: chapterIndex,
        pageIndex: 2,
      })

      await expect
        .poll(() => readSettledPagination(page))
        .toMatchObject({ spineItemIndex: chapterIndex, beginPageIndex: 2 })
      await expect
        .poll(() => readSpaceAroundTextOfPageShown(page))
        .toEqual(marginsUnlikeOnEachSide)
    })
  })
}
