// @vitest-environment jsdom
import { of } from "rxjs"
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest"
import {
  HTML_ATTRIBUTE_DATA_READER_ID,
  HTML_PREFIX,
  HTML_PREFIX_SCROLL_NAVIGATOR,
  HTML_STYLE_PREFIX,
} from "./constants.ts"
import { createReader, type Reader } from "./reader.ts"
import { createTestManifest, waitFor } from "./tests/utils.ts"

window.__PROSE_READER_DEBUG = false

const CONTAINER_CLASS = `${HTML_PREFIX}-reader`
const CONTAINER_ATTRIBUTE = `data-prose-reader-container`

const MANIFEST = createTestManifest({
  filename: "",
  renditionLayout: "pre-paginated",
  renditionSpread: "auto",
  spineItems: [
    {
      href: "/chapter_1/page_1.jpg",
      containerUri: "chapter_1/page_1.jpg",
      id: "1",
      pageSpreadLeft: true,
      pageSpreadRight: true,
      progressionWeight: 0,
      renditionLayout: "pre-paginated",
      index: 0,
    },
  ],
  title: "",
})

const BOOK = {
  getResource: () => of(new Response("", { status: 200 })),
  manifest: MANIFEST,
}

/** A reader that shows the book of the test. */
const createTestReader = () => {
  const reader = createReader({})

  reader.load(BOOK)

  return reader
}

/** The book a reader shows, which a test expects it to show. */
const bookOf = (reader: Reader) => {
  const { book } = reader

  if (!book) throw new Error("The reader shows no book")

  return book
}

beforeAll(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  // jsdom lays nothing out, and the reader lays out and loads spine items
  // only while its viewport has a size: every element gets the one a shown
  // container gives it.
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(100)
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(100)
})

afterAll(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

let container: HTMLElement

beforeEach(() => {
  container = document.createElement("div")
  container.id = "test-container"
  document.body.appendChild(container)
})

afterEach(() => {
  container.remove()
})

describe("Given a reader which is not mounted", () => {
  /**
   * Spine items exist once the book is loaded but rendering only starts at
   * mount: containers are still detached and users may register hooks
   * between `load()` and `mount()`.
   */
  it("does not load any spine item", async () => {
    const reader = createTestReader()

    const loadSpies = bookOf(reader).spineItemsManager.items.map((item) =>
      vi.spyOn(item.renderer, "load"),
    )

    // longer than the spine items loader debounce
    await waitFor(200)

    expect(loadSpies.map((spy) => spy.mock.calls.length)).toEqual([0])

    reader.destroy()
  })
})

describe("Given a mounted reader", () => {
  it("loads visible spine items", async () => {
    const reader = createTestReader()

    const loadSpy = vi.spyOn(
      // biome-ignore lint/style/noNonNullAssertion: manifest has one item
      bookOf(reader).spineItemsManager.items[0]!.renderer,
      "load",
    )

    reader.mount(container)

    // longer than the spine items loader debounce
    await waitFor(200)

    expect(loadSpy).toHaveBeenCalled()

    reader.destroy()
  })

  it("appends a single reader-owned subtree under the container", () => {
    const reader = createTestReader()

    reader.mount(container)

    expect(container.children).toHaveLength(1)
    expect(
      container.querySelector(`[data-${HTML_PREFIX_SCROLL_NAVIGATOR}]`)
        ?.parentElement,
    ).toBe(container)

    reader.destroy()
  })

  describe("when it is destroyed", () => {
    it("removes the reader-owned subtree and reverts the container", () => {
      const reader = createTestReader()

      reader.mount(container)
      reader.destroy()

      expect(container.children).toHaveLength(0)
      expect(container.classList.contains(CONTAINER_CLASS)).toBe(false)
      expect(container.hasAttribute(HTML_ATTRIBUTE_DATA_READER_ID)).toBe(false)
      expect(container.hasAttribute(CONTAINER_ATTRIBUTE)).toBe(false)
    })
  })

  describe("when another reader is mounted into the same container after destroy", () => {
    it("does not leave a stale subtree behind (React StrictMode / RN re-mount)", () => {
      const first = createTestReader()
      first.mount(container)
      first.destroy()

      const second = createTestReader()
      second.mount(container)

      expect(container.children).toHaveLength(1)

      second.destroy()
    })
  })
})

describe("Given a reader mounted into a foreign document", () => {
  it("builds its subtree and stylesheet in the mount document, not the global one", () => {
    const foreignDocument = document.implementation.createHTMLDocument()
    const foreignContainer = foreignDocument.createElement("div")
    foreignDocument.body.appendChild(foreignContainer)

    const reader = createReader({ ownerDocument: foreignDocument })

    reader.load(BOOK)
    const stylesId = `${HTML_STYLE_PREFIX}-core-${reader.id}`

    reader.mount(foreignContainer)

    // the stylesheet is injected into the mount document only
    expect(foreignDocument.getElementById(stylesId)).not.toBeNull()
    expect(document.getElementById(stylesId)).toBeNull()

    // the whole reader-owned subtree lives in the mount document
    const scrollNavigator = foreignContainer.querySelector(
      `[data-${HTML_PREFIX_SCROLL_NAVIGATOR}]`,
    )
    expect(scrollNavigator?.ownerDocument).toBe(foreignDocument)
    expect(reader.viewport.value.element.ownerDocument).toBe(foreignDocument)
    expect(bookOf(reader).spine.value.element?.ownerDocument).toBe(
      foreignDocument,
    )
    expect(
      bookOf(reader).spineItemsManager.items[0]?.element.ownerDocument,
    ).toBe(foreignDocument)

    reader.destroy()

    // and it is removed from the mount document on destroy
    expect(foreignDocument.getElementById(stylesId)).toBeNull()
  })

  it("throws when the container does not belong to the reader's document", () => {
    const foreignDocument = document.implementation.createHTMLDocument()
    const reader = createTestReader()

    expect(() =>
      reader.mount(foreignDocument.createElement("div")),
    ).toThrowError(/must belong to the reader's document/)

    reader.destroy()
  })
})

describe("Given a destroyed reader", () => {
  it("replays the destroy to a subscriber that comes after it", () => {
    const reader = createTestReader()
    const onDestroy = vi.fn()

    reader.destroy()
    reader.$.destroy$.subscribe({ next: onDestroy })

    expect(onDestroy).toHaveBeenCalledOnce()
  })
})

describe("Given a reader that shows a book", () => {
  it("gives the book it shows to a subscriber of book$ at once", () => {
    const reader = createTestReader()
    const books: unknown[] = []

    reader.book$.subscribe((book) => books.push(book))

    expect(books).toEqual([reader.book])
    expect(bookOf(reader).manifest).toBe(MANIFEST)

    reader.destroy()
  })

  it("completes book$ when it is destroyed", () => {
    const reader = createTestReader()
    const onComplete = vi.fn()

    reader.book$.subscribe({ complete: onComplete })
    reader.destroy()

    expect(onComplete).toHaveBeenCalledOnce()
  })
})

describe("Given a reader without a book", () => {
  it("has no book, and gives one to book$ only once it loads one", () => {
    const reader = createReader({})
    const books: unknown[] = []

    reader.book$.subscribe((book) => books.push(book))

    const bookBeforeLoad = reader.book
    const booksBeforeLoad = [...books]

    reader.load(BOOK)

    expect({
      bookBeforeLoad,
      booksBeforeLoad,
      books,
      manifest: reader.book?.manifest,
    }).toEqual({
      bookBeforeLoad: undefined,
      booksBeforeLoad: [],
      books: [reader.book],
      manifest: MANIFEST,
    })

    reader.destroy()
  })

  it("loads the visible spine items of a book it loads once mounted", async () => {
    const reader = createReader({})

    reader.mount(container)
    reader.load(BOOK)

    const loadSpy = vi.spyOn(
      // biome-ignore lint/style/noNonNullAssertion: manifest has one item
      bookOf(reader).spineItemsManager.items[0]!.renderer,
      "load",
    )

    // longer than the spine items loader debounce
    await waitFor(200)

    expect(loadSpy).toHaveBeenCalled()

    reader.destroy()
  })

  it("can be mounted and destroyed", () => {
    const reader = createReader({})

    reader.mount(container)
    reader.destroy()

    expect(container.children).toHaveLength(0)
  })
})

describe("Given a mounted reader that shows a book", () => {
  const NEXT_MANIFEST = createTestManifest({
    filename: "",
    renditionLayout: "pre-paginated",
    renditionSpread: "auto",
    spineItems: [
      {
        href: "/next/page_1.jpg",
        containerUri: "next/page_1.jpg",
        id: "next-1",
        pageSpreadLeft: true,
        pageSpreadRight: true,
        progressionWeight: 0,
        renditionLayout: "pre-paginated",
        index: 0,
      },
    ],
    title: "",
  })
  const NEXT_BOOK = {
    getResource: () => of(new Response("", { status: 200 })),
    manifest: NEXT_MANIFEST,
  }

  it("shows the next book it loads, and destroys the parts of the previous one", () => {
    const reader = createTestReader()

    reader.mount(container)

    const previousBook = bookOf(reader)
    const destroySpies = [
      vi.spyOn(previousBook.spine, "destroy"),
      vi.spyOn(previousBook.spineItemsManager, "destroy"),
    ]

    reader.load(NEXT_BOOK)

    expect({
      manifest: bookOf(reader).manifest,
      previousPartsDestroyed: destroySpies.map((spy) => spy.mock.calls.length),
      spineElements: container.querySelectorAll(`.${HTML_PREFIX}-spine`).length,
    }).toEqual({
      manifest: NEXT_MANIFEST,
      previousPartsDestroyed: [1, 1],
      spineElements: 1,
    })

    reader.destroy()
  })

  it("emits the next book on book$, and never the previous one again", () => {
    const reader = createTestReader()
    const books: unknown[] = []

    reader.mount(container)
    reader.book$.subscribe((book) => books.push(book))

    const previousBook = bookOf(reader)

    reader.load(NEXT_BOOK)

    expect(books).toEqual([previousBook, bookOf(reader)])

    reader.destroy()
  })

  it("loads the items of the next book", async () => {
    const reader = createTestReader()

    reader.mount(container)
    reader.load(NEXT_BOOK)

    const loadSpy = vi.spyOn(
      // biome-ignore lint/style/noNonNullAssertion: manifest has one item
      bookOf(reader).spineItemsManager.items[0]!.renderer,
      "load",
    )

    // longer than the spine items loader debounce
    await waitFor(200)

    expect(loadSpy).toHaveBeenCalled()

    reader.destroy()
  })
})

describe("Given a mounted reader that showed a book before the one it shows", () => {
  it("resolves no item from a spine item of the previous book", () => {
    const reader = createTestReader()

    reader.mount(container)

    // biome-ignore lint/style/noNonNullAssertion: manifest has one item
    const itemOfPreviousBook = bookOf(reader).spineItemsManager.items[0]!

    reader.load(BOOK)

    expect({
      resolved: bookOf(reader).spineItemsManager.get(itemOfPreviousBook),
      index:
        bookOf(reader).spineItemsManager.getSpineItemIndex(itemOfPreviousBook),
    }).toEqual({ resolved: undefined, index: undefined })

    reader.destroy()
  })
})
