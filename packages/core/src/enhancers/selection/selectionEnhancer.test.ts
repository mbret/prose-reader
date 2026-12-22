// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest"
import {
  createPrePaginatedManifest,
  createTestReader,
  installReaderTestEnvironment,
  mountTestReader,
  renderTextDocuments,
  settledOn,
} from "../../tests/readerHarness.ts"
import { selectionEnhancer } from "./selectionEnhancer.ts"

installReaderTestEnvironment()

/** The items at the position and next to it are loaded, the others are not. */
const createReaderOfThreeTextItems = async () => {
  const reader = selectionEnhancer(createTestReader)({
    getRenderer: renderTextDocuments,
    manifest: createPrePaginatedManifest({
      pageSpreads: [undefined, undefined, undefined],
    }),
    numberOfAdjacentSpineItemToPreLoad: 1,
  })
  const onSelectionEnd = vi.fn()

  reader.selection.selectionEnd$.subscribe(onSelectionEnd)

  mountTestReader(reader)
  await settledOn(reader, 0)

  const getSpineItem = (itemIndex: number) => {
    const spineItem = reader.spineItemsManager.get(itemIndex)

    if (!spineItem) throw new Error(`item ${itemIndex} is missing`)

    return spineItem
  }

  const selectTextOfItem = async (itemIndex: number) => {
    const spineItem = getSpineItem(itemIndex)

    await vi.waitFor(() => expect(spineItem.value.loadStatus).toBe("loaded"))

    const body = spineItem.loadedDocument?.body

    if (!body) throw new Error(`item ${itemIndex} has no document`)

    body.ownerDocument.getSelection()?.selectAllChildren(body)

    await vi.waitFor(() =>
      expect(reader.selection.getSelection()?.itemIndex).toBe(itemIndex),
    )
  }

  const readOnUntilFirstItemUnloads = async () => {
    reader.navigation.goToSpineItem({ indexOrId: 2, animation: false })

    await vi.waitFor(() =>
      expect(getSpineItem(0).value.loadStatus).toBe("idle"),
    )
  }

  return {
    reader,
    onSelectionEnd,
    selectTextOfItem,
    readOnUntilFirstItemUnloads,
  }
}

describe("selectionEnhancer", () => {
  it("keeps the last selection when an item selected before it unloads", async () => {
    const {
      reader,
      onSelectionEnd,
      selectTextOfItem,
      readOnUntilFirstItemUnloads,
    } = await createReaderOfThreeTextItems()

    await selectTextOfItem(0)
    await selectTextOfItem(1)

    const lastSelection = reader.selection.getSelection()

    await readOnUntilFirstItemUnloads()

    expect(reader.selection.getSelection()).toBe(lastSelection)
    expect(onSelectionEnd).not.toHaveBeenCalled()
  })

  it("ends the selection when its own item unloads, even if an item selected before it is still loaded", async () => {
    const {
      reader,
      onSelectionEnd,
      selectTextOfItem,
      readOnUntilFirstItemUnloads,
    } = await createReaderOfThreeTextItems()

    await selectTextOfItem(1)
    await selectTextOfItem(0)

    await readOnUntilFirstItemUnloads()

    expect(reader.selection.getSelection()).toBeUndefined()
    expect(onSelectionEnd).toHaveBeenCalledOnce()
  })
})
