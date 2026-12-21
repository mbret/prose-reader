// @vitest-environment jsdom
import { config, of, skip } from "rxjs"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
  createControlledEngine,
  type HtmlDocumentsOfBook,
  installNarrationReaderTestEnvironment,
  mountNarrationReader,
  type NarrationReader,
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

/** The text a cfi points to, in the document the reader has loaded. */
const getTextAtCfi = (reader: NarrationReader, cfi: string) =>
  reader.book.cfi.resolveCfi(reader.book.cfi.parseCfi(cfi)).range?.toString()

describe("speech source", () => {
  it("tells its engine of a requested playback, in the same call", () => {
    const onPlaybackRequest = vi.fn()
    const { engine } = createControlledEngine()

    speech({
      engine: { ...engine, onPlaybackRequest },
    }).onPlaybackRequest?.()

    expect(onPlaybackRequest).toHaveBeenCalledTimes(1)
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
    expect(getTextAtCfi(reader, activeUnit?.cfi ?? "")).toBe(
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

    expect(getTextAtCfi(reader, cfiOfSecondUnit)).toBe("The first sentence.")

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

    const frenchSpineItem = reader.book.spineItemsManager.get(2)

    if (!frenchSpineItem) throw new Error("the book has three spine items")

    reader.narration.play()

    expect(getLatest(utterances)).toMatchObject({
      text: "Chapter one",
      language: undefined,
    })

    reader.narration.playFromCfi(
      reader.book.cfi.generateRootCfi(frenchSpineItem.item),
    )

    expect(getLatest(utterances)).toMatchObject({
      text: "Une phrase française.",
      language: "fr",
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

  it("has nothing for a book whose spine items have no document", async () => {
    const { engine, utterances } = createControlledEngine()
    const reader = await mountNarrationReader([speech({ engine })])

    reader.narration.play()

    expect(utterances).toHaveLength(0)
    expect(reader.narration.state.status).toBe("idle")
  })

  it("does not make the reader load a spine item whose renderer says that it has no text, as each page of a comic", async () => {
    const { engine, utterances } = createControlledEngine()
    const reader = await mountNarrationReader([speech({ engine })], {
      // More pages than the reader loads around the one it shows.
      numberOfSpineItems: 10,
      htmlDocuments: {
        getBodyHtmlOfSpineItem: () => `<img src="page.png" alt="A page">`,
        isSpineItemWithoutText: () => true,
      },
    })
    const loadStatusChangesSincePlay: string[] = []

    for (const spineItem of reader.book.spineItemsManager.items) {
      spineItem
        .watch("loadStatus")
        .pipe(skip(1))
        .subscribe((loadStatus) => {
          loadStatusChangesSincePlay.push(`${spineItem.index}: ${loadStatus}`)
        })
    }

    reader.narration.play()
    await vi.runAllTimersAsync()

    expect(loadStatusChangesSincePlay).toEqual([])
    expect(utterances).toHaveLength(0)
    expect(reader.narration.state).toEqual({
      status: "idle",
      activeUnit: undefined,
      endOfPlayback: "nothingToNarrate",
    })
  })

  describe("with a spine item that the reader has not loaded", () => {
    /** Far enough from the first spine item for the reader not to load it. */
    const FAR_SPINE_ITEM_INDEX = 9

    const mountReaderOfLongBookWithSpeech = async (
      htmlDocuments: Partial<HtmlDocumentsOfBook> = {},
    ) => {
      const { engine, utterances } = createControlledEngine()
      const reader = await mountNarrationReader([speech({ engine })], {
        numberOfSpineItems: FAR_SPINE_ITEM_INDEX + 1,
        htmlDocuments: {
          getBodyHtmlOfSpineItem: (spineItemIndex) =>
            `<p>Sentence of spine item ${spineItemIndex}.</p>`,
          ...htmlDocuments,
        },
      })
      const farSpineItem =
        reader.book.spineItemsManager.get(FAR_SPINE_ITEM_INDEX)

      if (!farSpineItem) throw new Error("the book has no such spine item")

      return { reader, utterances, farSpineItem }
    }

    it("makes the reader load it, narrates it once its document is there, and holds it no longer", async () => {
      const { reader, utterances, farSpineItem } =
        await mountReaderOfLongBookWithSpeech()
      const loadStatusBeforePlay = farSpineItem.value.loadStatus

      reader.narration.playFromCfi(
        reader.book.cfi.generateRootCfi(farSpineItem.item),
      )
      const stateWhileItLoads = reader.narration.state
      const numberOfUtterancesWhileItLoads = utterances.length
      await vi.runAllTimersAsync()

      expect(loadStatusBeforePlay).toBe("idle")
      expect(stateWhileItLoads).toMatchObject({ status: "loading" })
      expect(numberOfUtterancesWhileItLoads).toBe(0)
      expect(getLatest(utterances).text).toBe(
        `Sentence of spine item ${FAR_SPINE_ITEM_INDEX}.`,
      )

      // The reader is on its first page, far from that spine item: with no
      // hold left, the reader unloads it.
      reader.navigation.goToSpineItem({ indexOrId: 0 })
      await vi.runAllTimersAsync()

      expect(farSpineItem.value.loadStatus).toBe("idle")
    })

    it("releases it when the narration stops before its document is there", async () => {
      const { reader, utterances, farSpineItem } =
        await mountReaderOfLongBookWithSpeech()

      reader.narration.playFromCfi(
        reader.book.cfi.generateRootCfi(farSpineItem.item),
      )
      reader.narration.stop()
      await vi.runAllTimersAsync()

      expect(utterances).toHaveLength(0)
      expect(farSpineItem.value.loadStatus).toBe("idle")
    })

    it("pauses with the error of a document that fails to load", async () => {
      const loadError = new Error("no such file")
      const { reader, utterances, farSpineItem } =
        await mountReaderOfLongBookWithSpeech({
          getLoadErrorOfSpineItem: (spineItemIndex) =>
            spineItemIndex === FAR_SPINE_ITEM_INDEX ? loadError : undefined,
        })

      reader.narration.playFromCfi(
        reader.book.cfi.generateRootCfi(farSpineItem.item),
      )
      await vi.runAllTimersAsync()

      expect(utterances).toHaveLength(0)
      expect(reader.narration.state).toMatchObject({
        status: "paused",
        hasError: true,
      })
      expect(reportedErrors).toContain(loadError)
    })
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
    const generateCfiFromRange = vi.spyOn(
      reader.book.cfi,
      "generateCfiFromRange",
    )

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
