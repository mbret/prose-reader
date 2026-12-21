import {
  createReader,
  DocumentRenderer,
  type Reader,
  type ReaderBook,
} from "@prose-reader/core"
import type { Manifest } from "@prose-reader/shared"
import { EMPTY, type Observable, of, Subject, throwError } from "rxjs"
import { afterEach, beforeAll, vi } from "vitest"
import { narrationEnhancer } from "../narrationEnhancer.ts"
import type { SpeechEngine, SpeechEvent } from "../speech/types.ts"
import type {
  NarrationEnhancerAPI,
  NarrationProgress,
  NarrationSource,
  NarrationState,
  SpineItemNarration,
} from "../types.ts"

const sizeOfShownReader = { width: 400, height: 600 }

/** jsdom has no layout, so every element reports this size. */
let viewport = sizeOfShownReader

/** Renders each item as an empty element, so it is ready once loaded. */
class EmptyRenderer extends DocumentRenderer {
  onUnload() {}

  onCreateDocument() {
    return of(this.context.document.createElement("div"))
  }

  onLoadDocument() {
    return EMPTY
  }

  onLayout(): Observable<{ width: number; height: number } | undefined> {
    return of(undefined)
  }

  onRenderHeadless(): Observable<Document | undefined> {
    return EMPTY
  }

  getDocumentFrame(): HTMLIFrameElement | undefined {
    return undefined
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

/** jsdom has no such observer, and nothing here depends on what it reports. */
class InertObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

const watchingResizeObservers = new Set<ControlledResizeObserver>()

/**
 * jsdom has no ResizeObserver. This one reports only when a test hides or
 * shows the readers.
 */
class ControlledResizeObserver {
  private readonly targets = new Set<Element>()

  constructor(private readonly callback: ResizeObserverCallback) {}

  observe(target: Element) {
    this.targets.add(target)
    watchingResizeObservers.add(this)
  }

  unobserve(target: Element) {
    this.targets.delete(target)

    if (this.targets.size === 0) watchingResizeObservers.delete(this)
  }

  disconnect() {
    this.targets.clear()
    watchingResizeObservers.delete(this)
  }

  notify() {
    // No entries: the reader measures its elements itself.
    this.callback([], this)
  }
}

/**
 * Hides the container of every reader, as `display: none` does, or shows it
 * again. Every element of a hidden container measures no size.
 */
export const setAreReadersHidden = (areHidden: boolean) => {
  viewport = areHidden ? { width: 0, height: 0 } : sizeOfShownReader

  for (const observer of [...watchingResizeObservers]) observer.notify()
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
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
    () => new DOMRect(0, 0, viewport.width, viewport.height),
  )
}

/**
 * jsdom has no layout, and its ranges have no `getClientRects`. This lays out
 * the text of a document on one line, one pixel per character from the left
 * of the document, so that a box tells which characters it covers. It
 * measures a range inside one text node, as the highlight does. The reader
 * measures with it too, to find the page of a text: every text is on the
 * first page of its spine item.
 */
function getClientRectsOfTextOnOneLine(this: Range) {
  if (this.startContainer !== this.endContainer) {
    throw new Error("the fake layout measures ranges inside one text node")
  }

  return [
    new DOMRect(this.startOffset, 0, this.endOffset - this.startOffset, 1),
  ]
}

/**
 * The characters that a box of a highlight covers, in the fake layout of the
 * text. `text` is the text of the document of the highlight, which has to be
 * one text node: the fake layout starts each text node at the left.
 */
export const getTextUnderHighlightBox = (
  { style }: HTMLElement,
  text: string,
) => {
  const left = Number.parseFloat(style.left)

  return text.slice(left, left + Number.parseFloat(style.width))
}

export type NarrationReader = Reader &
  NarrationEnhancerAPI & { readonly book: ReaderBook }

const readers: { destroy: () => void }[] = []

/**
 * Gives every test of the file the environment the reader needs in jsdom,
 * and destroys the readers a test mounted once it ends.
 */
export const installNarrationReaderTestEnvironment = () => {
  beforeAll(() => {
    vi.stubGlobal("ResizeObserver", ControlledResizeObserver)
    vi.stubGlobal("IntersectionObserver", InertObserver)
    giveElementsTheViewportSize()
  })

  afterEach(() => {
    for (const reader of readers.splice(0)) reader.destroy()
    document.body.replaceChildren()
    watchingResizeObservers.clear()
    viewport = sizeOfShownReader
    vi.useRealTimers()
  })
}

/** The HTML documents of a book, which the reader loads in frames. */
export type HtmlDocumentsOfBook = {
  /** The body of the document of a spine item. */
  getBodyHtmlOfSpineItem: (spineItemIndex: number) => string | undefined
  /** A spine item whose document fails to load, with this error. */
  getLoadErrorOfSpineItem?: (spineItemIndex: number) => Error | undefined
  /** A spine item whose renderer says that it has no text, as an image. */
  isSpineItemWithoutText?: (spineItemIndex: number) => boolean
}

const createRendererOfHtmlDocuments = ({
  getBodyHtmlOfSpineItem,
  getLoadErrorOfSpineItem,
  isSpineItemWithoutText,
}: HtmlDocumentsOfBook) =>
  class RendererOfHtmlDocuments extends EmptyRenderer {
    get mayContainText() {
      return !isSpineItemWithoutText?.(this.item.index)
    }

    onCreateDocument() {
      return of(this.context.document.createElement("iframe"))
    }

    onLoadDocument() {
      const loadError = getLoadErrorOfSpineItem?.(this.item.index)

      if (loadError) return throwError(() => loadError)

      this.attach()

      const frameDocument = this.getDocumentFrame()?.contentDocument
      const frameWindow = frameDocument?.defaultView

      if (!frameDocument || !frameWindow) {
        throw new Error("the frame has no document")
      }

      frameDocument.body.innerHTML =
        getBodyHtmlOfSpineItem(this.item.index) ?? ""
      Object.defineProperty(frameWindow.Range.prototype, "getClientRects", {
        configurable: true,
        value: getClientRectsOfTextOnOneLine,
      })

      return EMPTY
    }

    getDocumentFrame() {
      const frame = this.documentContainer

      return frame instanceof HTMLIFrameElement ? frame : undefined
    }
  }

/** A reader that shows the first of its spine items. */
export const mountNarrationReader = async (
  sources: readonly NarrationSource[],
  {
    numberOfSpineItems = 3,
    htmlDocuments,
    highlightColor,
  }: {
    numberOfSpineItems?: number
    /** No spine item has a document without it. */
    htmlDocuments?: HtmlDocumentsOfBook
    highlightColor?: string
  } = {},
): Promise<NarrationReader> => {
  vi.useFakeTimers()

  const Renderer = htmlDocuments
    ? createRendererOfHtmlDocuments(htmlDocuments)
    : EmptyRenderer

  const reader = narrationEnhancer(createReader)({
    getRenderer: () => (props) => new Renderer(props),
    narration: { sources, highlightColor },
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

  // Cast: the reader has loaded its book, and it never drops it.
  return reader as NarrationReader
}

/**
 * The cfi of a unit of a spine item of the book: ten characters of its text,
 * with the units of a spine item one after the other.
 */
export const cfiOfUnit = (spineItemIndex: number, unitIndex: number) =>
  `epubcfi(/6/${(spineItemIndex + 1) * 2}[${spineItemIndex}]!/4/2/1,:${unitIndex * 20},:${unitIndex * 20 + 10})`

/** Every state the narration of a reader goes through, from the current one. */
export const recordNarrationStates = (reader: NarrationReader) => {
  const states: NarrationState[] = []

  reader.narration.state$.subscribe((state) => states.push(state))

  return states
}

/** The latest thing a test asked of a controlled source, or of its engine. */
export const getLatest = <Entry>(entries: Entry[]) => {
  const latestEntry = entries.at(-1)

  if (!latestEntry) throw new Error("nothing was asked of the source yet")

  return latestEntry
}

/** One call of `play()` on the narration of a spine item. */
type ControlledPlayback = {
  startUnitIndex: number
  /** Whether the enhancer still listens. It stops the sound by unsubscribing. */
  readonly isSubscribed: boolean
  reportUnitHeard: (unitIndex: number) => void
  complete: () => void
  fail: (error: unknown) => void
}

/** One request of the enhancer for the narration of a spine item. */
type ControlledNarrationRequest = {
  spineItemIndex: number
  /** Whether the enhancer still waits for the answer. */
  readonly isSubscribed: boolean
  /** Answers with as many units as cfis, or with nothing for the item. */
  answerWithUnits: (cfis: string[] | undefined) => void
  fail: (error: unknown) => void
}

/**
 * A source that answers only when the test tells it to, so that a test can
 * act while a request or a playback is under way.
 */
export const createControlledSource = () => {
  const narrationRequests: ControlledNarrationRequest[] = []
  const playbacks: ControlledPlayback[] = []

  const createNarration = (cfis: string[]): SpineItemNarration => ({
    units: cfis.map((cfi) => ({ cfi })),
    play: ({ startUnitIndex }) => {
      const progressSubject = new Subject<NarrationProgress>()

      playbacks.push({
        startUnitIndex,
        get isSubscribed() {
          return progressSubject.observed
        },
        reportUnitHeard: (unitIndex) => progressSubject.next({ unitIndex }),
        complete: () => progressSubject.complete(),
        fail: (error) => progressSubject.error(error),
      })

      return progressSubject
    },
  })

  const source: NarrationSource = {
    getNarrationOfSpineItem: ({ spineItem }) => {
      const answerSubject = new Subject<SpineItemNarration | undefined>()

      narrationRequests.push({
        spineItemIndex: spineItem.index,
        get isSubscribed() {
          return answerSubject.observed
        },
        answerWithUnits: (cfis) => {
          answerSubject.next(cfis ? createNarration(cfis) : undefined)
          answerSubject.complete()
        },
        fail: (error) => answerSubject.error(error),
      })

      return answerSubject
    },
  }

  return { source, narrationRequests, playbacks }
}

/** One text the speech source asked the engine to speak. */
type ControlledUtterance = {
  text: string
  language: string | undefined
  /** Whether the source still listens. It stops the voice by unsubscribing. */
  readonly isSubscribed: boolean
  start: () => void
  end: () => void
  fail: (error: unknown) => void
}

/**
 * An engine whose voice starts and ends only when the test tells it to, so
 * that a test can act while a text is spoken.
 */
export const createControlledEngine = () => {
  const utterances: ControlledUtterance[] = []

  const engine: SpeechEngine = {
    speak: ({ text, language }) => {
      const eventSubject = new Subject<SpeechEvent>()

      utterances.push({
        text,
        language,
        get isSubscribed() {
          return eventSubject.observed
        },
        start: () => eventSubject.next({ type: "start" }),
        end: () => eventSubject.complete(),
        fail: (error) => eventSubject.error(error),
      })

      return eventSubject
    },
  }

  return { engine, utterances }
}
