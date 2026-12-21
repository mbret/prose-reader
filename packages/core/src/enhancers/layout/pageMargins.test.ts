import { combineLatest, filter, firstValueFrom, timeout } from "rxjs"
import { afterEach, describe, expect, it, vi } from "vitest"
import {
  CSS_VAR_SAFE_AREA_INSET_BOTTOM,
  CSS_VAR_SAFE_AREA_INSET_LEFT,
  CSS_VAR_SAFE_AREA_INSET_RIGHT,
  CSS_VAR_SAFE_AREA_INSET_TOP,
} from "../../constants.ts"
import {
  createTestReader,
  installReaderTestEnvironment,
  mountTestReader,
  renderTextDocuments,
  requestLayoutByUnloadingItem,
} from "../../tests/readerHarness.ts"
import {
  createTestManifest,
  createTestManifestSpineItems,
} from "../../tests/utils.ts"
import type { PageMargins } from "./layoutEnhancer.ts"

installReaderTestEnvironment()

const createReaderOfReflowableAndFilledPages = (
  options: Parameters<typeof createTestReader>[0] = {},
) =>
  createTestReader({
    getRenderer: renderTextDocuments,
    pageMarginTop: 40,
    pageMarginRight: 30,
    pageMarginBottom: 20,
    pageMarginLeft: 10,
    manifest: createTestManifest({
      spineItems: createTestManifestSpineItems([
        { renditionLayout: `reflowable` },
        { renditionLayout: `pre-paginated` },
        { renditionLayout: `reflowable`, mediaType: `image/jpeg` },
      ]),
    }),
    ...options,
  })

type TestReader = ReturnType<typeof createReaderOfReflowableAndFilledPages>

const everyItemReady = (reader: TestReader) =>
  firstValueFrom(
    combineLatest(
      reader.book.spineItemsManager.items.map((item) => item.isReady$),
    ).pipe(
      filter((readiness) => readiness.every(Boolean)),
      timeout(2000),
    ),
  )

/**
 * The style the layout gave the body of the document of an item: its margins,
 * and the columns it flows in, one per page.
 */
const getLaidOutBodyStyle = (reader: TestReader, itemIndex: number) => {
  const frame = reader.book.spineItemsManager
    .get(itemIndex)
    ?.renderer.getDocumentFrame()
  const body = frame?.contentDocument?.body
  const frameWindow = frame?.contentWindow

  if (!body || !frameWindow) throw new Error(`item ${itemIndex} has no body`)

  const {
    marginTop,
    marginRight,
    marginBottom,
    marginLeft,
    width,
    height,
    columnWidth,
    columnGap,
  } = frameWindow.getComputedStyle(body)

  return {
    margins: {
      top: marginTop,
      right: marginRight,
      bottom: marginBottom,
      left: marginLeft,
    },
    columns: { width, height, columnWidth, columnGap },
  }
}

const NO_SAFE_AREA_INSETS = { top: 0, right: 0, bottom: 0, left: 0 }

const NO_PAGE_MARGINS = {
  ...NO_SAFE_AREA_INSETS,
  safeAreaInsets: NO_SAFE_AREA_INSETS,
}

/** Resolves once the layout that `act` asks for has completed. */
const layOutAfter = async (reader: TestReader, act: () => void) => {
  const nextLayout = firstValueFrom(reader.layout$.pipe(timeout(2000)))

  act()
  await nextLayout
}

const getReportedPageMargins = (reader: TestReader, itemIndex: number) => {
  const item = reader.book.spineItemsManager.get(itemIndex)

  if (!item) throw new Error(`the reader has no item ${itemIndex}`)

  return reader.getPageMargins(item)
}

describe("getPageMargins", () => {
  it("reports the margins the layout gives a reflowable document, and none for pages filled as they are", async () => {
    const reader = createReaderOfReflowableAndFilledPages()

    mountTestReader(reader)
    await everyItemReady(reader)

    expect({
      reflowable: getReportedPageMargins(reader, 0),
      reflowableLaidOut: getLaidOutBodyStyle(reader, 0),
      prePaginated: getReportedPageMargins(reader, 1),
      image: getReportedPageMargins(reader, 2),
    }).toEqual({
      reflowable: {
        top: 40,
        right: 30,
        bottom: 20,
        left: 10,
        safeAreaInsets: NO_SAFE_AREA_INSETS,
      },
      reflowableLaidOut: {
        margins: { top: `40px`, right: `30px`, bottom: `20px`, left: `10px` },
        // a page of 100 by 200: a column and the gap after it fill its width
        columns: {
          width: `60px`,
          height: `140px`,
          columnWidth: `60px`,
          columnGap: `40px`,
        },
      },
      prePaginated: NO_PAGE_MARGINS,
      image: NO_PAGE_MARGINS,
    })
  })

  it("follows a change of one side, and only on that side, as the layout does", async () => {
    const reader = createReaderOfReflowableAndFilledPages()

    mountTestReader(reader)
    await everyItemReady(reader)

    const nextLayout = firstValueFrom(reader.layout$.pipe(timeout(2000)))

    reader.settings.update({ pageMarginBottom: 56 })
    await nextLayout

    expect({
      reported: getReportedPageMargins(reader, 0),
      laidOut: getLaidOutBodyStyle(reader, 0).margins,
    }).toEqual({
      reported: {
        top: 40,
        right: 30,
        bottom: 56,
        left: 10,
        safeAreaInsets: NO_SAFE_AREA_INSETS,
      },
      laidOut: { top: `40px`, right: `30px`, bottom: `56px`, left: `10px` },
    })
  })
})

describe("getPageMargins between a change of a margin and its layout", () => {
  const marginsOfSettings = {
    top: 40,
    right: 30,
    bottom: 20,
    left: 10,
    safeAreaInsets: NO_SAFE_AREA_INSETS,
  }
  const marginsOfChange = { ...marginsOfSettings, left: 64 }

  it("keeps the margins that the text has until the layout for the change lays it out", async () => {
    const reader = createReaderOfReflowableAndFilledPages()

    mountTestReader(reader)
    await everyItemReady(reader)

    const nextLayout = firstValueFrom(reader.layout$.pipe(timeout(2000)))

    reader.settings.update({ pageMarginLeft: 64 })

    const marginsBeforeLayout = getReportedPageMargins(reader, 0)

    await nextLayout

    expect({
      beforeLayout: marginsBeforeLayout,
      afterLayout: getReportedPageMargins(reader, 0),
    }).toEqual({
      beforeLayout: marginsOfSettings,
      afterLayout: marginsOfChange,
    })
  })

  it("gives a hook of the layout the margins of that layout, given its inputs", async () => {
    const reader = createReaderOfReflowableAndFilledPages()

    mountTestReader(reader)
    await everyItemReady(reader)

    const item = reader.book.spineItemsManager.get(0)

    if (!item) throw new Error("the reader has no item 0")

    const marginsInHook: { ofLayout: PageMargins; ofItem: PageMargins }[] = []

    reader.hookManager.register(
      "item.onBeforeLayout",
      ({ spineItem, layoutInputs }) => {
        if (spineItem !== item) return

        marginsInHook.push({
          ofLayout: reader.getPageMargins(spineItem, layoutInputs),
          ofItem: reader.getPageMargins(spineItem),
        })
      },
    )

    await layOutAfter(reader, () =>
      reader.settings.update({ pageMarginLeft: 64 }),
    )

    expect(marginsInHook).toEqual([
      { ofLayout: marginsOfChange, ofItem: marginsOfSettings },
    ])
  })
})

describe("getPageMargins with the safe area insets that the app gives", () => {
  /** What a notch and the system bars cover, a different value on each side. */
  const safeAreaInsets = { top: 44, right: 20, bottom: 30, left: 6 }

  it("grows each margin of a reflowable page by the inset on its side, as the layout does", async () => {
    const reader = createReaderOfReflowableAndFilledPages({ safeAreaInsets })

    mountTestReader(reader)
    await everyItemReady(reader)

    expect({
      reflowable: getReportedPageMargins(reader, 0),
      laidOut: getLaidOutBodyStyle(reader, 0).margins,
      prePaginated: getReportedPageMargins(reader, 1),
    }).toEqual({
      reflowable: { top: 84, right: 50, bottom: 50, left: 16, safeAreaInsets },
      laidOut: { top: `84px`, right: `50px`, bottom: `50px`, left: `16px` },
      prePaginated: NO_PAGE_MARGINS,
    })
  })

  it("lays out again when the insets change, but not for equal ones, and false removes them", async () => {
    const reader = createReaderOfReflowableAndFilledPages()

    mountTestReader(reader)
    await everyItemReady(reader)
    await layOutAfter(reader, () => reader.settings.update({ safeAreaInsets }))

    const laidOutWithInsets = getLaidOutBodyStyle(reader, 0).margins

    reader.settings.update({ safeAreaInsets: { ...safeAreaInsets } })

    const isLayoutCurrentAfterEqualInsets = reader.book.spine.isLayoutCurrent()

    await layOutAfter(reader, () =>
      reader.settings.update({ safeAreaInsets: false }),
    )

    expect({
      laidOutWithInsets,
      isLayoutCurrentAfterEqualInsets,
      laidOutWithoutInsets: getLaidOutBodyStyle(reader, 0).margins,
      reportedWithoutInsets: getReportedPageMargins(reader, 0),
    }).toEqual({
      laidOutWithInsets: {
        top: `84px`,
        right: `50px`,
        bottom: `50px`,
        left: `16px`,
      },
      isLayoutCurrentAfterEqualInsets: true,
      laidOutWithoutInsets: {
        top: `40px`,
        right: `30px`,
        bottom: `20px`,
        left: `10px`,
      },
      reportedWithoutInsets: {
        top: 40,
        right: 30,
        bottom: 20,
        left: 10,
        safeAreaInsets: NO_SAFE_AREA_INSETS,
      },
    })
  })
})

/**
 * Has the screen report safe area insets to the reader, as a browser does when
 * it resolves the variables that the stylesheet sets with `env()`, and puts
 * the reader's element at `boxOfReader` in a window of the test's size.
 */
const emulateScreenWithSafeAreaInsets = (
  reader: TestReader,
  {
    insets,
    boxOfReader = {
      top: 0,
      right: window.innerWidth,
      bottom: window.innerHeight,
      left: 0,
    },
  }: {
    insets: { top: number; right: number; bottom: number; left: number }
    boxOfReader?: { top: number; right: number; bottom: number; left: number }
  },
) => {
  const { style } = reader.viewport.value.element

  style.setProperty(CSS_VAR_SAFE_AREA_INSET_TOP, `${insets.top}px`)
  style.setProperty(CSS_VAR_SAFE_AREA_INSET_RIGHT, `${insets.right}px`)
  style.setProperty(CSS_VAR_SAFE_AREA_INSET_BOTTOM, `${insets.bottom}px`)
  style.setProperty(CSS_VAR_SAFE_AREA_INSET_LEFT, `${insets.left}px`)

  const rootElement = reader.context.value.rootElement

  if (!rootElement) throw new Error("the reader is not mounted")

  vi.spyOn(rootElement, "getBoundingClientRect").mockReturnValue(
    DOMRect.fromRect({
      x: boxOfReader.left,
      y: boxOfReader.top,
      width: boxOfReader.right - boxOfReader.left,
      height: boxOfReader.bottom - boxOfReader.top,
    }),
  )
}

describe("getPageMargins with the safe area insets that the reader reads from the screen", () => {
  /** What a notch and the system bars cover, a different value on each side. */
  const insetsOfScreen = { top: 44, right: 20, bottom: 30, left: 6 }

  const mountReader = async (
    options: Parameters<typeof createTestReader>[0] = {},
  ) => {
    const reader = createReaderOfReflowableAndFilledPages(options)

    mountTestReader(reader)
    await everyItemReady(reader)

    return reader
  }

  it("keeps the margins of the current layout until the next one, which grows each margin of a reflowable page by the inset on its side", async () => {
    const reader = await mountReader()

    emulateScreenWithSafeAreaInsets(reader, { insets: insetsOfScreen })

    const marginsBeforeLayout = getReportedPageMargins(reader, 0)

    await layOutAfter(reader, () => reader.layout())

    expect({
      beforeLayout: marginsBeforeLayout,
      afterLayout: getReportedPageMargins(reader, 0),
      laidOut: getLaidOutBodyStyle(reader, 0).margins,
      prePaginated: getReportedPageMargins(reader, 1),
    }).toEqual({
      beforeLayout: {
        top: 40,
        right: 30,
        bottom: 20,
        left: 10,
        safeAreaInsets: NO_SAFE_AREA_INSETS,
      },
      afterLayout: {
        top: 84,
        right: 50,
        bottom: 50,
        left: 16,
        safeAreaInsets: insetsOfScreen,
      },
      laidOut: { top: `84px`, right: `50px`, bottom: `50px`, left: `16px` },
      prePaginated: NO_PAGE_MARGINS,
    })
  })

  it("reads the screen as each layout of the reader starts, not for a layout that the load of an item asks for", async () => {
    const reader = await mountReader()

    emulateScreenWithSafeAreaInsets(reader, { insets: insetsOfScreen })

    const getComputedStyle = vi.spyOn(window, "getComputedStyle")
    const readsOfScreen = () =>
      getComputedStyle.mock.calls.filter(
        ([element]) => element === reader.viewport.value.element,
      ).length

    await layOutAfter(reader, () => reader.layout())

    expect(readsOfScreen(), "the reads for the layout of the reader").toBe(1)

    await layOutAfter(reader, () => {
      void requestLayoutByUnloadingItem(reader, 0)
    })

    expect(readsOfScreen(), "the reads once an item laid out again").toBe(1)
  })

  it("counts only the part of an inset that reaches over the reader's element", async () => {
    const reader = await mountReader()

    emulateScreenWithSafeAreaInsets(reader, {
      insets: insetsOfScreen,
      // Below the top inset, 10px short of the bottom of the window, and
      // 30px short of its right edge.
      boxOfReader: {
        top: 60,
        right: window.innerWidth - 30,
        bottom: window.innerHeight - 10,
        left: 0,
      },
    })
    await layOutAfter(reader, () => reader.layout())

    expect(getReportedPageMargins(reader, 0).safeAreaInsets).toEqual({
      top: 0,
      right: 0,
      bottom: 20,
      left: 6,
    })
  })

  it("reads nothing from the screen with insets that the app gives, and reads it once the setting is auto", async () => {
    const reader = await mountReader({ safeAreaInsets: NO_SAFE_AREA_INSETS })

    emulateScreenWithSafeAreaInsets(reader, { insets: insetsOfScreen })

    const getComputedStyle = vi.spyOn(window, "getComputedStyle")

    await layOutAfter(reader, () => reader.layout())

    const hasReadScreen = getComputedStyle.mock.calls.some(
      ([element]) => element === reader.viewport.value.element,
    )

    await layOutAfter(reader, () =>
      reader.settings.update({ safeAreaInsets: `auto` }),
    )

    expect({
      hasReadScreen,
      auto: getReportedPageMargins(reader, 0).safeAreaInsets,
    }).toEqual({ hasReadScreen: false, auto: insetsOfScreen })
  })

  describe("when the screen turns without resizing, as from one landscape to the other", () => {
    /**
     * The screen orientation of the window, which happy-dom does not have, so
     * that a test can turn the screen. The reader listens to it from its
     * creation.
     */
    const installScreenOrientation = () => {
      const orientation = new EventTarget()

      Object.defineProperty(window.screen, "orientation", {
        configurable: true,
        value: orientation,
      })

      return orientation
    }

    afterEach(() => {
      Reflect.deleteProperty(window.screen, "orientation")
    })

    it("lays out again with the insets of the screen if they moved, and not if they stayed", async () => {
      const orientation = installScreenOrientation()
      const reader = await mountReader()

      emulateScreenWithSafeAreaInsets(reader, { insets: insetsOfScreen })
      await layOutAfter(reader, () => reader.layout())

      orientation.dispatchEvent(new Event("change"))

      const isLayoutCurrentAfterTurnWithSameInsets =
        reader.book.spine.isLayoutCurrent()
      const insetsOfTurnedScreen = { ...insetsOfScreen, right: 6, left: 20 }

      emulateScreenWithSafeAreaInsets(reader, { insets: insetsOfTurnedScreen })
      await layOutAfter(reader, () =>
        orientation.dispatchEvent(new Event("change")),
      )

      expect({
        isLayoutCurrentAfterTurnWithSameInsets,
        safeAreaInsets: getReportedPageMargins(reader, 0).safeAreaInsets,
      }).toEqual({
        isLayoutCurrentAfterTurnWithSameInsets: true,
        safeAreaInsets: insetsOfTurnedScreen,
      })
    })

    it("does not listen to the turn with insets that the app gives", async () => {
      const orientation = installScreenOrientation()
      const reader = await mountReader({ safeAreaInsets: NO_SAFE_AREA_INSETS })

      emulateScreenWithSafeAreaInsets(reader, { insets: insetsOfScreen })
      await layOutAfter(reader, () => reader.layout())
      orientation.dispatchEvent(new Event("change"))

      expect(reader.book.spine.isLayoutCurrent()).toBe(true)
    })
  })
})
