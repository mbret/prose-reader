import { describe, expect, it, vi } from "vitest"
import { createReaderWithEnhancers } from "./createReaderWithEnhancer.ts"
import {
  createFullTestReader,
  createPrePaginatedManifest,
  getTestContainer,
  installReaderTestEnvironment,
  mountTestReader,
} from "./tests/readerHarness.ts"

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
