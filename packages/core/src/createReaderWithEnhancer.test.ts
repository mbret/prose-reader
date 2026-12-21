import { describe, expect, it, vi } from "vitest"
import { createReaderWithEnhancers } from "./createReaderWithEnhancer.ts"
import {
  createFullTestReader,
  createPrePaginatedManifest,
  getTestContainer,
  holdItem,
  installReaderTestEnvironment,
  mountTestReader,
  TextDocumentRenderer,
} from "./tests/readerHarness.ts"
import { waitFor } from "./tests/utils.ts"

installReaderTestEnvironment()

describe("Given a reader with every core enhancer", () => {
  it("leaves the container it was mounted into as it found it once destroyed", () => {
    const container = getTestContainer()
    container.classList.add("app-container")
    container.style.color = "red"
    container.setAttribute("data-app", "")
    const containerBeforeMount = container.outerHTML
    const addEventListener = vi.spyOn(container, "addEventListener")
    const removeEventListener = vi.spyOn(container, "removeEventListener")
    const reader = createFullTestReader()

    // A consumer still subscribed when the reader is destroyed.
    reader.selection.lastSelectionOnPointerdown$.subscribe()

    mountTestReader(reader)
    reader.destroy()

    const addedListeners = addEventListener.mock.calls.map(
      ([type, listener]) => ({ type, listener }),
    )
    const removedListeners = removeEventListener.mock.calls.map(
      ([type, listener]) => ({ type, listener }),
    )

    expect(addedListeners).not.toEqual([])
    expect(removedListeners).toEqual(expect.arrayContaining(addedListeners))
    expect(container.outerHTML).toBe(containerBeforeMount)
  })
})

describe("Given a reader with every core enhancer, without a book", () => {
  it("shows the book it loads in reader.book, through every enhancer", () => {
    const reader = createReaderWithEnhancers({})
    const manifest = createPrePaginatedManifest()
    const bookBeforeLoad = reader.book

    reader.load({ manifest })

    expect({ bookBeforeLoad, manifest: reader.book?.manifest }).toEqual({
      bookBeforeLoad: undefined,
      manifest,
    })

    reader.destroy()
  })

  it("turns no page on a key pressed before a book, and turns one on a key pressed after", () => {
    const reader = createReaderWithEnhancers({})
    const pressArrowRight = () =>
      document.dispatchEvent(new KeyboardEvent("keyup", { key: "ArrowRight" }))

    mountTestReader(reader)
    pressArrowRight()
    reader.load({ manifest: createPrePaginatedManifest() })

    const { book } = reader

    if (!book) throw new Error("The reader shows no book")

    const navigate = vi.spyOn(book.navigator, "navigate")

    pressArrowRight()

    expect(navigate).toHaveBeenCalledOnce()

    reader.destroy()
  })
})

describe("Given a mounted reader with every core enhancer, that shows a book", () => {
  it("shows the next book it loads in reader.book, through every enhancer", () => {
    const reader = createReaderWithEnhancers({})
    const nextManifest = createPrePaginatedManifest({
      pageSpreads: [undefined],
    })

    mountTestReader(reader)
    reader.load({ manifest: createPrePaginatedManifest() })
    reader.load({ manifest: nextManifest })

    expect(reader.book?.manifest).toBe(nextManifest)

    reader.destroy()
  })

  it("loads no document of the previous book once the next one is loaded", async () => {
    // The first item of the previous book loads its document once released.
    const heldItem = holdItem("/page_0.jpg", TextDocumentRenderer)
    const reader = createReaderWithEnhancers({
      getRenderer: heldItem.getRenderer,
    })
    const previousManifest = createPrePaginatedManifest()
    const nextManifest = createPrePaginatedManifest()
    const documentLoads: string[] = []

    nextManifest.spineItems = nextManifest.spineItems.map((item) => ({
      ...item,
      id: `next-${item.id}`,
      href: `/next${item.href}`,
    }))
    reader.hookManager.register("item.onDocumentLoad", async ({ itemId }) => {
      documentLoads.push(itemId)
    })
    mountTestReader(reader)
    reader.load({ manifest: previousManifest })

    // longer than the spine items loader debounce: the held item is loading
    await waitFor(200)

    const loadsBeforeNextBook = documentLoads.length

    reader.load({ manifest: nextManifest })
    heldItem.release()

    // longer than the spine items loader debounce
    await waitFor(200)

    expect({
      loadsOfPreviousBook: documentLoads
        .slice(loadsBeforeNextBook)
        .filter((id) => !id.startsWith("next-")),
      loadsOfNextBook: documentLoads.length > loadsBeforeNextBook,
    }).toEqual({ loadsOfPreviousBook: [], loadsOfNextBook: true })

    reader.destroy()
  })
})
