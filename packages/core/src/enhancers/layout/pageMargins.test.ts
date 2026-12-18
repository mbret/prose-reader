import { combineLatest, filter, firstValueFrom, timeout } from "rxjs"
import { describe, expect, it, vi } from "vitest"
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
} from "../../tests/readerHarness.ts"
import {
  createTestManifest,
  createTestManifestSpineItems,
} from "../../tests/utils.ts"

installReaderTestEnvironment()

const createReaderOfReflowableAndFilledPages = () =>
  createTestReader({
    getRenderer: renderTextDocuments,
    pageHorizontalMargin: 30,
    pageVerticalMargin: 40,
    manifest: createTestManifest({
      spineItems: createTestManifestSpineItems([
        { renditionLayout: `reflowable` },
        { renditionLayout: `pre-paginated` },
        { renditionLayout: `reflowable`, mediaType: `image/jpeg` },
      ]),
    }),
  })

type TestReader = ReturnType<typeof createReaderOfReflowableAndFilledPages>

const everyItemReady = (reader: TestReader) =>
  firstValueFrom(
    combineLatest(
      reader.spineItemsManager.items.map((item) => item.isReady$),
    ).pipe(
      filter((readiness) => readiness.every(Boolean)),
      timeout(2000),
    ),
  )

/** The margins the layout gave the body of the document of an item. */
const getLaidOutBodyMargins = (reader: TestReader, itemIndex: number) => {
  const frame = reader.spineItemsManager
    .get(itemIndex)
    ?.renderer.getDocumentFrame()
  const body = frame?.contentDocument?.body
  const frameWindow = frame?.contentWindow

  if (!body || !frameWindow) throw new Error(`item ${itemIndex} has no body`)

  const { marginTop, marginRight, marginBottom, marginLeft } =
    frameWindow.getComputedStyle(body)

  return {
    top: marginTop,
    right: marginRight,
    bottom: marginBottom,
    left: marginLeft,
  }
}

const NO_SAFE_AREA_INSETS = { top: 0, right: 0, bottom: 0, left: 0 }

/**
 * Has the screen report safe area insets to the reader, as a browser does
 * when it resolves the variables the stylesheet sets with `env()`, and puts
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

const layOutAgain = async (reader: TestReader) => {
  const nextLayout = firstValueFrom(reader.layout$.pipe(timeout(2000)))

  reader.layout()
  await nextLayout
}

const getReportedPageMargins = (reader: TestReader, itemIndex: number) => {
  const item = reader.spineItemsManager.get(itemIndex)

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
      reflowableLaidOut: getLaidOutBodyMargins(reader, 0),
      prePaginated: getReportedPageMargins(reader, 1),
      image: getReportedPageMargins(reader, 2),
    }).toEqual({
      reflowable: {
        top: 40,
        right: 30,
        bottom: 40,
        left: 30,
        safeAreaInsets: NO_SAFE_AREA_INSETS,
      },
      reflowableLaidOut: {
        top: `40px`,
        right: `30px`,
        bottom: `40px`,
        left: `30px`,
      },
      prePaginated: {
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
        safeAreaInsets: NO_SAFE_AREA_INSETS,
      },
      image: {
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
        safeAreaInsets: NO_SAFE_AREA_INSETS,
      },
    })
  })

  it("follows the margin settings, as the layout does", async () => {
    const reader = createReaderOfReflowableAndFilledPages()

    mountTestReader(reader)
    await everyItemReady(reader)

    const nextLayout = firstValueFrom(reader.layout$.pipe(timeout(2000)))

    reader.settings.update({ pageHorizontalMargin: 12, pageVerticalMargin: 56 })
    await nextLayout

    expect({
      reported: getReportedPageMargins(reader, 0),
      laidOut: getLaidOutBodyMargins(reader, 0),
    }).toEqual({
      reported: {
        top: 56,
        right: 12,
        bottom: 56,
        left: 12,
        safeAreaInsets: NO_SAFE_AREA_INSETS,
      },
      laidOut: { top: `56px`, right: `12px`, bottom: `56px`, left: `12px` },
    })
  })
})

describe("getPageMargins on a screen whose edges something covers", () => {
  it("keeps the margins of the current layout until the next one, which grows those of reflowable pages by the insets, the left and right ones by the larger side inset", async () => {
    const reader = createReaderOfReflowableAndFilledPages()

    mountTestReader(reader)
    await everyItemReady(reader)

    emulateScreenWithSafeAreaInsets(reader, {
      insets: { top: 44, right: 20, bottom: 30, left: 6 },
    })

    expect(
      getReportedPageMargins(reader, 0),
      "the insets wait for a layout",
    ).toEqual({
      top: 40,
      right: 30,
      bottom: 40,
      left: 30,
      safeAreaInsets: NO_SAFE_AREA_INSETS,
    })

    await layOutAgain(reader)

    expect({
      reflowable: getReportedPageMargins(reader, 0),
      reflowableLaidOut: getLaidOutBodyMargins(reader, 0),
      prePaginated: getReportedPageMargins(reader, 1),
    }).toEqual({
      reflowable: {
        top: 84,
        right: 50,
        bottom: 70,
        left: 50,
        safeAreaInsets: { top: 44, right: 20, bottom: 30, left: 20 },
      },
      reflowableLaidOut: {
        top: `84px`,
        right: `50px`,
        bottom: `70px`,
        left: `50px`,
      },
      prePaginated: {
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
        safeAreaInsets: NO_SAFE_AREA_INSETS,
      },
    })
  })

  it("counts only the part of an inset that reaches over the reader's element", async () => {
    const reader = createReaderOfReflowableAndFilledPages()

    mountTestReader(reader)
    await everyItemReady(reader)

    // Below a header of the app, and 10 pixels short of the bottom edge.
    emulateScreenWithSafeAreaInsets(reader, {
      insets: { top: 44, right: 0, bottom: 30, left: 0 },
      boxOfReader: {
        top: 60,
        right: window.innerWidth,
        bottom: window.innerHeight - 10,
        left: 0,
      },
    })
    await layOutAgain(reader)

    expect(getReportedPageMargins(reader, 0).safeAreaInsets).toEqual({
      top: 0,
      right: 0,
      bottom: 20,
      left: 0,
    })
  })

  it("keeps the margins to the settings while pageMarginsIncludeSafeArea is off, and lays out again when it changes", async () => {
    const reader = createReaderOfReflowableAndFilledPages()

    mountTestReader(reader)
    await everyItemReady(reader)

    emulateScreenWithSafeAreaInsets(reader, {
      insets: { top: 44, right: 0, bottom: 30, left: 0 },
    })

    const layoutAfterTurningOff = firstValueFrom(
      reader.layout$.pipe(timeout(2000)),
    )

    reader.settings.update({ pageMarginsIncludeSafeArea: false })
    await layoutAfterTurningOff

    expect({
      reported: getReportedPageMargins(reader, 0),
      laidOut: getLaidOutBodyMargins(reader, 0),
    }).toEqual({
      reported: {
        top: 40,
        right: 30,
        bottom: 40,
        left: 30,
        safeAreaInsets: NO_SAFE_AREA_INSETS,
      },
      laidOut: { top: `40px`, right: `30px`, bottom: `40px`, left: `30px` },
    })

    const layoutAfterTurningOn = firstValueFrom(
      reader.layout$.pipe(timeout(2000)),
    )

    reader.settings.update({ pageMarginsIncludeSafeArea: true })
    await layoutAfterTurningOn

    expect(getLaidOutBodyMargins(reader, 0)).toEqual({
      top: `84px`,
      right: `30px`,
      bottom: `70px`,
      left: `30px`,
    })
  })
})
