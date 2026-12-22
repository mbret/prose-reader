import { combineLatest, filter, firstValueFrom, of, timeout } from "rxjs"
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { DocumentRendererParams } from "../spineItem/renderer/DocumentRenderer.ts"
import {
  createFullTestReader,
  installReaderTestEnvironment,
  mountTestReader,
  TextDocumentRenderer,
} from "../tests/readerHarness.ts"
import {
  createTestManifest,
  createTestManifestSpineItems,
} from "../tests/utils.ts"
import { createFrameElement } from "./html/renderer/createFrameElement.ts"
import { CONTAINER_HTML_PREFIX as PLACEHOLDER_CLASS_NAME } from "./layout/createPlaceholderPages.ts"

installReaderTestEnvironment()

/**
 * An intersection observer that reports only what a test tells it to, since
 * happy-dom lays nothing out. Like a browser, it calls back for a target only
 * when its intersection crosses a threshold, or starts or stops intersecting.
 */
class TestIntersectionObserver implements IntersectionObserver {
  readonly root = null
  readonly rootMargin = `0px`
  readonly scrollMargin = `0px`
  readonly thresholds: ReadonlyArray<number>
  private readonly lastIntersectionByTarget = new Map<
    Element,
    { thresholdIndex: number; isIntersecting: boolean }
  >()

  constructor(
    private readonly callback: IntersectionObserverCallback,
    { threshold = 0 }: IntersectionObserverInit = {},
  ) {
    this.thresholds = Array.isArray(threshold) ? threshold : [threshold]
    intersectionObservers.add(this)
  }

  isObserving(target: Element) {
    return this.lastIntersectionByTarget.has(target)
  }

  observe(target: Element) {
    if (this.isObserving(target)) return

    this.lastIntersectionByTarget.set(target, {
      thresholdIndex: -1,
      isIntersecting: false,
    })
  }

  unobserve(target: Element) {
    this.lastIntersectionByTarget.delete(target)
  }

  disconnect() {
    this.lastIntersectionByTarget.clear()
  }

  takeRecords() {
    return []
  }

  report(
    target: Element,
    { isIntersecting, intersectionRatio }: IntersectionOfTarget,
  ) {
    const lastIntersection = this.lastIntersectionByTarget.get(target)

    if (!lastIntersection) return

    const firstThresholdAboveRatio = this.thresholds.findIndex(
      (threshold) => threshold > intersectionRatio,
    )
    const thresholdIndex =
      firstThresholdAboveRatio === -1
        ? this.thresholds.length
        : firstThresholdAboveRatio

    if (
      thresholdIndex === lastIntersection.thresholdIndex &&
      isIntersecting === lastIntersection.isIntersecting
    ) {
      return
    }

    this.lastIntersectionByTarget.set(target, {
      thresholdIndex,
      isIntersecting,
    })

    const box = target.getBoundingClientRect()

    this.callback(
      [
        {
          target,
          isIntersecting,
          intersectionRatio,
          boundingClientRect: box,
          intersectionRect: box,
          rootBounds: null,
          time: 0,
        },
      ],
      this,
    )
  }
}

type IntersectionOfTarget = {
  isIntersecting: boolean
  intersectionRatio: number
}

const intersectionObservers = new Set<TestIntersectionObserver>()

const OFF_SCREEN: IntersectionOfTarget = {
  isIntersecting: false,
  intersectionRatio: 0,
}

const ON_SCREEN: IntersectionOfTarget = {
  isIntersecting: true,
  intersectionRatio: 1,
}

/** What the browser reports for an element that only touches the screen. */
const TOUCHING_THE_SCREEN: IntersectionOfTarget = {
  isIntersecting: true,
  intersectionRatio: 0,
}

/**
 * The body of the document: elements Tab reaches, with and without a tab index
 * of their own, and elements it does not.
 */
const DOCUMENT_BODY = `
  <a id="link" href="#a">a link</a>
  <a id="link-out-of-tab-order" href="#b" tabindex="-1">a link the book takes out</a>
  <span id="widget" tabindex="0">an element the book puts in</span>
  <button id="button">a button</button>
  <a id="anchor">an anchor with no href</a>
  <img src="" usemap="#map" />
  <map name="map">
    <area id="image-map-link" href="#d" shape="rect" coords="0,0,1,1" />
  </map>
  <svg xmlns:xlink="http://www.w3.org/1999/xlink">
    <a id="svg-link" xlink:href="#c"><text>an SVG link</text></a>
  </svg>
  <p id="paragraph">a paragraph</p>
`

const ELEMENT_IDS = [
  `link`,
  `link-out-of-tab-order`,
  `widget`,
  `button`,
  `anchor`,
  `image-map-link`,
  `svg-link`,
  `paragraph`,
] as const

/**
 * Renders the document above in a frame that is in the tab order, as the html
 * renderer's frame is.
 */
class DocumentWithLinksRenderer extends TextDocumentRenderer {
  onCreateDocument() {
    const frame = this.context.document.createElement(`iframe`)

    frame.tabIndex = 0

    return of(frame)
  }

  onLoadDocument() {
    const load$ = super.onLoadDocument()
    const body = this.getDocumentFrame()?.contentDocument?.body

    if (body) body.innerHTML = DOCUMENT_BODY

    return load$
  }
}

/** A reader of one document, once the document is loaded. */
const openDocumentWithLinks = async () => {
  const reader = createFullTestReader({
    getRenderer: () => (props: DocumentRendererParams) =>
      new DocumentWithLinksRenderer(props),
    manifest: createTestManifest({
      spineItems: createTestManifestSpineItems([
        { renditionLayout: `reflowable` },
      ]),
    }),
  })
  const [item] = reader.spineItemsManager.items

  if (!item) throw new Error(`the reader has no item`)

  mountTestReader(reader)

  await firstValueFrom(
    item.watch(`loadStatus`).pipe(
      filter((loadStatus) => loadStatus === `loaded`),
      timeout(2000),
    ),
  )

  const frame = item.renderer.getDocumentFrame()
  const frameDocument = frame?.contentDocument

  if (!frame || !frameDocument) throw new Error(`the document has no frame`)

  const elements = ELEMENT_IDS.map((id) => {
    const element = frameDocument.getElementById(id)

    if (!element) throw new Error(`the document has no #${id}`)

    return element
  })

  return { item, frame, elements }
}

/** Reports the intersection of each element to every observer of it. */
const reportIntersection = (
  elements: Element[],
  intersection: IntersectionOfTarget,
) => {
  for (const observer of intersectionObservers) {
    for (const element of elements) observer.report(element, intersection)
  }
}

describe("accessibility", () => {
  beforeEach(() => {
    intersectionObservers.clear()
    vi.stubGlobal(`IntersectionObserver`, TestIntersectionObserver)
  })

  it("takes what Tab reaches out of the tab order while it is off screen, and gives it its own tab index back on screen", async () => {
    const { frame, elements } = await openDocumentWithLinks()
    const readTabIndexes = () => ({
      frame: frame.getAttribute(`tabindex`),
      ...Object.fromEntries(
        elements.map((element) => [
          element.id,
          element.getAttribute(`tabindex`),
        ]),
      ),
    })

    reportIntersection([frame, ...elements], OFF_SCREEN)

    expect(readTabIndexes(), `the tab indexes off screen`).toEqual({
      frame: `-1`,
      link: `-1`,
      "link-out-of-tab-order": `-1`,
      widget: `-1`,
      button: `-1`,
      anchor: null,
      "image-map-link": null,
      "svg-link": `-1`,
      paragraph: null,
    })

    reportIntersection([frame, ...elements], ON_SCREEN)

    expect(readTabIndexes(), `the tab indexes on screen`).toEqual({
      frame: `0`,
      link: null,
      "link-out-of-tab-order": `-1`,
      widget: `0`,
      button: null,
      anchor: null,
      "image-map-link": null,
      "svg-link": null,
      paragraph: null,
    })
  })

  it("counts an element that only touches the screen as off screen", async () => {
    const { frame } = await openDocumentWithLinks()

    reportIntersection([frame], ON_SCREEN)
    reportIntersection([frame], TOUCHING_THE_SCREEN)

    expect(
      frame.getAttribute(`tabindex`),
      `the tab index touching the screen`,
    ).toBe(`-1`)

    reportIntersection([frame], ON_SCREEN)

    expect(frame.getAttribute(`tabindex`), `the tab index back on screen`).toBe(
      `0`,
    )
  })

  it("stops observing the elements of a document once it is unloaded", async () => {
    const { item, frame, elements } = await openDocumentWithLinks()

    item.unload()
    await firstValueFrom(
      item.watch(`loadStatus`).pipe(
        filter((loadStatus) => loadStatus === `idle`),
        timeout(2000),
      ),
    )

    expect(
      [frame, ...elements].filter((element) =>
        [...intersectionObservers].some((observer) =>
          observer.isObserving(element),
        ),
      ),
    ).toEqual([])
  })
})

/** A text document titled after its spine item's id, but for the second one. */
class TitledTextDocumentRenderer extends TextDocumentRenderer {
  onLoadDocument() {
    const documentLoad$ = super.onLoadDocument()
    const frameDocument = this.getDocumentFrame()?.contentDocument

    if (frameDocument && this.item.index !== 1) {
      frameDocument.title = `Title of ${this.item.id}`
    }

    return documentLoad$
  }
}

const everyItemLoaded = (reader: ReturnType<typeof createFullTestReader>) =>
  firstValueFrom(
    combineLatest(
      reader.spineItemsManager.items.map((item) => item.watch("loadStatus")),
    ).pipe(
      filter((statuses) => statuses.every((status) => status === "loaded")),
    ),
  )

describe("accessibility for screen readers", () => {
  it("names the frame of a spine item after the title of its document", async () => {
    const reader = createFullTestReader({
      getRenderer: () => (props: DocumentRendererParams) =>
        new TitledTextDocumentRenderer(props),
    })
    const [firstItem] = reader.context.manifest.spineItems

    mountTestReader(reader)
    await everyItemLoaded(reader)

    const labelsOfFrames = reader.spineItemsManager.items.map((item) =>
      item.renderer.getDocumentFrame()?.getAttribute("aria-label"),
    )

    expect(labelsOfFrames).toEqual([`Title of ${firstItem?.id}`, null])
  })

  it("makes no landmark of the frame of a spine item", () => {
    expect(createFrameElement(document).hasAttribute("role")).toBe(false)
  })

  it("hides the placeholder of every spine item from screen readers", () => {
    const reader = createFullTestReader()

    mountTestReader(reader)

    const placeholders = reader.spineItemsManager.items.map((item) =>
      item.element.querySelector(`.${PLACEHOLDER_CLASS_NAME}`),
    )

    expect(
      placeholders.map((placeholder) =>
        placeholder?.getAttribute("aria-hidden"),
      ),
    ).toEqual(placeholders.map(() => "true"))
  })
})
