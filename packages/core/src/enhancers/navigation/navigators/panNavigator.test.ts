import { describe, expect, it } from "vitest"
import {
  createPrePaginatedManifest,
  createTestReader,
  installReaderTestEnvironment,
  mountTestReader,
  settledOn,
} from "../../../tests/readerHarness.ts"

installReaderTestEnvironment()

describe("Given a reader panning its book", () => {
  it("opens the next book it loads at its target, the pan of the previous book over", async () => {
    const reader = createTestReader()
    const { panNavigator } = reader.navigation

    mountTestReader(reader)
    await settledOn(reader, 0)

    panNavigator.start({ x: 0, y: 0 })
    panNavigator.panMoveTo({ x: -50, y: 0 })

    reader.load(
      {
        manifest: createPrePaginatedManifest({
          pageSpreads: [undefined, undefined, undefined, undefined],
        }),
      },
      { target: { type: "spineItem", value: 2 } },
    )

    const isPanStartedAfterNextBook = panNavigator.value.isStarted

    // The gesture ends as the gestures enhancer ends it.
    if (panNavigator.value.isStarted) panNavigator.stop({ x: -60, y: 0 })

    const settled = await settledOn(reader)

    expect({
      isPanStartedAfterNextBook,
      spineItemIndex: settled.begin.spineItemIndex,
    }).toEqual({ isPanStartedAfterNextBook: false, spineItemIndex: 2 })
  })
})
