import type { Manifest } from "@prose-reader/shared"
import {
  BehaviorSubject,
  EMPTY,
  filter,
  first,
  firstValueFrom,
  map,
  type Observable,
  of,
  ReplaySubject,
  switchMap,
  timeout,
} from "rxjs"
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  expect,
  onTestFinished,
  vi,
} from "vitest"
import type { Book } from "../book/BookContext.ts"
import type { ReaderBook } from "../book/createBookSession.ts"
import { createReaderWithEnhancers } from "../createReaderWithEnhancer.ts"
import { htmlEnhancer } from "../enhancers/html/enhancer.ts"
import { layoutEnhancer } from "../enhancers/layout/layoutEnhancer.ts"
import { navigationEnhancer } from "../enhancers/navigation/index.ts"
import { paginationEnhancer } from "../enhancers/pagination/enhancer.ts"
import { themeEnhancer } from "../enhancers/theme/index.ts"
import { zoomEnhancer } from "../enhancers/zoom/index.ts"
import type { HookManager } from "../hooks/HookManager.ts"
import { createReader, type ReaderLoadOptions } from "../reader.ts"
import type { Spine } from "../spine/Spine.ts"
import type { SpineItemsManager } from "../spine/SpineItemsManager.ts"
import { DefaultRenderer } from "../spineItem/renderer/DefaultRenderer.ts"
import {
  DocumentRenderer,
  type DocumentRendererParams,
} from "../spineItem/renderer/DocumentRenderer.ts"
import { isHtmlTagElement } from "../utils/dom.ts"
import { createTestManifest } from "./utils.ts"

/**
 * Drives a real reader in jsdom, with the real renderer, for tests about the
 * in-between states a fixture cannot reproduce.
 */

/**
 * Pre-paginated items, one page each, so what is visible is unambiguous. An
 * item goes on either side of a spread unless `pageSpreads` places it, one
 * entry per item. Two items by default.
 */
export const createPrePaginatedManifest = ({
  pageSpreads = [undefined, undefined],
}: {
  pageSpreads?: ("left" | "right" | undefined)[]
} = {}): Manifest =>
  createTestManifest({
    mediaType: "application/vnd.comicbook+zip",
    renditionLayout: "pre-paginated",
    renditionSpread: "auto",
    spineItems: pageSpreads.map((pageSpread, index) => ({
      href: `/page_${index}.jpg`,
      containerUri: `page_${index}.jpg`,
      id: `${index}`,
      pageSpreadLeft: pageSpread === "right" ? undefined : true,
      pageSpreadRight: pageSpread === "left" ? undefined : true,
      progressionWeight: 1 / pageSpreads.length,
      renditionLayout: "pre-paginated",
      index,
    })),
  })

const createdReaders: { destroy: () => void }[] = []

/** jsdom has no layout, so element sizes come from here. */
export const defaultTestViewport = { width: 100, height: 200 }
let viewport = { ...defaultTestViewport }

/**
 * jsdom has no ResizeObserver. This one never reports on its own: a test calls
 * `notifyResize` where a browser would deliver an observation, so what the
 * reader does with one is under the test's control.
 */
const watchingResizeObservers = new Set<TestResizeObserver>()
const createdResizeObservers = new Set<TestResizeObserver>()

class TestResizeObserver {
  readonly targets = new Set<Element>()
  /** Every element it has observed, to tell observers apart by target. */
  readonly observedTargets = new Set<Element>()

  constructor(private readonly callback: ResizeObserverCallback) {
    createdResizeObservers.add(this)
  }

  observe(target: Element) {
    this.targets.add(target)
    this.observedTargets.add(target)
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
    // No entries: the reader measures the viewport itself when it lays out.
    this.callback([], this)
  }
}

/**
 * How many observers were ever created, and how many are observing now: of
 * `target` only when given, such as the container, since the viewport is
 * observed too while a layout waits on its size.
 */
export const resizeObservers = (target?: Element) => {
  const isOfTarget = (targets: Set<Element>) =>
    target === undefined || targets.has(target)

  return {
    created: [...createdResizeObservers].filter(({ observedTargets }) =>
      isOfTarget(observedTargets),
    ).length,
    watching: [...watchingResizeObservers].filter(({ targets }) =>
      isOfTarget(targets),
    ).length,
  }
}

/** Delivers an observation to every observer that is observing something. */
export const notifyResize = () => {
  for (const observer of [...watchingResizeObservers]) observer.notify()
}

const track = <TReader extends { destroy: () => void }>(reader: TReader) => {
  createdReaders.push(reader)

  return reader
}

/** Every resource resolves at once with an empty document. */
const resolvedResource = () => of(new Response("", { status: 200 }))

/**
 * Renders an item as a text document in a frame, the way the html renderer
 * does, so a cfi resolves against real nodes. Its body holds one paragraph,
 * `/4/2`, with its text at `/4/2/1`, and nothing else.
 *
 * The default renderer has no document at all, so a cfi naming a place in an
 * item it renders can never be found, nor ruled out.
 */
export class TextDocumentRenderer extends DocumentRenderer {
  onCreateDocument() {
    return of(this.context.document.createElement("iframe"))
  }

  onLoadDocument() {
    this.attach()

    const frameDocument = this.getDocumentFrame()?.contentDocument

    if (!frameDocument) throw new Error("the frame has no document")

    frameDocument.body.innerHTML = `<p>A paragraph of text.</p>`

    /**
     * jsdom lays nothing out, and gives ranges no measurements at all: here
     * they measure nothing, as its elements do. The frame has a `Range` of its
     * own.
     */
    const { body } = frameDocument
    const rangePrototype: Range = Object.getPrototypeOf(
      frameDocument.createRange(),
    )

    rangePrototype.getClientRects = () => body.getClientRects()

    return EMPTY
  }

  onUnload() {}

  onLayout(): ReturnType<DocumentRenderer["onLayout"]> {
    return of(undefined)
  }

  onRenderHeadless() {
    return EMPTY
  }

  getDocumentFrame() {
    const frame = this.documentContainer

    return isHtmlTagElement(frame, "iframe") ? frame : undefined
  }
}

/** Renders every item as a text document, see {@link TextDocumentRenderer}. */
export const renderTextDocuments = () => (props: DocumentRendererParams) =>
  new TextDocumentRenderer(props)

/**
 * Keeps one item from becoming ready: its renderer finishes loading only when
 * `release` is called. Everything else runs as usual, so the item is loading
 * for exactly as long as the test needs. Every item is rendered by `Renderer`,
 * the one held included, which loads its document once released.
 */
export const holdItem = (
  href: string,
  Renderer: new (
    props: DocumentRendererParams,
  ) => DocumentRenderer = DefaultRenderer,
) => {
  const released = new ReplaySubject<void>(1)

  const loadDocumentOnceReleased = (renderer: DocumentRenderer) => {
    const loadDocument = renderer.onLoadDocument.bind(renderer)

    renderer.onLoadDocument = () =>
      released.pipe(
        first(),
        switchMap(() => loadDocument()),
      )

    return renderer
  }

  return {
    getRenderer:
      (item: Manifest["spineItems"][number]) =>
      (props: DocumentRendererParams) =>
        item.href === href
          ? loadDocumentOnceReleased(new Renderer(props))
          : new Renderer(props),
    release: () => {
      released.next()
      released.complete()
    },
  }
}

/**
 * Lets a test stop the spine's layout pass at one item: while held, that item's
 * layout does not complete, so the pass has laid out the items before it and
 * waits. Layouts run normally until `hold` is called. `layoutsStarted` counts
 * the layouts of that item, which tells a test a pass has reached it. Every
 * item is rendered by `Renderer`, the one held included, which lays out once
 * released.
 */
export const holdItemLayout = (
  href: string,
  Renderer: new (
    props: DocumentRendererParams,
  ) => DocumentRenderer = DefaultRenderer,
) => {
  const isHeld = new BehaviorSubject(false)
  let layoutsStarted = 0

  const layOutOnceReleased = (renderer: DocumentRenderer) => {
    const layOut = renderer.onLayout.bind(renderer)

    renderer.onLayout = (params) => {
      layoutsStarted += 1

      return isHeld.pipe(
        first((held) => !held),
        switchMap(() => layOut(params)),
      )
    }

    return renderer
  }

  return {
    getRenderer:
      (item: Manifest["spineItems"][number]) =>
      (props: DocumentRendererParams) =>
        item.href === href
          ? layOutOnceReleased(new Renderer(props))
          : new Renderer(props),
    hold: () => isHeld.next(true),
    release: () => isHeld.next(false),
    layoutsStarted: () => layoutsStarted,
  }
}

/**
 * A renderer that gives each item the size a test sets for it, a page's until
 * then. jsdom lays nothing out, and the spine places its items by their
 * sizes. A new size shows at the next layout, the way an item that loads
 * takes its size.
 *
 * A test can also stop the spine's layout pass at one item, as
 * `holdItemLayout` does: while held, that item's layout does not complete, so
 * the pass has laid out the items before it and waits.
 */
export const renderItemsOfSetSizes = () => {
  const sizeOfItemIndex = new Map<number, { width?: number; height?: number }>()
  const itemIndexesWithLayoutHeld = new BehaviorSubject<ReadonlySet<number>>(
    new Set(),
  )
  const numberOfLayoutsStartedOfItemIndex = new Map<number, number>()

  class SetSizeRenderer extends DocumentRenderer {
    onCreateDocument() {
      return of(this.context.document.createElement("div"))
    }

    onLoadDocument() {
      return EMPTY
    }

    onUnload() {}

    onLayout() {
      const { index } = this.item

      numberOfLayoutsStartedOfItemIndex.set(
        index,
        (numberOfLayoutsStartedOfItemIndex.get(index) ?? 0) + 1,
      )

      return itemIndexesWithLayoutHeld.pipe(
        first((itemIndexes) => !itemIndexes.has(index)),
        map(() => {
          const { width, height } = sizeOfItemIndex.get(index) ?? {}

          return {
            width: width ?? viewport.width,
            height: height ?? viewport.height,
          }
        }),
      )
    }

    onRenderHeadless() {
      return EMPTY
    }

    getDocumentFrame() {
      return undefined
    }
  }

  return {
    getRenderer: () => (props: DocumentRendererParams) =>
      new SetSizeRenderer(props),
    setItemSize: (
      spineItemIndex: number,
      size: { width?: number; height?: number },
    ) => {
      sizeOfItemIndex.set(spineItemIndex, size)
    },
    /** Holds the layout of an item, and returns its release. */
    holdLayoutOfItem: (spineItemIndex: number) => {
      itemIndexesWithLayoutHeld.next(
        new Set([...itemIndexesWithLayoutHeld.value, spineItemIndex]),
      )

      return () => {
        itemIndexesWithLayoutHeld.next(
          new Set(
            [...itemIndexesWithLayoutHeld.value].filter(
              (itemIndex) => itemIndex !== spineItemIndex,
            ),
          ),
        )
      }
    },
    /** How many layouts of an item have started: a pass has reached it. */
    getNumberOfLayoutsStartedOfItem: (spineItemIndex: number) =>
      numberOfLayoutsStartedOfItemIndex.get(spineItemIndex) ?? 0,
  }
}

/**
 * Renders every item as a text document three pages wide, see
 * {@link TextDocumentRenderer}, with its paragraph on the page a test sets,
 * the first until then. jsdom measures nothing, so a node has no page there.
 * The reader finds the new page the next time it measures the paragraph: a
 * layout that moves the text of an item and keeps its size, as a font size
 * that keeps the page count does.
 */
export const renderTextDocumentsWithParagraphOnSetPage = () => {
  const numberOfPagesOfTextDocument = 3
  let pageIndexOfParagraph = 0

  const getRectOfParagraph = () =>
    new DOMRect(pageIndexOfParagraph * viewport.width, 0, 1, 1)

  class ParagraphOnSetPageRenderer extends TextDocumentRenderer {
    onLoadDocument() {
      const loading = super.onLoadDocument()
      const body = this.getDocumentFrame()?.contentDocument?.body

      if (!body) throw new Error("the frame has no document")

      /**
       * The frame's ranges measure what its body does, and the body holds the
       * paragraph alone.
       */
      body.getBoundingClientRect = getRectOfParagraph
      body.getClientRects = () => {
        const rect = getRectOfParagraph()

        return {
          length: 1,
          item: (index: number) => (index === 0 ? rect : null),
          0: rect,
          [Symbol.iterator]: () => [rect][Symbol.iterator](),
        }
      }

      return loading
    }

    onLayout() {
      return of({
        width: numberOfPagesOfTextDocument * viewport.width,
        height: viewport.height,
      })
    }
  }

  return {
    Renderer: ParagraphOnSetPageRenderer,
    getRenderer: () => (props: DocumentRendererParams) =>
      new ParagraphOnSetPageRenderer(props),
    setPageIndexOfParagraph: (pageIndex: number) => {
      pageIndexOfParagraph = pageIndex
    },
  }
}

/** How a document of one column is laid out: where each line is down it. */
export type OneColumnLayout = {
  height: number
  topMargin: number
  topsOfLines: readonly number[]
}

export const HEIGHT_OF_LINE = 20

const toRectList = (rects: readonly DOMRect[]): DOMRectList => ({
  ...rects,
  length: rects.length,
  item: (index: number) => rects[index] ?? null,
  [Symbol.iterator]: () => rects[Symbol.iterator](),
})

/**
 * A renderer of text documents of one column. Each line is a paragraph of its
 * own, the first with its text at `/4/2/1` and the next at `/4/4/1`. jsdom
 * measures nothing, so `getLayout` says where the lines are, each time the
 * document is measured: a test that gives another layout then lays the reader
 * out, as a new font size does.
 */
export const createRendererOfOneColumn = (getLayout: () => OneColumnLayout) =>
  class OneColumnRenderer extends TextDocumentRenderer {
    onLoadDocument() {
      const loading = super.onLoadDocument()
      const frameDocument = this.getDocumentFrame()?.contentDocument

      if (!frameDocument) throw new Error("the frame has no document")

      const { body } = frameDocument
      const lines = getLayout().topsOfLines.map((_, index) => {
        const line = frameDocument.createElement("p")

        line.textContent = `Line ${index + 1}`
        line.getBoundingClientRect = () =>
          new DOMRect(
            0,
            getLayout().topsOfLines[index],
            viewport.width,
            HEIGHT_OF_LINE,
          )

        return line
      })

      body.replaceChildren(...lines)
      body.style.marginTop = `${getLayout().topMargin}px`
      body.getBoundingClientRect = () =>
        new DOMRect(0, 0, viewport.width, getLayout().height)

      const rangePrototype: Range = Object.getPrototypeOf(
        frameDocument.createRange(),
      )

      rangePrototype.getClientRects = function getRectsOfLines(this: Range) {
        return toRectList(
          lines
            .filter((line) => this.intersectsNode(line))
            .map((line) => line.getBoundingClientRect()),
        )
      }

      return loading
    }

    onLayout() {
      return of({ width: viewport.width, height: getLayout().height })
    }
  }

/**
 * Unloads an item once the reader has loaded it and no layout is pending, and
 * resolves once the layout the unload ends with is requested, before that
 * layout is done. An item's load ending, whichever way, lays out that item and
 * the ones after it. The reader loads the item again soon after, as it keeps
 * the items around the position loaded.
 */
export const requestLayoutByUnloadingItem = async (
  reader: { book: { spine: Spine; spineItemsManager: SpineItemsManager } },
  spineItemIndex: number,
) => {
  const spineItem = reader.book.spineItemsManager.get(spineItemIndex)

  if (!spineItem) throw new Error(`item ${spineItemIndex} is missing`)

  await vi.waitFor(() => {
    expect(spineItem.value.loadStatus).toBe("loaded")
    expect(reader.book.spine.isLayoutCurrent()).toBe(true)
  })

  spineItem.unload()

  await firstValueFrom(
    reader.book.spine.watch("firstItemIndexAwaitingLayout").pipe(
      filter(
        (firstItemIndexAwaitingLayout) =>
          firstItemIndexAwaitingLayout === spineItemIndex,
      ),
      timeout(2000),
    ),
  )
}

/**
 * Holds one item `loading` with its document already in its frame, as a slow
 * `item.onDocumentLoad` hook does, until `release` is called.
 */
export const holdItemDocumentLoadHooks = (
  reader: { hookManager: HookManager },
  itemId: string,
) => {
  const released = new ReplaySubject<void>(1)

  reader.hookManager.register(`item.onDocumentLoad`, async (params) => {
    if (params.itemId === itemId) await firstValueFrom(released)
  })

  return {
    release: () => {
      released.next()
      released.complete()
    },
  }
}

const createReaderWithoutPaginationEnhancer = navigationEnhancer(
  htmlEnhancer(layoutEnhancer(themeEnhancer(createReader))),
)

/**
 * What a test may give a reader: its settings, the book it loads (the
 * pre-paginated manifest by default) and where it opens it.
 */
type TestReaderOptions<CreateOptions> = Partial<CreateOptions> &
  Partial<Book> &
  ReaderLoadOptions

/** A reader that shows a book, as each reader of these helpers does. */
type ReaderWithBook<TReader> = TReader & { readonly book: ReaderBook }

/**
 * Creates a reader with `create` and loads its book at once, before the test
 * mounts it.
 */
const createReaderWithBook = <
  CreateOptions,
  TReader extends {
    destroy: () => void
    load: (book: Book, options?: ReaderLoadOptions) => void
  },
>(
  create: (options: CreateOptions) => TReader,
  {
    manifest = createPrePaginatedManifest(),
    getResource = resolvedResource,
    target,
    ...settings
  }: TestReaderOptions<CreateOptions>,
) => {
  const reader = track(
    create({
      getRenderer: () => (props: DocumentRendererParams) =>
        new DefaultRenderer(props),
      ...settings,
      // Cast: the settings are the options of `create` that a test gave, and
      // `getRenderer`, which every reader of these helpers takes.
    } as CreateOptions),
  )

  reader.load({ manifest, getResource }, { target })

  // Cast: the reader has just loaded its book, and it never drops it.
  return reader as ReaderWithBook<TReader>
}

type CreateOptionsOf<Create> = Create extends (
  options: infer Options,
) => unknown
  ? Options
  : never

/** A reader without the pagination enhancer: `pagination` is the core result. */
export const createTestReader = (
  options: TestReaderOptions<
    CreateOptionsOf<typeof createReaderWithoutPaginationEnhancer>
  > = {},
) => createReaderWithBook(createReaderWithoutPaginationEnhancer, options)

const createEnhancedReader = navigationEnhancer(
  htmlEnhancer(paginationEnhancer(layoutEnhancer(themeEnhancer(createReader)))),
)

/** A reader with the pagination enhancer: `pagination` is the enriched result. */
export const createEnhancedTestReader = (
  options: TestReaderOptions<CreateOptionsOf<typeof createEnhancedReader>> = {},
) => createReaderWithBook(createEnhancedReader, options)

const createZoomableReader = zoomEnhancer(createReaderWithoutPaginationEnhancer)

/** A reader with the zoom enhancer, which transforms the viewport. */
export const createZoomableTestReader = (
  options: TestReaderOptions<CreateOptionsOf<typeof createZoomableReader>> = {},
) => createReaderWithBook(createZoomableReader, options)

/** A reader with every core enhancer, as the published `createReader`. */
export const createFullTestReader = (
  options: TestReaderOptions<
    CreateOptionsOf<typeof createReaderWithEnhancers>
  > = {},
) => createReaderWithBook(createReaderWithEnhancers, options)

/**
 * Stubs what jsdom lacks, gives each test a container, destroys every reader a
 * test created, and then restores the real clock. Call once at the top of a
 * test file.
 */
export const installReaderTestEnvironment = () => {
  window.__PROSE_READER_DEBUG = false

  beforeAll(() => {
    vi.stubGlobal("ResizeObserver", TestResizeObserver)
    Object.defineProperty(HTMLElement.prototype, "clientWidth", {
      configurable: true,
      get: () => viewport.width,
    })
    Object.defineProperty(HTMLElement.prototype, "clientHeight", {
      configurable: true,
      get: () => viewport.height,
    })
  })

  afterAll(() => vi.unstubAllGlobals())

  beforeEach(() => {
    const element = document.createElement("div")
    element.id = "test-container"
    document.body.appendChild(element)
  })

  afterEach(() => {
    for (const reader of createdReaders.splice(0)) reader.destroy()
    vi.useRealTimers()
    document.getElementById("test-container")?.remove()
    viewport = { ...defaultTestViewport }
    watchingResizeObservers.clear()
    createdResizeObservers.clear()
  })
}

/**
 * The size every element reports, for the current test. Portrait by default;
 * a landscape size turns the pre-paginated manifest into a spread.
 */
export const setTestViewport = (size: { width: number; height: number }) => {
  viewport = { ...size }
}

/**
 * jsdom has no element scrolling: `scrollTo` is not defined there. This one
 * keeps the offsets it is given, which is all the scroll navigation controller
 * needs, and records the element's `display` at each call. It reports no
 * scroll event: a test delivers one where a browser would, with
 * `deliverScrollEvent`.
 */
export const stubElementScrolling = () => {
  const scrollToCalls: { element: HTMLElement; display: string }[] = []

  Object.defineProperty(HTMLElement.prototype, "scrollTo", {
    configurable: true,
    value(this: HTMLElement, options?: ScrollToOptions) {
      scrollToCalls.push({ element: this, display: this.style.display })
      this.scrollLeft = options?.left ?? 0
      this.scrollTop = options?.top ?? 0
    },
  })
  onTestFinished(() => {
    Reflect.deleteProperty(HTMLElement.prototype, "scrollTo")
  })

  return { scrollToCalls }
}

export const deliverScrollEvent = (element: HTMLElement) => {
  element.dispatchEvent(new Event("scroll"))
}

export const getTestContainer = () => {
  const container = document.getElementById("test-container")

  if (!container) throw new Error("installReaderTestEnvironment() did not run")

  return container
}

export const mountTestReader = (reader: {
  mount: (element: HTMLElement) => unknown
}) => {
  reader.mount(getTestContainer())
}

/**
 * The first settled result, optionally only once it is on the given item.
 * Resolves with the settled variant, so its positions need no narrowing.
 */
export const settledOn = <
  TState extends { isSettled: boolean; begin: { spineItemIndex?: number } },
>(
  reader: { pagination: { state$: Observable<TState> } },
  spineItemIndex?: number,
) =>
  firstValueFrom(
    reader.pagination.state$.pipe(
      filter(
        (state): state is Extract<TState, { isSettled: true }> =>
          state.isSettled,
      ),
      filter(
        (state) =>
          spineItemIndex === undefined ||
          state.begin.spineItemIndex === spineItemIndex,
      ),
      timeout(2000),
    ),
  )
