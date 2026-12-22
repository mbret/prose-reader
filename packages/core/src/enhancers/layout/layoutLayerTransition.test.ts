import { filter, firstValueFrom, timeout } from "rxjs"
import { describe, expect, it, vi } from "vitest"
import {
  createTestReader,
  holdItemDocumentLoadHooks,
  installReaderTestEnvironment,
  mountTestReader,
  renderTextDocuments,
} from "../../tests/readerHarness.ts"

installReaderTestEnvironment()

describe("layoutLayerTransition", () => {
  it.each([true, false])(
    "keeps a document hidden until it is ready with the fade set to %s",
    async (layoutLayerTransition) => {
      const reader = createTestReader({
        getRenderer: renderTextDocuments,
        layoutLayerTransition,
      })
      const [firstItem] = reader.spineItemsManager.items

      if (!firstItem) throw new Error(`the reader has no item`)

      const loading = holdItemDocumentLoadHooks(reader, firstItem.item.id)
      mountTestReader(reader)

      const opacity = () => firstItem.renderer.documentContainer?.style.opacity
      await vi.waitFor(() => expect(opacity()).toBe("0"))
      expect(firstItem.value.isReady).toBe(false)

      loading.release()
      await firstValueFrom(
        firstItem.isReady$.pipe(filter(Boolean), timeout(2000)),
      )
      expect(opacity()).toBe("1")
    },
  )
})
