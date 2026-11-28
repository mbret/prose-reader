// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest"
import { speech } from "../speech/speech.ts"
import {
  createControlledEngine,
  installNarrationReaderTestEnvironment,
  mountNarrationReader,
  type NarrationReader,
} from "../tests/narrationReader.ts"
import { NARRATION_ACTIVE_UNIT_HIGHLIGHT_NAME } from "./paintActiveUnit.ts"

installNarrationReaderTestEnvironment()

/** What a browser keeps of a custom highlight: its ranges. */
class FakeHighlight {
  ranges: Range[]

  constructor(...ranges: Range[]) {
    this.ranges = ranges
  }
}

/**
 * jsdom has no CSS Custom Highlight API. This gives the window of a frame the
 * registry and the constructor of one.
 */
const giveWindowCustomHighlights = (frameWindow: Window) => {
  Object.defineProperty(frameWindow, "CSS", {
    configurable: true,
    value: { highlights: new Map<string, FakeHighlight>() },
  })
  Object.defineProperty(frameWindow, "Highlight", {
    configurable: true,
    value: FakeHighlight,
  })
}

const getLatest = <Entry>(entries: Entry[]) => {
  const latestEntry = entries.at(-1)

  if (!latestEntry) throw new Error("the engine was asked nothing yet")

  return latestEntry
}

const getFrameWindowOfSpineItem = (
  reader: NarrationReader,
  spineItemIndex: number,
) => {
  const frameWindow = reader.spineItemsManager
    .get(spineItemIndex)
    ?.renderer.getDocumentFrame()?.contentWindow

  if (!frameWindow) {
    throw new Error(`spine item ${spineItemIndex} has no frame`)
  }

  return frameWindow
}

/** The text painted as the active unit in the document of a spine item. */
const getPaintedTextOfSpineItem = (
  reader: NarrationReader,
  spineItemIndex: number,
) => {
  const highlights: Map<string, FakeHighlight> | undefined = Reflect.get(
    getFrameWindowOfSpineItem(reader, spineItemIndex),
    "CSS",
  )?.highlights

  return highlights
    ?.get(NARRATION_ACTIVE_UNIT_HIGHLIGHT_NAME)
    ?.ranges.map((range) => range.toString())
}

const getHighlightStyleElements = (
  reader: NarrationReader,
  spineItemIndex: number,
) =>
  Array.from(
    getFrameWindowOfSpineItem(reader, spineItemIndex).document.querySelectorAll(
      "style",
    ),
  ).filter(({ textContent }) =>
    textContent?.includes(NARRATION_ACTIVE_UNIT_HIGHLIGHT_NAME),
  )

/**
 * A reader of a book of ten chapters of two sentences, spoken by a controlled
 * engine. Its frames have custom highlights unless told otherwise.
 */
const mountReaderWithSpeech = async ({
  hasCustomHighlights = true,
}: {
  hasCustomHighlights?: boolean
} = {}) => {
  const { engine, utterances } = createControlledEngine()
  const reader = await mountNarrationReader([speech({ engine })], {
    numberOfSpineItems: 10,
    htmlDocuments: {
      getBodyHtmlOfSpineItem: (spineItemIndex) =>
        `<p>First sentence of chapter ${spineItemIndex}. Second sentence.</p>`,
      onFrameWindowCreated: hasCustomHighlights
        ? giveWindowCustomHighlights
        : undefined,
    },
  })

  return { reader, utterances }
}

describe("the active unit in the book", () => {
  it("is painted from the moment its voice is asked for, with the range of its text", async () => {
    const { reader, utterances } = await mountReaderWithSpeech()

    expect(getPaintedTextOfSpineItem(reader, 0)).toBeUndefined()

    reader.narration.play()

    expect(reader.narration.state.status).toBe("loading")
    expect(getPaintedTextOfSpineItem(reader, 0)).toEqual([
      "First sentence of chapter 0.",
    ])

    getLatest(utterances).start()

    expect(getPaintedTextOfSpineItem(reader, 0)).toEqual([
      "First sentence of chapter 0.",
    ])
  })

  it("follows the narration to the next unit, once that unit is heard", async () => {
    const { reader, utterances } = await mountReaderWithSpeech()

    reader.narration.play()
    getLatest(utterances).start()
    getLatest(utterances).end()

    // The voice of the second sentence is asked for, and not heard yet.
    expect(getPaintedTextOfSpineItem(reader, 0)).toEqual([
      "First sentence of chapter 0.",
    ])

    getLatest(utterances).start()

    expect(getPaintedTextOfSpineItem(reader, 0)).toEqual(["Second sentence."])
  })

  it("follows the narration to the next spine item, and leaves the one before", async () => {
    const { reader, utterances } = await mountReaderWithSpeech()

    reader.narration.play()
    getLatest(utterances).end()
    getLatest(utterances).end()

    expect(getPaintedTextOfSpineItem(reader, 0)).toBeUndefined()
    expect(getPaintedTextOfSpineItem(reader, 1)).toEqual([
      "First sentence of chapter 1.",
    ])
  })

  it("stays painted while the narration is paused", async () => {
    const { reader, utterances } = await mountReaderWithSpeech()

    reader.narration.play()
    getLatest(utterances).start()
    reader.narration.pause()

    expect(getPaintedTextOfSpineItem(reader, 0)).toEqual([
      "First sentence of chapter 0.",
    ])
  })

  it("is painted no more once the narration stops", async () => {
    const { reader, utterances } = await mountReaderWithSpeech()

    reader.narration.play()
    getLatest(utterances).start()
    reader.narration.stop()

    expect(getPaintedTextOfSpineItem(reader, 0)).toBeUndefined()
  })

  it("is painted again when its document loads again", async () => {
    const { reader, utterances } = await mountReaderWithSpeech()

    reader.narration.play()
    getLatest(utterances).start()

    // Far enough for the reader to unload the first spine item.
    reader.navigation.goToSpineItem({ indexOrId: 9 })
    await vi.runAllTimersAsync()

    expect(reader.spineItemsManager.get(0)?.loadedDocument).toBeUndefined()

    reader.navigation.goToSpineItem({ indexOrId: 0 })
    await vi.runAllTimersAsync()

    expect(reader.narration.state.status).toBe("playing")
    expect(getPaintedTextOfSpineItem(reader, 0)).toEqual([
      "First sentence of chapter 0.",
    ])
  })

  it("gets its style once in a document, before the styles the document has", async () => {
    const { reader, utterances } = await mountReaderWithSpeech()
    const styleOfApp = document.createElement("style")

    getFrameWindowOfSpineItem(reader, 0).document.head.append(styleOfApp)
    reader.narration.play()
    getLatest(utterances).start()
    getLatest(utterances).end()
    getLatest(utterances).start()

    const styleElements = getHighlightStyleElements(reader, 0)
    const [styleElement] = styleElements

    if (!styleElement) throw new Error("the document has no highlight style")

    expect(styleElements).toHaveLength(1)
    // A style of the app for the highlight then wins over it.
    expect(
      styleElement.compareDocumentPosition(styleOfApp) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
  })

  it("is not painted, and the narration plays, in a browser without custom highlights", async () => {
    const { reader, utterances } = await mountReaderWithSpeech({
      hasCustomHighlights: false,
    })

    reader.narration.play()
    getLatest(utterances).start()

    expect(reader.narration.state.status).toBe("playing")
    expect(getHighlightStyleElements(reader, 0)).toHaveLength(0)
  })

  it("is painted no more once the reader is destroyed", async () => {
    const { reader, utterances } = await mountReaderWithSpeech()

    reader.narration.play()
    getLatest(utterances).start()

    const highlights: Map<string, FakeHighlight> = Reflect.get(
      getFrameWindowOfSpineItem(reader, 0),
      "CSS",
    ).highlights

    reader.destroy()

    expect(highlights.has(NARRATION_ACTIVE_UNIT_HIGHLIGHT_NAME)).toBe(false)
  })
})
