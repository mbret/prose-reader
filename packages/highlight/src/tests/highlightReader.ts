import {
  createReader,
  DocumentRenderer,
  type Manifest,
  type ProseParsedCfi,
  type Reader,
  type ReaderBook,
} from "@prose-reader/core"
import { EMPTY, type Observable, of } from "rxjs"
import { afterEach, beforeAll, vi } from "vitest"

/** jsdom has no layout, so every element reports this size. */
const viewport = { width: 400, height: 600 }

/** The width a character takes on its line, in the fake layout of the text. */
export const CHARACTER_WIDTH = 10

const LINE_HEIGHT = 20

/**
 * jsdom has no layout, and its ranges have no `getClientRects`. This lays out
 * the text of a document on one line, `CHARACTER_WIDTH` per character from the
 * left of the document, so that a box tells which characters it covers. It
 * measures a range inside one text node, as the highlight does.
 */
function getClientRectsOfTextOnOneLine(this: Range) {
  if (this.startContainer !== this.endContainer) {
    throw new Error("the fake layout measures ranges inside one text node")
  }

  return [
    new DOMRect(
      this.startOffset * CHARACTER_WIDTH,
      0,
      (this.endOffset - this.startOffset) * CHARACTER_WIDTH,
      LINE_HEIGHT,
    ),
  ]
}

/**
 * Renders each item as a document of one paragraph in a frame, the way the
 * html renderer does, with its text laid out on one line.
 */
class TextDocumentRenderer extends DocumentRenderer {
  onUnload() {}

  onCreateDocument() {
    return of(this.context.document.createElement("iframe"))
  }

  onLoadDocument() {
    this.attach()

    const frameDocument = this.getDocumentFrame()?.contentDocument

    if (!frameDocument) throw new Error("the frame has no document")

    frameDocument.body.innerHTML = `<p>A paragraph of text.</p>`
    Object.defineProperty(
      Object.getPrototypeOf(frameDocument.createRange()),
      "getClientRects",
      { configurable: true, value: getClientRectsOfTextOnOneLine },
    )

    return EMPTY
  }

  onLayout(): Observable<{ width: number; height: number } | undefined> {
    return of(undefined)
  }

  onRenderHeadless() {
    return EMPTY
  }

  getDocumentFrame() {
    const frame = this.documentContainer

    return frame instanceof HTMLIFrameElement ? frame : undefined
  }
}

const createManifest = (numberOfSpineItems: number): Manifest => ({
  filename: "test",
  mediaType: "application/epub+zip",
  title: "test",
  readingDirection: "ltr",
  renditionLayout: "pre-paginated",
  renditionSpread: "none",
  items: [],
  spineItems: Array.from({ length: numberOfSpineItems }, (_, index) => ({
    href: `/page_${index}.xhtml`,
    containerUri: `page_${index}.xhtml`,
    id: `${index}`,
    index,
    mediaType: "application/xhtml+xml",
    progressionWeight: 1 / numberOfSpineItems,
    renditionLayout: "pre-paginated",
  })),
})

/** jsdom has neither observer, and nothing here depends on what they report. */
class InertObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

const giveElementsTheViewportSize = () => {
  Object.defineProperty(HTMLElement.prototype, "clientWidth", {
    configurable: true,
    get: () => viewport.width,
  })
  Object.defineProperty(HTMLElement.prototype, "clientHeight", {
    configurable: true,
    get: () => viewport.height,
  })
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(
    new DOMRect(0, 0, viewport.width, viewport.height),
  )
}

const readers: Reader[] = []

/**
 * Gives every test of the file the environment the reader needs in jsdom,
 * and destroys the readers a test mounted once it ends.
 */
export const installHighlightReaderTestEnvironment = () => {
  beforeAll(() => {
    vi.stubGlobal("ResizeObserver", InertObserver)
    vi.stubGlobal("IntersectionObserver", InertObserver)
    giveElementsTheViewportSize()
  })

  afterEach(() => {
    for (const reader of readers.splice(0)) reader.destroy()
    document.body.replaceChildren()
    vi.useRealTimers()
  })
}

/**
 * A mounted reader of a book of pre-paginated spine items, each a document of
 * one paragraph, on the first spine item.
 */
export const mountReader = async ({
  numberOfSpineItems = 2,
  numberOfAdjacentSpineItemToPreLoad,
}: {
  numberOfSpineItems?: number
  numberOfAdjacentSpineItemToPreLoad?: number
} = {}): Promise<Reader> => {
  vi.useFakeTimers()

  const reader = createReader({
    getRenderer: () => (props) => new TextDocumentRenderer(props),
    numberOfAdjacentSpineItemToPreLoad,
  })
  readers.push(reader)
  reader.load({
    manifest: createManifest(numberOfSpineItems),
    getResource: () => of(new Response("", { status: 200 })),
  })

  const container = document.createElement("div")
  document.body.appendChild(container)
  reader.mount(container)
  await vi.runAllTimersAsync()

  return reader
}

/** The book the reader of a test shows: `mountReader` loads one. */
export const getBook = (reader: Reader): ReaderBook => {
  const { book } = reader

  if (!book) throw new Error(`the reader shows no book`)

  return book
}

export const getSpineItem = (reader: Reader, spineItemIndex: number) => {
  const spineItem = getBook(reader).spineItemsManager.get(spineItemIndex)

  if (!spineItem) throw new Error(`no spine item ${spineItemIndex}`)

  return spineItem
}

export const goToSpineItem = async (reader: Reader, indexOrId: number) => {
  reader.navigation.goToSpineItem({ indexOrId })
  await vi.runAllTimersAsync()
}

export const getLoadStatusOfEachSpineItem = (reader: Reader) =>
  getBook(reader).spineItemsManager.items.map(
    (spineItem) => spineItem.value.loadStatus,
  )

/**
 * The parsed cfi of the characters from `start` to `end` of the paragraph of
 * a spine item whose document is loaded.
 */
export const parseCfiOfCharacters = (
  reader: Reader,
  {
    spineItemIndex,
    start,
    end,
  }: { spineItemIndex: number; start: number; end: number },
): ProseParsedCfi => {
  const spineItem = getSpineItem(reader, spineItemIndex)
  const text = spineItem.loadedDocument?.querySelector("p")?.firstChild
  const range = text?.ownerDocument?.createRange()

  if (!text || !range)
    throw new Error(`spine item ${spineItemIndex} has no text`)

  range.setStart(text, start)
  range.setEnd(text, end)

  const parsedCfi = getBook(reader).cfi.parseCfi(
    getBook(reader).cfi.generateCfiFromRange(range, spineItem.item),
  )

  if (!parsedCfi) throw new Error("the cfi of the range cannot be parsed")

  return parsedCfi
}

/** The characters that each box covers, in the fake layout of the text. */
export const getCharactersOfBoxes = (boxes: readonly HTMLElement[]) =>
  boxes.map(({ style }) => {
    const left = Number.parseFloat(style.left)
    const width = Number.parseFloat(style.width)

    return {
      start: left / CHARACTER_WIDTH,
      end: (left + width) / CHARACTER_WIDTH,
    }
  })
