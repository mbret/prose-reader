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

  const { marginTop, marginLeft } = frameWindow.getComputedStyle(body)

  return { vertical: marginTop, horizontal: marginLeft }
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
      reflowable: { vertical: 40, horizontal: 30 },
      reflowableLaidOut: { vertical: `40px`, horizontal: `30px` },
      prePaginated: { vertical: 0, horizontal: 0 },
      image: { vertical: 0, horizontal: 0 },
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
      reported: { vertical: 56, horizontal: 12 },
      laidOut: { vertical: `56px`, horizontal: `12px` },
    })
  })
})
