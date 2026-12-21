import { describe, expect, it } from "vitest"
import {
  createPrePaginatedManifest,
  createZoomableTestReader,
  installReaderTestEnvironment,
  mountTestReader,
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
