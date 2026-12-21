// @vitest-environment jsdom
import { firstValueFrom } from "rxjs"
import { describe, expect, it } from "vitest"
import {
  createTestReader,
  installReaderTestEnvironment,
  mountTestReader,
  setTestViewport,
  settledOn,
} from "../tests/readerHarness.ts"

installReaderTestEnvironment()

/**
 * Two pre-paginated items, laid out one page each in a portrait viewport 100
 * wide. The viewport then turns landscape, 400 wide, which makes a spread of
 * pages 200 wide, and a layout of the reader is requested. That layout
 * measures the viewport when it starts and moves the items only once it
 * completes: until then, the items are still 100 wide, side by side.
 */
const createReaderWaitingOnLandscapeLayout = async () => {
  const reader = createTestReader()

  mountTestReader(reader)
  await settledOn(reader, 0)

  setTestViewport({ width: 400, height: 200 })
  reader.layout()

  // The new viewport is measured, and the items are where they were.
  expect(reader.book.spine.hasNewViewportSizeSinceLayout()).toBe(false)
  expect(reader.book.spine.layoutInputs.isSpread).toBe(false)
  expect(reader.book.spine.isLayoutCurrent()).toBe(false)
  expect(reader.book.spine.getSpineItemSpineLayoutInfo(1).left).toBe(100)

  return reader
}

describe("Given a layout of the reader that waits after it measured a new viewport", () => {
  it("goes to an item where the laid out items place it", async () => {
    const reader = await createReaderWaitingOnLandscapeLayout()

    reader.navigation.goToSpineItem({ indexOrId: 1, animation: false })

    const navigation = await firstValueFrom(reader.navigation.navigation$)

    expect(navigation.position).toMatchObject({ x: 100, y: 0 })
  })

  it("turns by a page of the laid out items", async () => {
    const reader = await createReaderWaitingOnLandscapeLayout()

    reader.navigation.turnRight()

    const navigation = await firstValueFrom(reader.navigation.navigation$)

    expect(navigation.position).toMatchObject({ x: 100, y: 0 })
  })
})
