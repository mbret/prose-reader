import { expect, type Locator, type Page } from "@playwright/test"
import {
  goToLongChapter,
  navigateToPageOfSpineItem,
  readChapterTitleOfBeginPage,
} from "../../utils"
import { readSettledPagination } from "../../utils/pagination"
import {
  emulateSafeAreaInsets,
  SAFE_AREA_INSETS_EMULATION_SKIP_REASON,
} from "../../utils/safeArea"
import { test } from "../../utils/test"
import { readTextColumnOfPageShown } from "../../utils/visibility"

const scenarioUrl =
  "http://localhost:3333/tests/safeArea/react-reader/index.html"

/** A phone, narrow enough for react-reader's dialogs to fill the screen. */
const windowSize = { width: 390, height: 844 }

/**
 * What a notch, the system bars and rounded corners cover at each edge. Each
 * edge has its own value, so a control kept clear of the wrong edge fails.
 */
const safeAreaInsets = { top: 48, right: 20, bottom: 34, left: 28 }

/**
 * Opens the scenario as a screen that reports `safeAreaInsets`, as a phone
 * does to a page that draws under its notch and its system bars.
 */
const openScenarioOnScreenWithNotch = async (
  page: Page,
  {
    isQuickMenuOpen,
    hasPageHeaderAndFooter = false,
  }: { isQuickMenuOpen: boolean; hasPageHeaderAndFooter?: boolean },
) => {
  const url = new URL(scenarioUrl)

  if (isQuickMenuOpen) url.searchParams.set("quickMenu", "open")
  if (hasPageHeaderAndFooter) url.searchParams.set("pageHeaderAndFooter", "on")

  await emulateSafeAreaInsets(page, safeAreaInsets)
  await page.setViewportSize(windowSize)
  await page.goto(url.href)
  await readSettledPagination(page)
}

/**
 * Waits for the animations that run in the page to end, so the boxes a spec
 * reads are where the elements rest. A spinner, which turns forever, is left
 * out.
 */
const waitForAnimationsOfPageToEnd = (page: Page) =>
  page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter(
          (animation) =>
            animation.effect?.getComputedTiming().iterations !==
            Number.POSITIVE_INFINITY,
        )
        .map((animation) => animation.finished.catch(() => undefined)),
    ),
  )

/**
 * How far an element reaches into what the safe area insets cover, at each
 * edge of the window: zero at every edge for an element kept clear of them.
 */
const readReachIntoSafeAreaInsets = async (locator: Locator) => {
  const box = await locator.boundingBox()

  if (!box) throw new Error("the element is not rendered")

  return {
    top: Math.max(0, safeAreaInsets.top - box.y),
    right: Math.max(
      0,
      box.x + box.width - (windowSize.width - safeAreaInsets.right),
    ),
    bottom: Math.max(
      0,
      box.y + box.height - (windowSize.height - safeAreaInsets.bottom),
    ),
    left: Math.max(0, safeAreaInsets.left - box.x),
  }
}

const expectClearOfSafeAreaInsets = async (
  locator: Locator,
  description: string,
) => {
  await expect(locator).toBeVisible()

  expect(
    await readReachIntoSafeAreaInsets(locator),
    `${description} stays clear of the notch and the system bars`,
  ).toEqual({ top: 0, right: 0, bottom: 0, left: 0 })
}

/**
 * Whether what the page shows at a point of the window belongs to the same
 * element as `locator`'s, or one of its ancestors: the background of the bar
 * or the dialog that holds it.
 */
const isPointOfWindowBehind = (
  locator: Locator,
  point: { x: number; y: number },
) =>
  locator.evaluate(
    (element, { x, y }) =>
      document.elementFromPoint(x, y)?.contains(element) ?? false,
    point,
  )

const getButton = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true })

test.describe("Given a phone whose notch and system bars cover the edges of the page, in react-reader", () => {
  test.skip(
    ({ browserName }) => browserName !== "chromium",
    SAFE_AREA_INSETS_EMULATION_SKIP_REASON,
  )

  test("the quick menu keeps its controls clear of them, and its bars reach the edges", async ({
    page,
  }) => {
    await openScenarioOnScreenWithNotch(page, { isQuickMenuOpen: true })

    const backButton = getButton(page, "Back")
    const moreToolsButton = getButton(page, "More tools")

    await expect(backButton).toBeVisible()
    await expect(moreToolsButton).toBeVisible()
    await waitForAnimationsOfPageToEnd(page)

    const bookTitle = page.getByText("Accessible EPUB 3", { exact: true })

    await expectClearOfSafeAreaInsets(bookTitle, "the title of the book")
    await expectClearOfSafeAreaInsets(backButton, "the Back button")
    await expectClearOfSafeAreaInsets(
      getButton(page, "More"),
      "the More button",
    )
    await expectClearOfSafeAreaInsets(
      getButton(page, "Previous chapter"),
      "the Previous chapter button",
    )
    await expectClearOfSafeAreaInsets(
      getButton(page, "Next chapter"),
      "the Next chapter button",
    )
    await expectClearOfSafeAreaInsets(
      getButton(page, "Table of contents"),
      "the first button of the tools",
    )
    await expectClearOfSafeAreaInsets(
      moreToolsButton,
      "the More tools button, the last of the tools",
    )

    expect(
      await isPointOfWindowBehind(backButton, {
        x: windowSize.width / 2,
        y: 1,
      }),
      "the top bar reaches the top edge",
    ).toBe(true)
    expect(
      await isPointOfWindowBehind(moreToolsButton, {
        x: windowSize.width / 2,
        y: windowSize.height - 1,
      }),
      "the bottom bar reaches the bottom edge",
    ).toBe(true)
  })

  test("the floating time and progress keep clear of them", async ({
    page,
  }) => {
    await openScenarioOnScreenWithNotch(page, { isQuickMenuOpen: false })

    await expectClearOfSafeAreaInsets(
      page.getByText(/^\d{1,2}:\d{2}( [AP]M)?$/),
      "the floating time",
    )
    await expectClearOfSafeAreaInsets(
      page.getByText(/^\d+ %$/),
      "the floating progress",
    )
  })

  test("the page header and footer keep clear of them, and of the text, which keeps clear of them too", async ({
    page,
  }) => {
    await openScenarioOnScreenWithNotch(page, {
      isQuickMenuOpen: false,
      hasPageHeaderAndFooter: true,
    })

    const { chapterIndex } = await goToLongChapter(page)

    await navigateToPageOfSpineItem({
      page,
      spineItemIndex: chapterIndex,
      pageIndex: 2,
    })

    expect(await readSettledPagination(page)).toMatchObject({
      spineItemIndex: chapterIndex,
      beginPageIndex: 2,
    })

    const header = page.getByText(await readChapterTitleOfBeginPage(page), {
      exact: true,
    })
    const footer = page.getByText(/^\d+ pages left in chapter · \d+% of book$/)

    await expectClearOfSafeAreaInsets(header, "the page header")
    await expectClearOfSafeAreaInsets(footer, "the page footer")

    const textBox = await readTextColumnOfPageShown(page)
    const headerBox = await header.boundingBox()
    const footerBox = await footer.boundingBox()

    if (!headerBox || !footerBox) throw new Error("a line has no box")

    expect({
      isHeaderAboveText: headerBox.y + headerBox.height <= textBox.top,
      isFooterBelowText: footerBox.y >= textBox.bottom,
      isTextBelowTopInset: textBox.top >= safeAreaInsets.top,
      isTextAboveBottomInset:
        textBox.bottom <= windowSize.height - safeAreaInsets.bottom,
    }).toEqual({
      isHeaderAboveText: true,
      isFooterBelowText: true,
      isTextBelowTopInset: true,
      isTextAboveBottomInset: true,
    })
  })

  test("a dialog that fills the screen keeps its content clear of them, and reaches the edges", async ({
    page,
  }) => {
    await openScenarioOnScreenWithNotch(page, { isQuickMenuOpen: true })
    await getButton(page, "Table of contents").click()

    const dialog = page.getByRole("dialog")
    const cancelButton = dialog.getByRole("button", {
      name: "Cancel",
      exact: true,
    })

    await expect(cancelButton).toBeVisible()
    await waitForAnimationsOfPageToEnd(page)

    await expectClearOfSafeAreaInsets(
      dialog.getByRole("heading", { name: "Table of contents" }),
      "the title of the dialog",
    )
    await expectClearOfSafeAreaInsets(
      dialog.getByRole("button", { name: "Close", exact: true }),
      "the Close button",
    )
    await expectClearOfSafeAreaInsets(cancelButton, "the Cancel button")

    expect(
      await isPointOfWindowBehind(cancelButton, {
        x: windowSize.width / 2,
        y: 1,
      }),
      "the dialog reaches the top edge",
    ).toBe(true)
    expect(
      await isPointOfWindowBehind(cancelButton, {
        x: windowSize.width / 2,
        y: windowSize.height - 1,
      }),
      "the dialog reaches the bottom edge",
    ).toBe(true)
  })
})
