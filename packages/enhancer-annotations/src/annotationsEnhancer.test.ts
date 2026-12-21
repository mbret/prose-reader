// @vitest-environment jsdom
import type { Manifest } from "@prose-reader/core"
import {
  BehaviorSubject,
  firstValueFrom,
  type Observable,
  of,
  Subject,
} from "rxjs"
import { describe, expect, it, onTestFinished, vi } from "vitest"
import { report } from "./report.ts"
import {
  type AnnotationsReader,
  createAnnotationAtRootOfSpineItem,
  createLayoutHold,
  getLoadStatusOfEachSpineItem,
  getSpineItem,
  giveElementsTheViewportSize,
  giveRangesOfFrameOneRect,
  goToSpineItem,
  installAnnotationsReaderTestEnvironment,
  manifest,
  mountAnnotationsReader,
  mountReaderHoldingOneDocument,
  subscriptions,
  TextDocumentRenderer,
} from "./tests/annotationsReader.ts"
import type { Annotation, AnnotationsEnhancerAPI } from "./types.ts"

installAnnotationsReaderTestEnvironment()

type CreateAnnotationParams = Parameters<
  AnnotationsEnhancerAPI["annotations"]["createAnnotation"]
>[0]

/**
 * The document of a frame of the page: an app can mount the reader there,
 * with `ownerDocument`. Its nodes are not instances of the page's `Node`.
 */
const createDocumentOfFrame = () => {
  const frame = document.createElement("iframe")

  document.body.appendChild(frame)

  const frameWindow = frame.contentWindow
  const frameDocument = frame.contentDocument

  if (!frameWindow || !frameDocument)
    throw new Error("the frame has no document")

  // The window of a frame has the type of a window, not of `globalThis`.
  giveElementsTheViewportSize(frameWindow as Window & typeof globalThis)

  return frameDocument
}

/** The parsed cfi of an annotation that the latest list of the enhancer holds. */
const getParsedCfiOfAnnotation = async (
  reader: AnnotationsReader,
  annotationId: string,
) =>
  (await firstValueFrom(reader.annotations.annotations$)).find(
    ({ id }) => id === annotationId,
  )?.parsedCfi

/** Records what `candidates$` emits, from one subscription. */
const observeCandidates = (
  reader: Awaited<ReturnType<typeof mountAnnotationsReader>>,
) => {
  const emissions: boolean[][] = []

  reader.annotations.candidates$.subscribe((candidates) =>
    emissions.push(candidates),
  )

  return emissions
}

describe("candidates$", () => {
  /**
   * Until the first layout ends, the reader has published no pages. A
   * consumer that reads the candidates with `withLatestFrom`, as react-reader's
   * bookmark hook does, needs a value then: from a stream that has emitted
   * nothing, it gets none, and gives no verdict.
   */
  it("emits an empty array while the reader has published no pages, then one candidate per page", async () => {
    const layoutHold = createLayoutHold()
    const reader = await mountAnnotationsReader({
      Renderer: layoutHold.Renderer,
    })

    expect(reader.book.spine.pages.value.pages).toEqual([])

    const emissions = observeCandidates(reader)

    expect(emissions).toEqual([[]])

    layoutHold.release()
    await vi.runAllTimersAsync()

    expect(emissions.at(-1)).toEqual([true, true])
  })

  it("gives one candidate per published page", async () => {
    const reader = await mountAnnotationsReader()

    expect(observeCandidates(reader)).toEqual([[true, true]])
  })
})

/**
 * Reads the highlight elements, which exist from their creation. The empty
 * renderer gives no document to resolve a cfi into, so no rect is drawn here.
 */
const getHighlightElements = (container: Element, annotationId?: string) =>
  Array.from(
    container.querySelectorAll<HTMLElement>(
      annotationId === undefined
        ? "[data-highlight-container]"
        : `[data-highlight-container="${annotationId}"]`,
    ),
  )

const getHighlightedAnnotationIdsBySpineItem = (reader: AnnotationsReader) =>
  reader.book.spineItemsManager.items.map((spineItem) =>
    getHighlightElements(spineItem.containerElement)
      .map((highlightElement) => highlightElement.dataset.highlightContainer)
      .sort(),
  )

const mountReaderWithAnnotationsSubject = async ({
  appObservesTaps,
}: {
  appObservesTaps: boolean
}) => {
  const annotations$ = new BehaviorSubject<Annotation[]>([])
  const reader = await mountAnnotationsReader({ annotations$ })

  if (appObservesTaps) {
    subscriptions.push(reader.annotations.highlightTap$.subscribe())
  }

  expect(
    reader.book.spineItemsManager.items.map(
      (spineItem) => spineItem.value.loadStatus,
    ),
    "the load status of each spine item",
  ).toEqual(["loaded", "loaded"])

  return { reader, annotations$ }
}

/** The annotations that `highlightTap$` emits from now on. */
const recordTappedAnnotations = (reader: AnnotationsReader) => {
  const tappedAnnotations: Annotation[] = []

  subscriptions.push(
    reader.annotations.highlightTap$.subscribe(({ annotation }) => {
      tappedAnnotations.push(annotation)
    }),
  )

  return tappedAnnotations
}

const tapHighlight = (
  reader: AnnotationsReader,
  spineItemIndex: number,
  annotationId: string,
) => {
  const [highlightElement] = getHighlightElements(
    getSpineItem(reader, spineItemIndex).containerElement,
    annotationId,
  )

  if (!highlightElement) {
    throw new Error(
      `no highlight of ${annotationId} in spine item ${spineItemIndex}`,
    )
  }

  // An event of the realm of the element: a reader can be mounted in a frame.
  const MouseEventOfElement =
    highlightElement.ownerDocument.defaultView?.MouseEvent ?? MouseEvent

  highlightElement.dispatchEvent(
    new MouseEventOfElement("click", { bubbles: true }),
  )
}

/** A book of two single pages, other than the one the reader opens first. */
const nextBookManifest: Manifest = {
  ...manifest,
  title: "next",
  spineItems: manifest.spineItems.map((spineItem) => ({
    ...spineItem,
    href: `/next_${spineItem.index}.xhtml`,
    containerUri: `next_${spineItem.index}.xhtml`,
    id: `next-${spineItem.index}`,
  })),
}

const loadNextBook = async (
  reader: AnnotationsReader,
  annotations$?: Observable<Annotation[]>,
) => {
  reader.load(
    {
      manifest: nextBookManifest,
      getResource: () => of(new Response("", { status: 200 })),
    },
    { annotations$ },
  )
  await vi.runAllTimersAsync()
}

/** The ids of each list that `annotations$` emits from now on. */
const recordAnnotationIdsOfEachList = (reader: AnnotationsReader) => {
  const annotationIdsOfEachList: string[][] = []

  subscriptions.push(
    reader.annotations.annotations$.subscribe((annotations) => {
      annotationIdsOfEachList.push(annotations.map(({ id }) => id))
    }),
  )

  return annotationIdsOfEachList
}

describe("the next book", () => {
  const mountReaderShowingTwoAnnotations = async () => {
    const annotationsOfFirstBook$ = new BehaviorSubject<Annotation[]>([])
    const reader = await mountAnnotationsReader({
      annotations$: annotationsOfFirstBook$,
    })

    annotationsOfFirstBook$.next([
      createAnnotationAtRootOfSpineItem(reader, 0, "a0"),
      createAnnotationAtRootOfSpineItem(reader, 1, "a1"),
    ])
    await vi.runAllTimersAsync()

    expect(getHighlightedAnnotationIdsBySpineItem(reader)).toEqual([
      ["a0"],
      ["a1"],
    ])

    return { reader, annotationsOfFirstBook$ }
  }

  it("shows the annotations given with it, read in it, and never those of the previous book", async () => {
    const { reader, annotationsOfFirstBook$ } =
      await mountReaderShowingTwoAnnotations()
    const [, secondItemOfNextBook] = nextBookManifest.spineItems

    if (!secondItemOfNextBook) throw new Error("the next book has no item 1")

    const c1: Annotation = {
      id: "c1",
      cfi: reader.book.cfi.generateRootCfi(secondItemOfNextBook),
    }
    const annotationIdsOfEachList = recordAnnotationIdsOfEachList(reader)

    await loadNextBook(reader, new BehaviorSubject([c1]))

    // The next book starts with no annotation, then shows its own.
    expect(
      annotationIdsOfEachList,
      "the ids of each list of annotations, from the one shown before the load",
    ).toEqual([["a0", "a1"], [], ["c1"]])
    expect(await firstValueFrom(reader.annotations.annotations$)).toEqual([
      { ...c1, parsedCfi: reader.book.cfi.parseCfi(c1.cfi) },
    ])
    expect(getHighlightedAnnotationIdsBySpineItem(reader)).toEqual([[], ["c1"]])
    expect(
      annotationsOfFirstBook$.observed,
      "whether the reader still observes the annotations of the previous book",
    ).toBe(false)
  })

  /** Its annotations can come later, from storage for example. */
  it("shows no annotation of the previous book while its own have not come", async () => {
    const { reader } = await mountReaderShowingTwoAnnotations()
    const annotationsOfNextBook$ = new Subject<Annotation[]>()

    await loadNextBook(reader, annotationsOfNextBook$)

    expect(await firstValueFrom(reader.annotations.annotations$)).toEqual([])
    expect(getHighlightedAnnotationIdsBySpineItem(reader)).toEqual([[], []])

    const [, secondItemOfNextBook] = nextBookManifest.spineItems

    if (!secondItemOfNextBook) throw new Error("the next book has no item 1")

    annotationsOfNextBook$.next([
      { id: "c1", cfi: reader.book.cfi.generateRootCfi(secondItemOfNextBook) },
    ])
    await vi.runAllTimersAsync()

    expect(getHighlightedAnnotationIdsBySpineItem(reader)).toEqual([[], ["c1"]])
  })

  it("shows no annotation when it is loaded without annotations", async () => {
    const { reader, annotationsOfFirstBook$ } =
      await mountReaderShowingTwoAnnotations()

    await loadNextBook(reader)

    expect(await firstValueFrom(reader.annotations.annotations$)).toEqual([])
    expect(getHighlightedAnnotationIdsBySpineItem(reader)).toEqual([[], []])
    expect(annotationsOfFirstBook$.observed).toBe(false)
  })
})

/**
 * The highlights do not depend on whether the app observes the taps on them:
 * react-reader does, an app that only shows highlights does not.
 */
describe.each([{ appObservesTaps: false }, { appObservesTaps: true }])(
  "highlights, when the app observes taps: $appObservesTaps",
  ({ appObservesTaps }) => {
    it("has one highlight for each annotation of a spine item after each change of the list of annotations", async () => {
      const { reader, annotations$ } = await mountReaderWithAnnotationsSubject({
        appObservesTaps,
      })
      const a0 = createAnnotationAtRootOfSpineItem(reader, 0, "a0")
      const b0 = createAnnotationAtRootOfSpineItem(reader, 0, "b0")
      const a1 = createAnnotationAtRootOfSpineItem(reader, 1, "a1")
      const a0MovedToSpineItem1 = createAnnotationAtRootOfSpineItem(
        reader,
        1,
        "a0",
      )

      const steps: {
        annotations: Annotation[]
        highlightedAnnotationIdsBySpineItem: string[][]
      }[] = [
        {
          annotations: [a0],
          highlightedAnnotationIdsBySpineItem: [["a0"], []],
        },
        {
          annotations: [a0, b0, a1],
          highlightedAnnotationIdsBySpineItem: [["a0", "b0"], ["a1"]],
        },
        {
          annotations: [{ ...a0, highlightColor: "red", notes: "a note" }, a1],
          highlightedAnnotationIdsBySpineItem: [["a0"], ["a1"]],
        },
        {
          annotations: [a1, a0MovedToSpineItem1],
          highlightedAnnotationIdsBySpineItem: [[], ["a0", "a1"]],
        },
        {
          annotations: [a1, { ...a1, highlightColor: "red" }],
          highlightedAnnotationIdsBySpineItem: [[], ["a1"]],
        },
        { annotations: [], highlightedAnnotationIdsBySpineItem: [[], []] },
      ]

      for (const {
        annotations,
        highlightedAnnotationIdsBySpineItem,
      } of steps) {
        annotations$.next(annotations)
        await vi.runAllTimersAsync()

        expect(
          getHighlightedAnnotationIdsBySpineItem(reader),
          `the highlights of each spine item, for the annotations ${annotations.map(({ id }) => id).join(", ") || "none"}`,
        ).toEqual(highlightedAnnotationIdsBySpineItem)
      }
    })

    /**
     * A highlight made again would have no rect until the next render, so
     * each change of the list would make it blink.
     */
    it("keeps the element of a highlight when the entry of its annotation changes", async () => {
      const { reader, annotations$ } = await mountReaderWithAnnotationsSubject({
        appObservesTaps,
      })
      const spineItem0 = getSpineItem(reader, 0)
      const a0 = createAnnotationAtRootOfSpineItem(reader, 0, "a0")

      annotations$.next([a0])
      await vi.runAllTimersAsync()

      const [highlightElementBeforeChange] = getHighlightElements(
        spineItem0.containerElement,
        "a0",
      )

      expect(highlightElementBeforeChange).toBeDefined()

      annotations$.next([{ ...a0, highlightColor: "red" }])
      await vi.runAllTimersAsync()

      const highlightElementsAfterChange = getHighlightElements(
        spineItem0.containerElement,
        "a0",
      )

      expect(highlightElementsAfterChange).toHaveLength(1)
      expect(highlightElementsAfterChange[0]).toBe(highlightElementBeforeChange)
    })

    it("keeps an annotation whose cfi cannot be read, in no spine item, and highlights the others", async () => {
      const { reader, annotations$ } = await mountReaderWithAnnotationsSubject({
        appObservesTaps,
      })

      annotations$.next([
        createAnnotationAtRootOfSpineItem(reader, 0, "a0"),
        { id: "unreadable", cfi: "not a cfi" },
        createAnnotationAtRootOfSpineItem(reader, 1, "a1"),
      ])
      await vi.runAllTimersAsync()

      const readAnnotations = await firstValueFrom(
        reader.annotations.annotations$,
      )

      expect({
        readAnnotations: readAnnotations.map(({ id, parsedCfi }) => ({
          id,
          itemIndex: parsedCfi?.itemIndex,
          isCfiRange: parsedCfi?.isCfiRange,
        })),
        highlightedAnnotationIdsBySpineItem:
          getHighlightedAnnotationIdsBySpineItem(reader),
      }).toEqual({
        readAnnotations: [
          { id: "a0", itemIndex: 0, isCfiRange: false },
          { id: "unreadable", itemIndex: undefined, isCfiRange: undefined },
          { id: "a1", itemIndex: 1, isCfiRange: false },
        ],
        highlightedAnnotationIdsBySpineItem: [["a0"], ["a1"]],
      })
    })

    it("annotations$ parses the cfi of an annotation once, while the lists hold it", async () => {
      const { reader, annotations$ } = await mountReaderWithAnnotationsSubject({
        appObservesTaps,
      })
      const parseCfi = vi.spyOn(reader.book.cfi, "parseCfi")
      const a0 = createAnnotationAtRootOfSpineItem(reader, 0, "a0")
      const a1 = createAnnotationAtRootOfSpineItem(reader, 1, "a1")

      annotations$.next([a0])
      await vi.runAllTimersAsync()
      annotations$.next([{ ...a0, notes: "a note" }, a1])
      await vi.runAllTimersAsync()

      const [readA0] = await firstValueFrom(reader.annotations.annotations$)
      const readsOfA0 = parseCfi.mock.calls.flatMap(([cfi], index) =>
        cfi === a0.cfi ? [parseCfi.mock.results[index]?.value] : [],
      )

      expect(readsOfA0).toHaveLength(1)
      expect(readA0?.parsedCfi).toBe(readsOfA0[0])
    })

    it("parses a cfi that cannot be parsed, and warns of it, once while the lists hold it", async () => {
      const { reader, annotations$ } = await mountReaderWithAnnotationsSubject({
        appObservesTaps,
      })
      const parseCfi = vi.spyOn(reader.book.cfi, "parseCfi")
      const warn = vi.spyOn(report, "warn").mockImplementation(() => {})

      onTestFinished(() => warn.mockRestore())

      const unreadable: Annotation = { id: "unreadable", cfi: "not a cfi" }

      annotations$.next([unreadable])
      await vi.runAllTimersAsync()
      annotations$.next([{ ...unreadable, notes: "a note" }])
      await vi.runAllTimersAsync()

      expect(
        parseCfi.mock.calls.filter(([cfi]) => cfi === unreadable.cfi),
      ).toHaveLength(1)
      expect(warn).toHaveBeenCalledExactlyOnceWith(
        expect.stringContaining(unreadable.cfi),
      )
    })

    it("gives the annotations that share a cfi one parsed cfi, which the next lists keep", async () => {
      const { reader, annotations$ } = await mountReaderWithAnnotationsSubject({
        appObservesTaps,
      })
      const parseCfi = vi.spyOn(reader.book.cfi, "parseCfi")
      const a0 = createAnnotationAtRootOfSpineItem(reader, 0, "a0")
      const b0 = { ...a0, id: "b0" }

      annotations$.next([a0, b0])
      await vi.runAllTimersAsync()

      const firstList = await firstValueFrom(reader.annotations.annotations$)

      annotations$.next([{ ...a0 }, { ...b0 }])
      await vi.runAllTimersAsync()

      const nextList = await firstValueFrom(reader.annotations.annotations$)
      const [parsedCfiOfSharedCfi] = parseCfi.mock.results.flatMap(
        ({ value }, index) =>
          parseCfi.mock.calls[index]?.[0] === a0.cfi ? [value] : [],
      )

      expect(
        parseCfi.mock.calls.filter(([cfi]) => cfi === a0.cfi),
      ).toHaveLength(1)
      expect(
        [...firstList, ...nextList].map(
          ({ parsedCfi }) => parsedCfi === parsedCfiOfSharedCfi,
        ),
      ).toEqual([true, true, true, true])
    })

    it("removes the highlights of a spine item whose document unloads, and makes them from the latest list when it loads again", async () => {
      const { reader, annotations$ } = await mountReaderHoldingOneDocument({
        appObservesTaps,
      })
      const a0 = createAnnotationAtRootOfSpineItem(reader, 0, "a0")
      const b0 = createAnnotationAtRootOfSpineItem(reader, 0, "b0")
      const a1 = createAnnotationAtRootOfSpineItem(reader, 1, "a1")

      annotations$.next([a0, a1])
      await vi.runAllTimersAsync()

      expect(getHighlightedAnnotationIdsBySpineItem(reader)).toEqual([
        ["a0"],
        [],
      ])

      await goToSpineItem(reader, 1)

      expect(getLoadStatusOfEachSpineItem(reader)).toEqual(["idle", "loaded"])
      expect(getHighlightedAnnotationIdsBySpineItem(reader)).toEqual([
        [],
        ["a1"],
      ])

      annotations$.next([a0, b0, a1])
      await vi.runAllTimersAsync()
      await goToSpineItem(reader, 0)

      expect(getLoadStatusOfEachSpineItem(reader)).toEqual(["loaded", "idle"])
      expect(getHighlightedAnnotationIdsBySpineItem(reader)).toEqual([
        ["a0", "b0"],
        [],
      ])
    })

    it("stops observing the annotations and removes every highlight once the reader is destroyed", async () => {
      const { reader, annotations$ } = await mountReaderWithAnnotationsSubject({
        appObservesTaps,
      })

      annotations$.next([
        createAnnotationAtRootOfSpineItem(reader, 0, "a0"),
        createAnnotationAtRootOfSpineItem(reader, 1, "a1"),
      ])
      await vi.runAllTimersAsync()

      expect(getHighlightedAnnotationIdsBySpineItem(reader)).toEqual([
        ["a0"],
        ["a1"],
      ])

      // The reader removes its spine items from the page as it is destroyed.
      const spineItemContainers = reader.book.spineItemsManager.items.map(
        (spineItem) => spineItem.containerElement,
      )

      reader.destroy()

      expect(
        annotations$.observed,
        "whether the reader still observes the annotations",
      ).toBe(false)
      expect(
        spineItemContainers.flatMap((container) =>
          getHighlightElements(container),
        ),
      ).toEqual([])
    })
  },
)

/**
 * An annotation over characters of the paragraph of a spine item that the
 * text renderer has loaded.
 */
const createAnnotationOverText = (
  reader: AnnotationsReader,
  {
    spineItemIndex,
    id,
    start,
    end,
  }: { spineItemIndex: number; id: string; start: number; end: number },
): Annotation => {
  const spineItem = getSpineItem(reader, spineItemIndex)
  const text = spineItem.loadedDocument?.querySelector("p")?.firstChild

  if (!text) throw new Error(`spine item ${spineItemIndex} has no text`)

  const range = text.ownerDocument?.createRange()

  if (!range) throw new Error("the text has no document")

  range.setStart(text, start)
  range.setEnd(text, end)

  return {
    id,
    cfi: reader.book.cfi.generateCfiFromRange(range, spineItem.item),
  }
}

const getRectElementsOfHighlight = (
  reader: AnnotationsReader,
  spineItemIndex: number,
  annotationId: string,
) =>
  Array.from(
    getSpineItem(
      reader,
      spineItemIndex,
    ).containerElement.querySelectorAll<HTMLElement>(
      `[data-highlight-rect="${annotationId}"]`,
    ),
  )

const getOnlyRectElementOfHighlight = (
  reader: AnnotationsReader,
  spineItemIndex: number,
  annotationId: string,
) => {
  const rectElements = getRectElementsOfHighlight(
    reader,
    spineItemIndex,
    annotationId,
  )
  const [rectElement] = rectElements

  if (rectElements.length !== 1 || !rectElement) {
    throw new Error(
      `${annotationId} has ${rectElements.length} rect elements, not 1`,
    )
  }

  return rectElement
}

/** The element of a rect that paints the color of the highlight. */
const getColorOfRectElement = (rectElement: HTMLElement) =>
  rectElement.querySelector("div")?.style.backgroundColor

/**
 * An app can give its annotations through a source that does not replay, once
 * the reader exists. The documents load later, and need that list.
 */
it("shows the annotations that a source with no replay gave before the documents loaded", async () => {
  const annotations$ = new Subject<Annotation[]>()
  const mountedReader = mountAnnotationsReader({ annotations$ })

  // A cfi of the first spine item, written by hand: the reader that would
  // make one is still mounting.
  annotations$.next([{ id: "a0", cfi: "epubcfi(/6/2!/4/2)" }])

  const reader = await mountedReader

  expect(getHighlightedAnnotationIdsBySpineItem(reader)).toEqual([["a0"], []])
})

describe("drawing", () => {
  /** The content of a loaded document does not change. */
  it("resolves the cfi of a highlight once per document, and again only when the cfi changes", async () => {
    const annotations$ = new BehaviorSubject<Annotation[]>([])
    const reader = await mountAnnotationsReader({
      Renderer: TextDocumentRenderer,
      annotations$,
    })

    giveRangesOfFrameOneRect(reader, 0)

    const resolveCfi = vi.spyOn(reader.book.cfi, "resolveCfi")
    /**
     * The resolutions of the parsed cfi of `a0` that the enhancer holds. A
     * highlight that parsed the cfi again would resolve another object.
     */
    const countResolutionsOfParsedCfiOfA0 = async () => {
      const parsedCfi = await getParsedCfiOfAnnotation(reader, "a0")

      return resolveCfi.mock.calls.filter(([call]) => call === parsedCfi).length
    }
    const annotation = createAnnotationOverText(reader, {
      spineItemIndex: 0,
      id: "a0",
      start: 2,
      end: 11,
    })
    const annotationOverOtherText = createAnnotationOverText(reader, {
      spineItemIndex: 0,
      id: "a0",
      start: 12,
      end: 16,
    })

    annotations$.next([annotation])
    await vi.runAllTimersAsync()

    const [rectElementOfFirstRender] = getRectElementsOfHighlight(
      reader,
      0,
      "a0",
    )

    expect(rectElementOfFirstRender).toBeDefined()

    annotations$.next([{ ...annotation, highlightColor: "red" }])
    await vi.runAllTimersAsync()
    reader.layout()
    await vi.runAllTimersAsync()

    const [rectElementOfLastRender] = getRectElementsOfHighlight(
      reader,
      0,
      "a0",
    )

    expect(
      rectElementOfLastRender,
      "the rect element of the last render, which draws a new one",
    ).not.toBe(rectElementOfFirstRender)
    expect(await countResolutionsOfParsedCfiOfA0()).toBe(1)

    annotations$.next([annotationOverOtherText])
    await vi.runAllTimersAsync()

    expect(await countResolutionsOfParsedCfiOfA0()).toBe(1)
    expect(getRectElementsOfHighlight(reader, 0, "a0")).toHaveLength(1)
  })

  it("draws a change of one highlight at once, and keeps the rect elements of the others", async () => {
    const annotations$ = new BehaviorSubject<Annotation[]>([])
    const reader = await mountAnnotationsReader({
      Renderer: TextDocumentRenderer,
      annotations$,
    })

    giveRangesOfFrameOneRect(reader, 0)

    const a0 = createAnnotationOverText(reader, {
      spineItemIndex: 0,
      id: "a0",
      start: 2,
      end: 11,
    })
    const b0 = createAnnotationOverText(reader, {
      spineItemIndex: 0,
      id: "b0",
      start: 12,
      end: 16,
    })

    annotations$.next([a0, b0])
    await vi.runAllTimersAsync()

    const rectElementOfA0 = getOnlyRectElementOfHighlight(reader, 0, "a0")
    const rectElementOfB0 = getOnlyRectElementOfHighlight(reader, 0, "b0")

    annotations$.next([a0, { ...b0, highlightColor: "red" }])

    expect(
      getColorOfRectElement(rectElementOfB0),
      "the color of b0, with no wait for a timer",
    ).toBe("red")

    await vi.runAllTimersAsync()

    expect(getOnlyRectElementOfHighlight(reader, 0, "a0")).toBe(rectElementOfA0)
    expect(getOnlyRectElementOfHighlight(reader, 0, "b0")).toBe(rectElementOfB0)
  })

  it("marks the rect elements of the selected annotation, and of an annotation with notes, without drawing them again", async () => {
    const annotations$ = new BehaviorSubject<Annotation[]>([])
    const reader = await mountAnnotationsReader({
      Renderer: TextDocumentRenderer,
      annotations$,
    })

    giveRangesOfFrameOneRect(reader, 0)

    const a0 = createAnnotationOverText(reader, {
      spineItemIndex: 0,
      id: "a0",
      start: 2,
      end: 11,
    })

    annotations$.next([a0])
    await vi.runAllTimersAsync()

    const rectElement = getOnlyRectElementOfHighlight(reader, 0, "a0")

    expect(rectElement.style.borderTopColor).toBe("transparent")
    expect(rectElement.textContent).toBe("")

    annotations$.next([{ ...a0, selected: true, notes: "a note" }])
    await vi.runAllTimersAsync()

    expect(getOnlyRectElementOfHighlight(reader, 0, "a0")).toBe(rectElement)
    expect(rectElement.style.borderTopColor).toBe("red")
    expect(rectElement.textContent).toBe("📝")

    annotations$.next([a0])
    await vi.runAllTimersAsync()

    expect(getOnlyRectElementOfHighlight(reader, 0, "a0")).toBe(rectElement)
    expect(rectElement.style.borderTopColor).toBe("transparent")
    expect(rectElement.textContent).toBe("")
  })

  /** While a document loads, no cfi resolves in it. */
  it("draws a highlight once its document has loaded, and tries nothing while it loads", async () => {
    const { reader, annotations$ } = await mountReaderHoldingOneDocument({
      appObservesTaps: false,
      Renderer: TextDocumentRenderer,
    })

    // The cfi of a text of spine item 1 comes from its document.
    await goToSpineItem(reader, 1)

    const annotation = createAnnotationOverText(reader, {
      spineItemIndex: 1,
      id: "a1",
      start: 2,
      end: 11,
    })

    await goToSpineItem(reader, 0)

    expect(getLoadStatusOfEachSpineItem(reader)).toEqual(["loaded", "idle"])

    let letLoadFinish = () => {}
    const loadMayFinish = new Promise<void>((resolve) => {
      letLoadFinish = resolve
    })

    reader.hookManager.register("item.onDocumentLoad", async ({ itemId }) => {
      if (itemId !== getSpineItem(reader, 1).item.id) return

      giveRangesOfFrameOneRect(reader, 1)
      await loadMayFinish
    })

    const resolveCfi = vi.spyOn(reader.book.cfi, "resolveCfi")

    annotations$.next([annotation])
    reader.navigation.goToSpineItem({ indexOrId: 1 })
    await vi.runAllTimersAsync()
    reader.layout()
    await vi.runAllTimersAsync()

    expect(getSpineItem(reader, 1).value.loadStatus).toBe("loading")

    const parsedCfi = await getParsedCfiOfAnnotation(reader, "a1")

    expect(
      resolveCfi.mock.calls.some(([call]) => call === parsedCfi),
      "whether the cfi of the highlight resolved while its document loaded",
    ).toBe(false)
    expect(getRectElementsOfHighlight(reader, 1, "a1")).toHaveLength(0)

    letLoadFinish()
    await vi.runAllTimersAsync()

    expect(getSpineItem(reader, 1).value.loadStatus).toBe("loaded")
    expect(getRectElementsOfHighlight(reader, 1, "a1")).toHaveLength(1)
  })
})

describe("highlightTap$", () => {
  it("emits the taps of a reader mounted in the document of a frame", async () => {
    const annotations$ = new BehaviorSubject<Annotation[]>([])
    const reader = await mountAnnotationsReader({
      annotations$,
      ownerDocument: createDocumentOfFrame(),
    })
    const tappedAnnotations = recordTappedAnnotations(reader)
    const a0 = createAnnotationAtRootOfSpineItem(reader, 0, "a0")

    annotations$.next([a0])
    await vi.runAllTimersAsync()

    expect(getHighlightedAnnotationIdsBySpineItem(reader)).toEqual([["a0"], []])

    tapHighlight(reader, 0, "a0")

    expect(tappedAnnotations).toEqual([
      { ...a0, parsedCfi: reader.book.cfi.parseCfi(a0.cfi) },
    ])
  })

  it("completes when the reader is destroyed", async () => {
    const { reader } = await mountReaderWithAnnotationsSubject({
      appObservesTaps: false,
    })
    const highlightTapSubscription =
      reader.annotations.highlightTap$.subscribe()

    subscriptions.push(highlightTapSubscription)
    reader.destroy()

    expect(highlightTapSubscription.closed).toBe(true)
  })

  it("emits the annotation of the tapped highlight, as the latest list gives it", async () => {
    const { reader, annotations$ } = await mountReaderWithAnnotationsSubject({
      appObservesTaps: false,
    })
    const tappedAnnotations = recordTappedAnnotations(reader)
    const a0 = createAnnotationAtRootOfSpineItem(reader, 0, "a0")

    annotations$.next([a0])
    await vi.runAllTimersAsync()
    annotations$.next([{ ...a0, notes: "a note" }])
    await vi.runAllTimersAsync()

    tapHighlight(reader, 0, "a0")

    expect(tappedAnnotations).toEqual([
      { ...a0, notes: "a note", parsedCfi: reader.book.cfi.parseCfi(a0.cfi) },
    ])
  })

  it("emits the last entry of an id that the list holds more than once", async () => {
    const { reader, annotations$ } = await mountReaderWithAnnotationsSubject({
      appObservesTaps: false,
    })
    const tappedAnnotations = recordTappedAnnotations(reader)
    const a0 = createAnnotationAtRootOfSpineItem(reader, 0, "a0")

    annotations$.next([
      { ...a0, notes: "first entry" },
      { ...a0, notes: "last entry" },
    ])
    await vi.runAllTimersAsync()

    tapHighlight(reader, 0, "a0")

    expect(tappedAnnotations).toEqual([
      {
        ...a0,
        notes: "last entry",
        parsedCfi: reader.book.cfi.parseCfi(a0.cfi),
      },
    ])
  })

  it("emits the taps on the highlights of a spine item whose document loads after the subscription", async () => {
    const { reader, annotations$ } = await mountReaderHoldingOneDocument({
      appObservesTaps: false,
    })
    const tappedAnnotations = recordTappedAnnotations(reader)
    const a0 = createAnnotationAtRootOfSpineItem(reader, 0, "a0")
    const b0 = createAnnotationAtRootOfSpineItem(reader, 0, "b0")
    const a1 = createAnnotationAtRootOfSpineItem(reader, 1, "a1")

    annotations$.next([a0, a1])
    await vi.runAllTimersAsync()
    await goToSpineItem(reader, 1)

    expect(getLoadStatusOfEachSpineItem(reader)).toEqual(["idle", "loaded"])

    tapHighlight(reader, 1, "a1")

    annotations$.next([a0, b0, a1])
    await vi.runAllTimersAsync()
    await goToSpineItem(reader, 0)

    expect(getLoadStatusOfEachSpineItem(reader)).toEqual(["loaded", "idle"])

    tapHighlight(reader, 0, "b0")

    expect(tappedAnnotations).toEqual([
      { ...a1, parsedCfi: reader.book.cfi.parseCfi(a1.cfi) },
      { ...b0, parsedCfi: reader.book.cfi.parseCfi(b0.cfi) },
    ])
  })
})

/**
 * Selects text in the document of an item and releases the pointer, as a user
 * does. The reader then holds the selection, the event that ended it and the
 * item, in `reader.selection.getSelection()`.
 */
const selectTextAndRelease = async (
  reader: Awaited<ReturnType<typeof mountAnnotationsReader>>,
  itemIndex: number,
) => {
  const frameDocument = reader.book.spineItemsManager
    .get(itemIndex)
    ?.renderer.getDocumentFrame()?.contentDocument
  const frameWindow = frameDocument?.defaultView
  const text = frameDocument?.querySelector("p")?.firstChild

  if (!frameDocument || !frameWindow || !text) {
    throw new Error(`item ${itemIndex} has no text to select`)
  }

  frameDocument.getSelection()?.setBaseAndExtent(text, 2, text, 11)
  frameDocument.dispatchEvent(new frameWindow.PointerEvent("pointerdown"))
  frameDocument.dispatchEvent(new frameWindow.PointerEvent("pointerup"))
  await vi.runAllTimersAsync()

  const selection = reader.selection.getSelection()

  if (selection?.type !== "over") {
    throw new Error("the reader holds no released selection")
  }

  return selection
}

class TwoParagraphsTextDocumentRenderer extends TextDocumentRenderer {
  protected readonly documentBodyHtml =
    `<p>First paragraph.</p><p>Second paragraph.</p>`
}

/**
 * An app stores what `createAnnotation` returns, in IndexedDB or through
 * `postMessage`, which copy a value with the structured clone algorithm. A
 * browser cannot clone an event or a selection, so the result holds strings
 * only: a cfi and, for a selection, its text. The app gives it its id.
 *
 * The tests compare the keys of the result, not whether it clones: jsdom
 * clones its events like plain objects, so a clone would succeed here with
 * the event in the result.
 */
describe("createAnnotation", () => {
  it("annotates a selection with a range cfi and the selected text, and neither an id nor anything of the selection itself", async () => {
    const reader = await mountAnnotationsReader({
      Renderer: TextDocumentRenderer,
    })
    // The whole value the reader holds, event included, as an app may pass it.
    const selection = await selectTextAndRelease(reader, 0)

    const annotation = reader.annotations.createAnnotation(selection)

    expect(annotation).toStrictEqual({
      cfi: expect.any(String),
      highlightedText: "paragraph",
    })
    expect(reader.book.cfi.parseCfi(annotation?.cfi ?? "")).toMatchObject({
      itemIndex: 0,
      isCfiRange: true,
    })
  })

  /**
   * An app that compares the text it stored with the passage at the cfi
   * reads that passage with `range.toString()`. jsdom gives a selection the
   * same text, so `tests/highlights` in `apps/tests` checks in browsers that
   * the text is not the selection's.
   */
  it("gives the text of the range that its cfi resolves to, with nothing added between two paragraphs", async () => {
    const reader = await mountAnnotationsReader({
      Renderer: TwoParagraphsTextDocumentRenderer,
    })
    const frameDocument = getSpineItem(reader, 0).renderer.getDocumentFrame()
      ?.contentDocument
    const [firstText, secondText] = [
      ...(frameDocument?.querySelectorAll("p") ?? []),
    ].map((paragraph) => paragraph.firstChild)
    const selection = frameDocument?.getSelection()

    if (!firstText || !secondText || !selection) {
      throw new Error("the first item has no two paragraphs to select")
    }

    selection.setBaseAndExtent(firstText, 6, secondText, 6)

    const annotation = reader.annotations.createAnnotation({
      itemIndex: 0,
      selection,
    })

    expect({
      highlightedText: annotation?.highlightedText,
      textOfRangeAtCfi: reader.book.cfi
        .resolveCfi(reader.book.cfi.parseCfi(annotation?.cfi ?? ""))
        .range?.toString(),
    }).toEqual({
      highlightedText: "paragraph.Second",
      textOfRangeAtCfi: "paragraph.Second",
    })
  })

  it("annotates a page with the cfi of its item, and neither an id, a text nor the page index", async () => {
    const reader = await mountAnnotationsReader({
      Renderer: TextDocumentRenderer,
    })

    const annotation = reader.annotations.createAnnotation({
      absolutePageIndex: 1,
    })

    expect(annotation).toStrictEqual({
      cfi: expect.any(String),
    })
    expect(reader.book.cfi.parseCfi(annotation?.cfi ?? "")).toMatchObject({
      itemIndex: 1,
      isCfiRange: false,
    })
  })

  /**
   * The selection the reader holds is the live one of the document. The user
   * can clear it before the app annotates it.
   */
  it("takes a selection with its spine item, or a page, and nothing between", () => {
    const selection = document.getSelection()

    if (!selection) throw new Error("the document has no selection")

    const ofSelection: CreateAnnotationParams = { itemIndex: 0, selection }
    const ofPage: CreateAnnotationParams = { absolutePageIndex: 0 }
    // @ts-expect-error a page with a selection is neither form
    const ofPageWithSelection: CreateAnnotationParams = {
      absolutePageIndex: 0,
      selection,
    }
    // @ts-expect-error a spine item with no selection is neither form
    const ofItem: CreateAnnotationParams = { itemIndex: 0 }

    // The type check is the test: the values only exist to be checked.
    expect([ofSelection, ofPage, ofPageWithSelection, ofItem]).toHaveLength(4)
  })

  it("annotates nothing when the selection holds no range", async () => {
    const reader = await mountAnnotationsReader({
      Renderer: TextDocumentRenderer,
    })
    const selected = await selectTextAndRelease(reader, 0)

    selected.selection.removeAllRanges()

    expect(reader.annotations.createAnnotation(selected)).toBeUndefined()
  })
})
