// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest"
import {
  createTestReader,
  holdItemDocumentLoadHooks,
  installReaderTestEnvironment,
  mountTestReader,
  renderTextDocuments,
  settledOn,
} from "../tests/readerHarness.ts"

installReaderTestEnvironment()

const cfiNamingText = "epubcfi(/6/4[1]!/4/2/1:2)"
const text = "A paragraph of text."

describe("resolveCfi", () => {
  it("resolves a cfi that cannot be read to no node, in no spine item", async () => {
    const reader = createTestReader({ getRenderer: renderTextDocuments })

    mountTestReader(reader)
    await settledOn(reader, 0)

    const unreadableCfi = reader.book.cfi.parseCfi("not a cfi")

    expect(unreadableCfi).toBeUndefined()
    expect(reader.book.cfi.resolveCfi(unreadableCfi)).toEqual({
      node: null,
    })
  })

  it("reads a cfi through the cfi.beforeResolve hooks, and finds the spine item of that read", async () => {
    const reader = createTestReader({ getRenderer: renderTextDocuments })
    const cfiOfTheHook = "the start of the second item"

    reader.hookManager.register("cfi.beforeResolve", ({ cfi }) =>
      cfi === cfiOfTheHook ? "epubcfi(/6/4[1]!)" : undefined,
    )
    mountTestReader(reader)
    await settledOn(reader, 0)

    const parsedCfi = reader.book.cfi.parseCfi(cfiOfTheHook)

    expect({
      parsedCfi: parsedCfi && {
        itemIndex: parsedCfi.itemIndex,
        isRootCfi: parsedCfi.isRootCfi,
      },
      resolvedSpineItem: reader.book.cfi.resolveCfi(parsedCfi).spineItem?.index,
    }).toEqual({
      parsedCfi: { itemIndex: 1, isRootCfi: true },
      resolvedSpineItem: 1,
    })
  })

  it("resolves into its item's loaded document only, not into the one its frame holds while the item loads or unloads", async () => {
    // Item 1 loads only once the reader goes there, and leaves once it goes
    // back.
    const reader = createTestReader({
      getRenderer: renderTextDocuments,
      numberOfAdjacentSpineItemToPreLoad: 0,
    })
    const documentLoadHooks = holdItemDocumentLoadHooks(reader, "1")

    mountTestReader(reader)
    await settledOn(reader, 0)

    const item = reader.book.spineItemsManager.get(1)

    if (!item) throw new Error("item 1 is missing")

    const getFrameText = () =>
      item.renderer.getDocumentFrame()?.contentDocument?.body.textContent ??
      undefined
    const getResolvedText = () =>
      reader.book.cfi.resolveCfi(reader.book.cfi.parseCfi(cfiNamingText)).node
        ?.textContent ?? undefined

    reader.navigation.goToSpineItem({ indexOrId: 1, animation: false })
    await vi.waitFor(() => expect(getFrameText()).toBe(text))

    expect(item.value.loadStatus).toBe("loading")
    expect(getResolvedText()).toBeUndefined()

    documentLoadHooks.release()
    await settledOn(reader, 1)

    expect(getResolvedText()).toBe(text)

    const resolvedWhileReleased: {
      frameText: string | undefined
      resolvedText: string | undefined
    }[] = []

    reader.hookManager.register("item.onDocumentUnload", ({ itemId }) => {
      if (itemId !== "1") return

      resolvedWhileReleased.push({
        frameText: getFrameText(),
        resolvedText: getResolvedText(),
      })
    })

    reader.navigation.goToSpineItem({ indexOrId: 0, animation: false })
    await vi.waitFor(() => expect(item.value.loadStatus).toBe("idle"))

    expect(resolvedWhileReleased).toEqual([
      { frameText: text, resolvedText: undefined },
    ])
  })

  it("gives the place in an image that the cfi names, which a cfi made of it names again", async () => {
    const reader = createTestReader({ getRenderer: renderTextDocuments })
    const cfiInImage = "epubcfi(/6/2[0]!/4/2@12.5:36.125)"

    mountTestReader(reader)
    await settledOn(reader, 0)

    const spineItem = reader.book.spineItemsManager.get(0)
    const body = spineItem?.loadedDocument?.body

    if (!spineItem || !body) throw new Error("the first item has no document")

    body.innerHTML = `<img />`

    const { node, spatial } = reader.book.cfi.resolveCfi(
      reader.book.cfi.parseCfi(cfiInImage),
    )

    expect({ node, spatial }).toEqual({
      node: body.querySelector("img"),
      spatial: [12.5, 36.125],
    })
    expect(
      node &&
        reader.book.cfi.generateCfiForSpineItemPage({
          spineItem: spineItem.item,
          pageNode: { node, spatial },
        }),
    ).toBe(cfiInImage)
  })
})
