// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest"
import {
  createTestReader,
  installReaderTestEnvironment,
  mountTestReader,
  renderTextDocuments,
  settledOn,
} from "../../tests/readerHarness.ts"
import { selectionEnhancer } from "./selectionEnhancer.ts"

installReaderTestEnvironment()

describe("hasSelection$", () => {
  it("gives whether a selection is held to each new subscriber, then each change of it, and not each change of the selection", async () => {
    const reader = selectionEnhancer(createTestReader)({
      getRenderer: renderTextDocuments,
    })

    mountTestReader(reader)
    await settledOn(reader, 0)

    const loadedDocument = reader.spineItemsManager.get(0)?.loadedDocument
    const text = loadedDocument?.querySelector("p")?.firstChild
    const selection = loadedDocument?.getSelection()

    if (!text || !selection) throw new Error("no text to select")

    const onHasSelection = vi.fn<(hasSelection: boolean) => void>()
    const onSelection = vi.fn()
    reader.selection.hasSelection$.subscribe(onHasSelection)
    reader.selection.selection$.subscribe(onSelection)

    expect(onHasSelection.mock.calls).toEqual([[false]])

    selection.setBaseAndExtent(text, 0, text, 1)
    await vi.waitFor(() => expect(onSelection).toHaveBeenCalledTimes(2))
    selection.extend(text, 11)
    await vi.waitFor(() => expect(onSelection).toHaveBeenCalledTimes(3))

    expect(onHasSelection.mock.calls).toEqual([[false], [true]])

    const onHasSelectionOfLateSubscriber =
      vi.fn<(hasSelection: boolean) => void>()
    reader.selection.hasSelection$.subscribe(onHasSelectionOfLateSubscriber)

    expect(onHasSelectionOfLateSubscriber.mock.calls).toEqual([[true]])

    selection.removeAllRanges()
    await vi.waitFor(() =>
      expect(onHasSelection.mock.calls).toEqual([[false], [true], [false]]),
    )
  })
})
