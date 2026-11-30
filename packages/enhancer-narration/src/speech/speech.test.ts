// @vitest-environment jsdom
import { resolve } from "@prose-reader/cfi"
import { config, of } from "rxjs"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
  createControlledEngine,
  createHeadlessDocument,
  installNarrationReaderTestEnvironment,
  mountNarrationReader,
} from "../tests/narrationReader.ts"
import { speech } from "./speech.ts"

installNarrationReaderTestEnvironment()

/** The errors the enhancer recovered from and reported to the app. */
const reportedErrors: unknown[] = []

beforeEach(() => {
  config.onUnhandledError = (error) => {
    reportedErrors.push(error)
  }
})

afterEach(() => {
  config.onUnhandledError = null
  reportedErrors.length = 0
})

const bodyHtmlOfSpineItems = [
  `<h1>Chapter one</h1><p>The first sentence. The <em>second</em> sentence.</p>`,
  // A page with no text.
  `<img src="map.png" alt="A map">`,
  `<p lang="fr">Une phrase française.</p>`,
]

const getLatest = <Entry>(entries: Entry[]) => {
  const latestEntry = entries.at(-1)

  if (!latestEntry) throw new Error("the engine was asked nothing yet")

  return latestEntry
}

/** A reader of the three spine items above, narrated by a controlled engine. */
const mountReaderWithSpeech = async () => {
  const { engine, utterances } = createControlledEngine()
  const reader = await mountNarrationReader([speech({ engine })], {
    htmlDocuments: {
      getBodyHtmlOfSpineItem: (spineItemIndex) =>
        bodyHtmlOfSpineItems[spineItemIndex],
    },
  })

  return { reader, utterances }
}

/** The text a cfi of the first spine item points to, in its document. */
const getTextAtCfiOfFirstSpineItem = (cfi: string) => {
  const resolved = resolve(
    cfi,
    createHeadlessDocument(bodyHtmlOfSpineItems[0] ?? ""),
  )

  return resolved.node?.toString()
}

describe("speech source", () => {
  it("tells its engine of a requested playback, in the same call", () => {
    const onPlaybackRequested = vi.fn()
    const { engine } = createControlledEngine()

    speech({
      engine: { ...engine, onPlaybackRequested },
    }).onPlaybackRequested?.()

    expect(onPlaybackRequested).toHaveBeenCalledTimes(1)
  })

  it("takes an engine that does nothing at a requested playback", () => {
    const { engine } = createControlledEngine()

    expect(() => speech({ engine }).onPlaybackRequested?.()).not.toThrow()
  })

  it("speaks the sentences of a spine item in order, one at a time", async () => {
    const { reader, utterances } = await mountReaderWithSpeech()

    reader.narration.play()

    expect(utterances.map(({ text }) => text)).toEqual(["Chapter one"])

    getLatest(utterances).start()
    getLatest(utterances).end()

    expect(utterances.map(({ text }) => text)).toEqual([
      "Chapter one",
      "The first sentence.",
    ])

    getLatest(utterances).end()

    expect(getLatest(utterances).text).toBe("The second sentence.")
  })

  it("makes a sentence the unit that plays once its voice starts, with the cfi of its text", async () => {
    const { reader, utterances } = await mountReaderWithSpeech()

    reader.narration.play()

    // The engine was asked, and its voice is not heard yet.
    expect(reader.narration.state.status).toBe("loading")

    getLatest(utterances).start()

    expect(reader.narration.state).toMatchObject({
      status: "playing",
      activeUnit: { spineItemIndex: 0, unitIndex: 0 },
    })

    getLatest(utterances).end()
    getLatest(utterances).end()
    getLatest(utterances).start()

    const { activeUnit } = reader.narration.state

    expect(activeUnit?.unitIndex).toBe(2)
    expect(getTextAtCfiOfFirstSpineItem(activeUnit?.cfi ?? "")).toBe(
      "The second sentence.",
    )
  })

  it("plays from the sentence that holds a cfi", async () => {
    const { reader, utterances } = await mountReaderWithSpeech()

    // The cfi of the second unit, which is the first sentence after the title.
    reader.narration.play()
    getLatest(utterances).end()
    getLatest(utterances).start()
    const cfiOfSecondUnit = reader.narration.state.activeUnit?.cfi ?? ""

    expect(getTextAtCfiOfFirstSpineItem(cfiOfSecondUnit)).toBe(
      "The first sentence.",
    )

    reader.narration.stop()
    reader.narration.playFromCfi(cfiOfSecondUnit)

    expect(getLatest(utterances).text).toBe("The first sentence.")

    getLatest(utterances).start()

    expect(reader.narration.state.activeUnit).toEqual({
      cfi: cfiOfSecondUnit,
      spineItemIndex: 0,
      unitIndex: 1,
    })
  })

  it("gives the engine the language of each sentence", async () => {
    const { reader, utterances } = await mountReaderWithSpeech()

    const frenchSpineItem = reader.spineItemsManager.get(2)

    if (!frenchSpineItem) throw new Error("the book has three spine items")

    reader.narration.playFromCfi(
      reader.cfi.generateRootCfi(frenchSpineItem.item),
    )

    expect(getLatest(utterances)).toMatchObject({
      text: "Une phrase française.",
      language: "fr",
    })

    reader.narration.stop()
    reader.narration.play()

    expect(getLatest(utterances)).toMatchObject({
      text: "Chapter one",
      language: undefined,
    })
  })

  it("has nothing for a spine item without text, and goes on with the next one", async () => {
    const { reader, utterances } = await mountReaderWithSpeech()

    reader.navigation.goToSpineItem({ indexOrId: 1 })
    await vi.runAllTimersAsync()
    reader.narration.play()

    expect(utterances.map(({ text }) => text)).toEqual([
      "Une phrase française.",
    ])
  })

  it("has nothing for a book whose spine items have no headless document", async () => {
    const { engine, utterances } = createControlledEngine()
    const reader = await mountNarrationReader([speech({ engine })])

    reader.narration.play()

    expect(utterances).toHaveLength(0)
    expect(reader.narration.state.status).toBe("idle")
  })

  it("stops the voice on pause, and speaks the sentence again on play", async () => {
    const { reader, utterances } = await mountReaderWithSpeech()

    reader.narration.play()
    getLatest(utterances).start()
    getLatest(utterances).end()
    getLatest(utterances).start()
    const pausedUtterance = getLatest(utterances)

    reader.narration.pause()

    expect(pausedUtterance.isSubscribed).toBe(false)

    reader.narration.play()

    expect(utterances.map(({ text }) => text)).toEqual([
      "Chapter one",
      "The first sentence.",
      "The first sentence.",
    ])
  })

  it("pauses on the sentence its engine fails to speak", async () => {
    const { reader, utterances } = await mountReaderWithSpeech()
    const error = new Error("no voice")

    reader.narration.play()
    getLatest(utterances).start()
    getLatest(utterances).end()
    getLatest(utterances).fail(error)

    expect(reader.narration.state).toMatchObject({
      status: "paused",
      hasError: true,
      // The sentence that played last: the one that failed was not heard.
      activeUnit: { unitIndex: 0 },
    })

    vi.runAllTimers()
    expect(reportedErrors).toEqual([error])
  })

  it("works out the cfi of the sentences it needs, not of every sentence of a long spine item", async () => {
    const { engine, utterances } = createControlledEngine()
    const reader = await mountNarrationReader([speech({ engine })], {
      numberOfSpineItems: 1,
      htmlDocuments: {
        getBodyHtmlOfSpineItem: () =>
          `<p>${"One more sentence. ".repeat(3000)}</p>`,
      },
    })
    const generateCfiFromRange = vi.spyOn(reader.cfi, "generateCfiFromRange")

    // A first start looks for the first sentence of the visible page.
    reader.narration.play()
    getLatest(utterances).start()

    expect(reader.narration.state.activeUnit?.unitIndex).toBe(0)

    // The state is read again and again: the cfi of a unit is made once.
    const cfiOfFirstUnit = reader.narration.state.activeUnit?.cfi
    getLatest(utterances).start()

    expect(reader.narration.state.activeUnit?.cfi).toBe(cfiOfFirstUnit)

    reader.narration.playFromCfi(cfiOfFirstUnit ?? "")
    getLatest(utterances).end()
    getLatest(utterances).start()

    expect(reader.narration.state.activeUnit?.unitIndex).toBe(1)
    // Two searches of 3000 sentences, twelve steps each, and two units played.
    expect(generateCfiFromRange.mock.calls.length).toBeLessThanOrEqual(26)
  })

  it("goes through a spine item with an engine that ends each text as soon as it is asked for it", async () => {
    const spokenTexts: string[] = []
    const reader = await mountNarrationReader(
      [
        speech({
          engine: {
            speak: ({ text }) => {
              spokenTexts.push(text)

              return of({ type: "start" })
            },
          },
        }),
      ],
      {
        htmlDocuments: {
          getBodyHtmlOfSpineItem: (spineItemIndex) =>
            bodyHtmlOfSpineItems[spineItemIndex],
        },
      },
    )

    reader.narration.play()

    expect(spokenTexts).toEqual([
      "Chapter one",
      "The first sentence.",
      "The second sentence.",
      "Une phrase française.",
    ])
    expect(reader.narration.state.status).toBe("idle")
  })
})
