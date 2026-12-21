import { combineLatest, filter, firstValueFrom, timeout } from "rxjs"
import { describe, expect, it } from "vitest"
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
      reflowable: { top: 40, right: 30, bottom: 20, left: 10 },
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
      prePaginated: { top: 0, right: 0, bottom: 0, left: 0 },
      image: { top: 0, right: 0, bottom: 0, left: 0 },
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
      reported: { top: 40, right: 30, bottom: 56, left: 10 },
      laidOut: { top: `40px`, right: `30px`, bottom: `56px`, left: `10px` },
    })
  })
})
