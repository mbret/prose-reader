import { describe, expect, it } from "vitest"
import {
  createPrePaginatedManifest,
  createZoomableTestReader,
  installReaderTestEnvironment,
  mountTestReader,
  settledOn,
  stubElementScrolling,
} from "../../tests/readerHarness.ts"

installReaderTestEnvironment()

describe("Given a reader zoomed into a book", () => {
  it("shows the next book it loads unzoomed", () => {
    const reader = createZoomableTestReader()

    mountTestReader(reader)
    reader.zoom.enter({ scale: 2 })

    const zoomBeforeNextBook = reader.zoom.state.isZooming

    reader.load({ manifest: createPrePaginatedManifest() })

    expect({
      zoomBeforeNextBook,
      zoomAfterNextBook: reader.zoom.state.isZooming,
      viewportTransform: reader.viewport.value.element.style.transform,
    }).toEqual({
      zoomBeforeNextBook: true,
      zoomAfterNextBook: false,
      viewportTransform: "",
    })
  })
})

describe.each([
  ["zoomed", true],
  ["unzoomed", false],
])("Given a scrolling reader %s into a book", (_, isZoomed) => {
  it("opens the next book it loads at its target", async () => {
    stubElementScrolling()
    const reader = createZoomableTestReader({ pageTurnMode: "scrollable" })

    mountTestReader(reader)
    await settledOn(reader, 0)

    if (isZoomed) reader.zoom.enter({ scale: 2 })

    reader.load(
      {
        manifest: createPrePaginatedManifest({
          pageSpreads: [undefined, undefined, undefined, undefined],
        }),
      },
      { target: { type: "spineItem", value: 2 } },
    )

    const settled = await settledOn(reader)

    expect(settled.begin.spineItemIndex).toBe(2)
  })
})
