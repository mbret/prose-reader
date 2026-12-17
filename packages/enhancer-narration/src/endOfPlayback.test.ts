// @vitest-environment jsdom
import { config, of } from "rxjs"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
  cfiOfUnit,
  createControlledSource,
  getLatest,
  installNarrationReaderTestEnvironment,
  mountNarrationReader,
  recordNarrationStates,
} from "./tests/narrationReader.ts"
import type { NarrationSource } from "./types.ts"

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

const getSpineItemIndexes = (narrationRequests: { spineItemIndex: number }[]) =>
  narrationRequests.map(({ spineItemIndex }) => spineItemIndex)

/** A cfi after every unit that a test gives to a spine item. */
const cfiAfterUnitsOfSpineItem = (spineItemIndex: number) =>
  cfiOfUnit(spineItemIndex, 50)

describe("the end of a playback", () => {
  /** A reader whose narration played the one unit of its last spine item. */
  const mountReaderAtEndOfBook = async () => {
    const controlledSource = createControlledSource()
    const reader = await mountNarrationReader([controlledSource.source])

    reader.navigation.goToSpineItem({ indexOrId: 2 })
    await vi.runAllTimersAsync()
    reader.narration.play()
    getLatest(controlledSource.narrationRequests).answerWithUnits([
      cfiOfUnit(2, 0),
    ])
    getLatest(controlledSource.playbacks).reportUnitHeard(0)
    getLatest(controlledSource.playbacks).complete()

    return { reader, ...controlledSource }
  }

  /**
   * A reader of two spine items whose narration made the one unit of the
   * first one heard, and now waits for what its source has of the second.
   */
  const mountReaderHeardThenLoadingLastSpineItem = async () => {
    const controlledSource = createControlledSource()
    const reader = await mountNarrationReader([controlledSource.source], {
      numberOfSpineItems: 2,
    })

    reader.narration.play()
    getLatest(controlledSource.narrationRequests).answerWithUnits([
      cfiOfUnit(0, 0),
    ])
    getLatest(controlledSource.playbacks).reportUnitHeard(0)
    getLatest(controlledSource.playbacks).complete()
    await vi.runAllTimersAsync()

    return { reader, ...controlledSource }
  }

  it("is not known before a first playback", async () => {
    const reader = await mountNarrationReader([createControlledSource().source])

    expect(reader.narration.state).toStrictEqual({
      status: "idle",
      activeUnit: undefined,
      endOfPlayback: undefined,
    })
  })

  it("is the end of the book once the last unit of the book was heard", async () => {
    const { reader } = await mountReaderAtEndOfBook()

    expect(reader.narration.state).toEqual({
      status: "idle",
      activeUnit: undefined,
      endOfPlayback: "endOfBook",
    })
  })

  it.each([
    {
      title: "a source that answers at once with nothing",
      sources: [{ getNarrationOfSpineItem: () => of(undefined) }],
    },
    { title: "no source", sources: [] },
  ] satisfies {
    title: string
    sources: NarrationSource[]
  }[])("is nothing to narrate for a book with $title", async ({ sources }) => {
    const reader = await mountNarrationReader(sources)

    reader.narration.play()

    expect(reader.narration.state).toEqual({
      status: "idle",
      activeUnit: undefined,
      endOfPlayback: "nothingToNarrate",
    })
  })

  it("is nothing to narrate when a source plays its units and none is heard", async () => {
    const { source, narrationRequests, playbacks } = createControlledSource()
    const reader = await mountNarrationReader([source], {
      numberOfSpineItems: 1,
    })

    reader.narration.play()
    getLatest(narrationRequests).answerWithUnits([cfiOfUnit(0, 0)])
    getLatest(playbacks).complete()

    expect(reader.narration.state).toEqual({
      status: "idle",
      activeUnit: undefined,
      endOfPlayback: "nothingToNarrate",
    })
  })

  it("is nothing to narrate for a playFromCfi() after the last unit of the book, with nothing heard before", async () => {
    const { source, narrationRequests } = createControlledSource()
    const reader = await mountNarrationReader([source], {
      numberOfSpineItems: 1,
    })

    reader.narration.playFromCfi(cfiAfterUnitsOfSpineItem(0))
    getLatest(narrationRequests).answerWithUnits([cfiOfUnit(0, 0)])

    expect(reader.narration.state).toEqual({
      status: "idle",
      activeUnit: undefined,
      endOfPlayback: "nothingToNarrate",
    })
  })

  describe("of a narration that made a unit heard, then goes on to nothing", () => {
    it("is the end of the book after a pause and a play", async () => {
      const { reader, narrationRequests } =
        await mountReaderHeardThenLoadingLastSpineItem()

      reader.narration.pause()
      reader.narration.play()
      getLatest(narrationRequests).answerWithUnits(undefined)

      expect(getSpineItemIndexes(narrationRequests)).toEqual([0, 1, 1])
      expect(reader.narration.state).toEqual({
        status: "idle",
        activeUnit: undefined,
        endOfPlayback: "endOfBook",
      })
    })

    it("is the end of the book after a source failed and a play tried again", async () => {
      const { reader, narrationRequests } =
        await mountReaderHeardThenLoadingLastSpineItem()

      const error = new Error("the source is offline")

      getLatest(narrationRequests).fail(error)
      const stateOnceSourceFailed = reader.narration.state
      reader.narration.play()
      getLatest(narrationRequests).answerWithUnits(undefined)
      vi.runAllTimers()

      expect(reportedErrors).toEqual([error])
      expect(stateOnceSourceFailed).toMatchObject({
        status: "paused",
        hasError: true,
      })
      expect(reader.narration.state).toEqual({
        status: "idle",
        activeUnit: undefined,
        endOfPlayback: "endOfBook",
      })
    })

    it("is the end of the book after a playFromCfi() past the last unit of the book", async () => {
      const { source, narrationRequests, playbacks } = createControlledSource()
      const reader = await mountNarrationReader([source], {
        numberOfSpineItems: 1,
      })

      reader.narration.play()
      getLatest(narrationRequests).answerWithUnits([cfiOfUnit(0, 0)])
      getLatest(playbacks).reportUnitHeard(0)
      reader.narration.playFromCfi(cfiAfterUnitsOfSpineItem(0))

      expect(reader.narration.state).toEqual({
        status: "idle",
        activeUnit: undefined,
        endOfPlayback: "endOfBook",
      })
    })
  })

  it("is nothing to narrate again for a narration that starts after one that reached the end of the book", async () => {
    const { reader, narrationRequests } = await mountReaderAtEndOfBook()

    reader.narration.play()
    getLatest(narrationRequests).answerWithUnits(undefined)

    expect(reader.narration.state).toEqual({
      status: "idle",
      activeUnit: undefined,
      endOfPlayback: "nothingToNarrate",
    })
  })

  it("is forgotten by stop()", async () => {
    const { reader } = await mountReaderAtEndOfBook()

    reader.narration.stop()

    expect(reader.narration.state).toStrictEqual({
      status: "idle",
      activeUnit: undefined,
      endOfPlayback: undefined,
    })
  })

  it("is kept by a pause(), which does nothing while idle", async () => {
    const { reader } = await mountReaderAtEndOfBook()

    reader.narration.pause()

    expect(reader.narration.state).toEqual({
      status: "idle",
      activeUnit: undefined,
      endOfPlayback: "endOfBook",
    })
  })

  it("leaves the state when the next play() starts a playback, from the visible page", async () => {
    const { reader, narrationRequests } = await mountReaderAtEndOfBook()
    const states = recordNarrationStates(reader)

    reader.narration.play()

    expect(states).toEqual([
      { status: "idle", activeUnit: undefined, endOfPlayback: "endOfBook" },
      { status: "loading", activeUnit: undefined },
    ])
    expect(getSpineItemIndexes(narrationRequests)).toEqual([2, 2])
  })
})
