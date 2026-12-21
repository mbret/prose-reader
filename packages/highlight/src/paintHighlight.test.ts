// @vitest-environment jsdom
import type { Reader } from "@prose-reader/core"
import {
  BehaviorSubject,
  type Observable,
  of,
  Subject,
  type Subscription,
} from "rxjs"
import { afterEach, describe, expect, it, vi } from "vitest"
import {
  type Highlight,
  type HighlightElements,
  paintHighlight,
} from "./paintHighlight.ts"
import {
  getBook,
  getCharactersOfBoxes,
  getLoadStatusOfEachSpineItem,
  getSpineItem,
  goToSpineItem,
  installHighlightReaderTestEnvironment,
  mountReader,
  parseCfiOfCharacters,
} from "./tests/highlightReader.ts"

installHighlightReaderTestEnvironment()

const subscriptions: Subscription[] = []

afterEach(() => {
  for (const subscription of subscriptions.splice(0)) subscription.unsubscribe()
})

/**
 * Paints the highlight, and records each emission of the paint in the mock
 * it returns.
 */
const observePaint = (reader: Reader, highlight$: Observable<Highlight>) => {
  const onElementsDrawn = vi.fn<(elements: HighlightElements) => void>()
  const onComplete = vi.fn()
  const subscription = paintHighlight(reader, highlight$).subscribe({
    next: onElementsDrawn,
    complete: onComplete,
  })

  subscriptions.push(subscription)

  return { onElementsDrawn, onComplete, subscription }
}

const getLatestElements = (
  onElementsDrawn: ReturnType<typeof observePaint>["onElementsDrawn"],
) => {
  const latestElements = onElementsDrawn.mock.lastCall?.[0]

  if (!latestElements) throw new Error("the highlight drew nothing")

  return latestElements
}

const getColorElement = (box: HTMLElement | undefined) => {
  const colorElement = box?.firstElementChild

  if (!(colorElement instanceof HTMLElement)) {
    throw new Error("the box has no element of its color")
  }

  return colorElement
}

describe("paintHighlight", () => {
  it("paints a box over the text of its range, in its spine item, over the document of that spine item", async () => {
    const reader = await mountReader()
    const spineItem1 = getSpineItem(reader, 1)
    const { onElementsDrawn } = observePaint(
      reader,
      of({
        parsedCfi: parseCfiOfCharacters(reader, {
          spineItemIndex: 1,
          start: 2,
          end: 11,
        }),
        color: "red",
      }),
    )

    const { container, boxes } = getLatestElements(onElementsDrawn)
    const colorElement = getColorElement(boxes[0])

    expect(onElementsDrawn).toHaveBeenCalledTimes(1)
    expect(container.parentElement).toBe(spineItem1.containerElement)
    expect(container.style.pointerEvents).toBe("none")
    expect(Array.from(container.children)).toEqual(boxes)
    expect(getCharactersOfBoxes(boxes)).toEqual([{ start: 2, end: 11 }])
    expect({
      backgroundColor: colorElement.style.backgroundColor,
      opacity: colorElement.style.opacity,
      pointerEvents: boxes[0]?.style.pointerEvents,
    }).toEqual({ backgroundColor: "red", opacity: "0.4", pointerEvents: "" })
  })

  it("paints in the call that subscribes when its document is laid out", async () => {
    const reader = await mountReader()
    const parsedCfi = parseCfiOfCharacters(reader, {
      spineItemIndex: 0,
      start: 0,
      end: 1,
    })

    expect(getSpineItem(reader, 0).value.isReady).toBe(true)

    const { onElementsDrawn } = observePaint(
      reader,
      of({ parsedCfi, color: "red" }),
    )

    expect(onElementsDrawn).toHaveBeenCalledTimes(1)
  })

  it("paints a container and no box for a cfi that is not a range", async () => {
    const reader = await mountReader()
    const parsedCfi = getBook(reader).cfi.parseCfi(
      getBook(reader).cfi.generateRootCfi(getSpineItem(reader, 0).item),
    )

    if (!parsedCfi) throw new Error("the root cfi cannot be parsed")

    const { onElementsDrawn } = observePaint(
      reader,
      of({ parsedCfi, color: "red" }),
    )
    const { container, boxes } = getLatestElements(onElementsDrawn)

    expect(container.isConnected).toBe(true)
    expect(boxes).toEqual([])
  })

  it("paints nothing while its document loads, and paints once the document is loaded and laid out", async () => {
    const reader = await mountReader({ numberOfAdjacentSpineItemToPreLoad: 0 })

    await goToSpineItem(reader, 1)

    const parsedCfi = parseCfiOfCharacters(reader, {
      spineItemIndex: 1,
      start: 2,
      end: 11,
    })

    await goToSpineItem(reader, 0)

    const loadMayEnd = Promise.withResolvers<void>()

    reader.hookManager.register("item.onDocumentLoad", async ({ itemId }) => {
      if (itemId === getSpineItem(reader, 1).item.id) await loadMayEnd.promise
    })

    const { onElementsDrawn } = observePaint(
      reader,
      of({ parsedCfi, color: "red" }),
    )

    reader.navigation.goToSpineItem({ indexOrId: 1 })
    await vi.runAllTimersAsync()
    reader.layout()
    await vi.runAllTimersAsync()

    expect(getSpineItem(reader, 1).value.loadStatus).toBe("loading")
    expect(onElementsDrawn).not.toHaveBeenCalled()

    loadMayEnd.resolve()
    await vi.runAllTimersAsync()

    expect(getLoadStatusOfEachSpineItem(reader)).toEqual(["idle", "loaded"])
    expect(
      getCharactersOfBoxes(getLatestElements(onElementsDrawn).boxes),
    ).toEqual([{ start: 2, end: 11 }])
  })

  it("removes the highlight when its document unloads, and paints it again each time the document loads", async () => {
    const reader = await mountReader({ numberOfAdjacentSpineItemToPreLoad: 0 })
    const { onElementsDrawn, onComplete } = observePaint(
      reader,
      of({
        parsedCfi: parseCfiOfCharacters(reader, {
          spineItemIndex: 0,
          start: 2,
          end: 11,
        }),
        color: "red",
      }),
    )
    const { container: containerOfFirstLoad } =
      getLatestElements(onElementsDrawn)

    await goToSpineItem(reader, 1)

    expect(getLoadStatusOfEachSpineItem(reader)).toEqual(["idle", "loaded"])
    expect(containerOfFirstLoad.isConnected).toBe(false)

    await goToSpineItem(reader, 0)

    const { container, boxes } = getLatestElements(onElementsDrawn)

    expect(getLoadStatusOfEachSpineItem(reader)).toEqual(["loaded", "idle"])
    expect(container.parentElement).toBe(
      getSpineItem(reader, 0).containerElement,
    )
    expect(getCharactersOfBoxes(boxes)).toEqual([{ start: 2, end: 11 }])
    expect(onComplete).not.toHaveBeenCalled()
  })

  it("paints the latest highlight of a source that completed, once its document loads and each time it loads again", async () => {
    const reader = await mountReader({ numberOfAdjacentSpineItemToPreLoad: 0 })

    await goToSpineItem(reader, 1)

    const parsedCfi = parseCfiOfCharacters(reader, {
      spineItemIndex: 1,
      start: 2,
      end: 11,
    })

    await goToSpineItem(reader, 0)

    const highlight$ = new Subject<Highlight>()
    const { onElementsDrawn, onComplete } = observePaint(reader, highlight$)

    highlight$.next({ parsedCfi, color: "red" })
    highlight$.complete()
    await goToSpineItem(reader, 1)

    expect(getLoadStatusOfEachSpineItem(reader)).toEqual(["idle", "loaded"])
    expect(
      getCharactersOfBoxes(getLatestElements(onElementsDrawn).boxes),
    ).toEqual([{ start: 2, end: 11 }])

    const { container: containerOfFirstLoad } =
      getLatestElements(onElementsDrawn)

    await goToSpineItem(reader, 0)
    await goToSpineItem(reader, 1)

    const { container, boxes } = getLatestElements(onElementsDrawn)

    expect(container).not.toBe(containerOfFirstLoad)
    expect(container.isConnected).toBe(true)
    expect(getCharactersOfBoxes(boxes)).toEqual([{ start: 2, end: 11 }])
    expect(onComplete).not.toHaveBeenCalled()
  })

  it("draws its boxes again after each layout of its spine item, and not after a layout of another spine item only", async () => {
    const reader = await mountReader({
      numberOfSpineItems: 3,
      numberOfAdjacentSpineItemToPreLoad: 1,
    })
    const { onElementsDrawn } = observePaint(
      reader,
      of({
        parsedCfi: parseCfiOfCharacters(reader, {
          spineItemIndex: 0,
          start: 2,
          end: 11,
        }),
        color: "red",
      }),
    )
    const [boxOfFirstDraw] = getLatestElements(onElementsDrawn).boxes

    expect(getLoadStatusOfEachSpineItem(reader)).toEqual([
      "loaded",
      "loaded",
      "idle",
    ])

    // The last spine item loads, and the layout that its load asks for
    // lays out that spine item alone.
    await goToSpineItem(reader, 1)

    expect(getLoadStatusOfEachSpineItem(reader)).toEqual([
      "loaded",
      "loaded",
      "loaded",
    ])
    expect(onElementsDrawn).toHaveBeenCalledTimes(1)

    // A layout of the reader lays out each spine item.
    reader.layout()
    await vi.runAllTimersAsync()

    const [boxOfLastDraw] = getLatestElements(onElementsDrawn).boxes

    expect(onElementsDrawn).toHaveBeenCalledTimes(2)
    expect(boxOfLastDraw).not.toBe(boxOfFirstDraw)
    expect(boxOfFirstDraw?.isConnected).toBe(false)
  })

  it("gives its container the inline style of the document after each layout, and keeps a style that the caller set on another property", async () => {
    const reader = await mountReader()
    const documentContainer = getSpineItem(reader, 0).renderer.documentContainer

    if (!documentContainer) throw new Error("spine item 0 has no document")

    const { onElementsDrawn } = observePaint(
      reader,
      of({
        parsedCfi: parseCfiOfCharacters(reader, {
          spineItemIndex: 0,
          start: 2,
          end: 11,
        }),
        color: "red",
      }),
    )
    const { container } = getLatestElements(onElementsDrawn)

    container.style.zIndex = "2"
    documentContainer.style.transform = "scale(0.5)"
    reader.layout()
    await vi.runAllTimersAsync()

    expect(container.style.transform).toBe("scale(0.5)")
    expect(container.style.zIndex).toBe("2")

    documentContainer.style.removeProperty("transform")
    reader.layout()
    await vi.runAllTimersAsync()

    expect(container.style.transform).toBe("")
    expect(container.style.zIndex).toBe("2")
    expect(container.style.pointerEvents).toBe("none")
  })

  it("resolves its cfi once for each cfi while its document stays loaded", async () => {
    const reader = await mountReader()
    const resolveCfi = vi.spyOn(getBook(reader).cfi, "resolveCfi")
    const parsedCfi = parseCfiOfCharacters(reader, {
      spineItemIndex: 0,
      start: 2,
      end: 11,
    })
    const otherParsedCfi = parseCfiOfCharacters(reader, {
      spineItemIndex: 0,
      start: 12,
      end: 14,
    })
    const highlight$ = new BehaviorSubject<Highlight>({
      parsedCfi,
      color: "red",
    })
    const { onElementsDrawn } = observePaint(reader, highlight$)

    reader.layout()
    await vi.runAllTimersAsync()
    highlight$.next({ parsedCfi: otherParsedCfi, color: "red" })
    reader.layout()
    await vi.runAllTimersAsync()

    expect(onElementsDrawn).toHaveBeenCalledTimes(4)
    expect(resolveCfi.mock.calls).toEqual([[parsedCfi], [otherParsedCfi]])
    expect(
      getCharactersOfBoxes(getLatestElements(onElementsDrawn).boxes),
    ).toEqual([{ start: 12, end: 14 }])
  })

  it("draws again only the highlight whose cfi changes", async () => {
    const reader = await mountReader()
    const highlight$ = new BehaviorSubject<Highlight>({
      parsedCfi: parseCfiOfCharacters(reader, {
        spineItemIndex: 0,
        start: 2,
        end: 11,
      }),
      color: "red",
    })
    const otherHighlight = observePaint(
      reader,
      of({
        parsedCfi: parseCfiOfCharacters(reader, {
          spineItemIndex: 0,
          start: 12,
          end: 14,
        }),
        color: "blue",
      }),
    )
    const [boxOfOtherHighlight] = getLatestElements(
      otherHighlight.onElementsDrawn,
    ).boxes
    const { onElementsDrawn } = observePaint(reader, highlight$)

    highlight$.next({
      parsedCfi: parseCfiOfCharacters(reader, {
        spineItemIndex: 0,
        start: 0,
        end: 1,
      }),
      color: "red",
    })

    expect(
      getCharactersOfBoxes(getLatestElements(onElementsDrawn).boxes),
    ).toEqual([{ start: 0, end: 1 }])
    expect(otherHighlight.onElementsDrawn).toHaveBeenCalledTimes(1)
    expect(boxOfOtherHighlight?.isConnected).toBe(true)
  })

  it("restyles its boxes when its color or its taps change, and draws nothing", async () => {
    const reader = await mountReader()
    const parsedCfi = parseCfiOfCharacters(reader, {
      spineItemIndex: 0,
      start: 2,
      end: 11,
    })
    const resolveCfi = vi.spyOn(getBook(reader).cfi, "resolveCfi")
    const highlight$ = new BehaviorSubject<Highlight>({
      parsedCfi,
      color: "red",
    })
    const { onElementsDrawn } = observePaint(reader, highlight$)
    const [box] = getLatestElements(onElementsDrawn).boxes
    const readAppearanceOfBox = () => ({
      backgroundColor: getColorElement(box).style.backgroundColor,
      pointerEvents: box?.style.pointerEvents,
      cursor: box?.style.cursor,
    })

    highlight$.next({ parsedCfi, color: "blue", isTappable: true })

    expect(readAppearanceOfBox()).toEqual({
      backgroundColor: "blue",
      pointerEvents: "auto",
      cursor: "pointer",
    })

    highlight$.next({ parsedCfi, color: "blue", isTappable: false })

    expect(readAppearanceOfBox()).toEqual({
      backgroundColor: "blue",
      pointerEvents: "",
      cursor: "",
    })
    expect(onElementsDrawn).toHaveBeenCalledTimes(1)
    expect(resolveCfi).toHaveBeenCalledTimes(1)
    expect(box?.isConnected).toBe(true)
  })

  it("styles the boxes of a draw before it emits them, when one highlight changes its cfi and its color", async () => {
    const reader = await mountReader()
    const highlight$ = new BehaviorSubject<Highlight>({
      parsedCfi: parseCfiOfCharacters(reader, {
        spineItemIndex: 0,
        start: 2,
        end: 11,
      }),
      color: "red",
    })
    const readAppearanceOfDraw = vi.fn(({ boxes }: HighlightElements) =>
      boxes.map((box) => ({
        backgroundColor: getColorElement(box).style.backgroundColor,
        pointerEvents: box.style.pointerEvents,
      })),
    )

    subscriptions.push(
      paintHighlight(reader, highlight$).subscribe(readAppearanceOfDraw),
    )

    highlight$.next({
      parsedCfi: parseCfiOfCharacters(reader, {
        spineItemIndex: 0,
        start: 12,
        end: 16,
      }),
      color: "blue",
      isTappable: true,
    })

    expect(readAppearanceOfDraw.mock.results.map(({ value }) => value)).toEqual(
      [
        [{ backgroundColor: "red", pointerEvents: "" }],
        [{ backgroundColor: "blue", pointerEvents: "auto" }],
      ],
    )
  })

  it("moves to the spine item that a new cfi names", async () => {
    const reader = await mountReader()
    const highlight$ = new BehaviorSubject<Highlight>({
      parsedCfi: parseCfiOfCharacters(reader, {
        spineItemIndex: 0,
        start: 2,
        end: 11,
      }),
      color: "red",
    })
    const { onElementsDrawn } = observePaint(reader, highlight$)
    const { container: containerInSpineItem0 } =
      getLatestElements(onElementsDrawn)

    highlight$.next({
      parsedCfi: parseCfiOfCharacters(reader, {
        spineItemIndex: 1,
        start: 2,
        end: 11,
      }),
      color: "red",
    })

    const { container } = getLatestElements(onElementsDrawn)

    expect(containerInSpineItem0.isConnected).toBe(false)
    expect(container.parentElement).toBe(
      getSpineItem(reader, 1).containerElement,
    )
  })

  it("removes the highlight once the subscription ends", async () => {
    const reader = await mountReader()
    const { onElementsDrawn, subscription } = observePaint(
      reader,
      of({
        parsedCfi: parseCfiOfCharacters(reader, {
          spineItemIndex: 0,
          start: 2,
          end: 11,
        }),
        color: "red",
      }),
    )
    const { container } = getLatestElements(onElementsDrawn)

    subscription.unsubscribe()

    expect(container.isConnected).toBe(false)
  })

  it("removes the highlight and completes once the reader is destroyed", async () => {
    const reader = await mountReader()
    const { onElementsDrawn, onComplete } = observePaint(
      reader,
      of({
        parsedCfi: parseCfiOfCharacters(reader, {
          spineItemIndex: 0,
          start: 2,
          end: 11,
        }),
        color: "red",
      }),
    )
    const spineItem0 = getSpineItem(reader, 0)
    const { container } = getLatestElements(onElementsDrawn)

    reader.destroy()

    expect(onComplete).toHaveBeenCalledTimes(1)
    expect(spineItem0.containerElement.contains(container)).toBe(false)
  })
})
