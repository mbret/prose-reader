// @vitest-environment jsdom
import { concat, config, NEVER, Observable, of } from "rxjs"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
  cfiOfUnit,
  createControlledSource,
  installNarrationReaderTestEnvironment,
  mountNarrationReader,
  recordNarrationStates,
} from "./tests/narrationReader.ts"
import type {
  NarrationProgress,
  NarrationSource,
  NarrationState,
} from "./types.ts"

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

const getLatest = <Entry>(entries: Entry[]) => {
  const latestEntry = entries.at(-1)

  if (!latestEntry) throw new Error("nothing was asked of the source yet")

  return latestEntry
}

/**
 * The number of calls on the stack of the caller. V8 keeps ten of them in a
 * stack trace unless `Error.stackTraceLimit` says otherwise, and the types of
 * the DOM do not have that property.
 */
const getStackDepth = () => {
  const stackTraceLimit: unknown = Reflect.get(Error, "stackTraceLimit")

  Reflect.set(Error, "stackTraceLimit", Number.POSITIVE_INFINITY)

  const stackDepth = new Error().stack?.split("\n").length ?? 0

  Reflect.set(Error, "stackTraceLimit", stackTraceLimit)

  return stackDepth
}

const getSpineItemIndexes = (narrationRequests: { spineItemIndex: number }[]) =>
  narrationRequests.map(({ spineItemIndex }) => spineItemIndex)

/** A reader whose narration plays the first unit of the first spine item. */
const mountReaderPlayingFirstUnit = async () => {
  const controlledSource = createControlledSource()
  const reader = await mountNarrationReader([controlledSource.source])

  reader.narration.play()
  getLatest(controlledSource.narrationRequests).answerWithUnits([
    cfiOfUnit(0, 0),
    cfiOfUnit(0, 1),
    cfiOfUnit(0, 2),
  ])
  getLatest(controlledSource.playbacks).reportUnitHeard(0)

  return { reader, ...controlledSource }
}

describe("narration playback", () => {
  it("loads until its source reports a unit heard, then plays that unit", async () => {
    const { source, narrationRequests, playbacks } = createControlledSource()
    const reader = await mountNarrationReader([source])
    const states = recordNarrationStates(reader)

    reader.narration.play()

    expect(getSpineItemIndexes(narrationRequests)).toEqual([0])

    getLatest(narrationRequests).answerWithUnits([
      cfiOfUnit(0, 0),
      cfiOfUnit(0, 1),
    ])

    expect(playbacks.map(({ startUnitIndex }) => startUnitIndex)).toEqual([0])

    getLatest(playbacks).reportUnitHeard(0)
    getLatest(playbacks).reportUnitHeard(1)

    expect(states).toEqual([
      { status: "idle", activeUnit: undefined },
      // The units of the spine item are not known yet.
      { status: "loading", activeUnit: undefined },
      // They are, and the first one is not heard yet.
      {
        status: "loading",
        activeUnit: { cfi: cfiOfUnit(0, 0), spineItemIndex: 0, unitIndex: 0 },
      },
      {
        status: "playing",
        activeUnit: { cfi: cfiOfUnit(0, 0), spineItemIndex: 0, unitIndex: 0 },
      },
      {
        status: "playing",
        activeUnit: { cfi: cfiOfUnit(0, 1), spineItemIndex: 0, unitIndex: 1 },
      },
    ])
  })

  it("starts with the first visible spine item", async () => {
    const { source, narrationRequests } = createControlledSource()
    const reader = await mountNarrationReader([source])

    reader.navigation.goToSpineItem({ indexOrId: 1 })
    await vi.runAllTimersAsync()
    expect(reader.pagination.state.begin.spineItemIndex).toBe(1)

    reader.narration.play()

    expect(getSpineItemIndexes(narrationRequests)).toEqual([1])
  })

  it("goes on with the next spine item once its source completed", async () => {
    const { reader, narrationRequests, playbacks } =
      await mountReaderPlayingFirstUnit()

    getLatest(playbacks).complete()

    expect(getSpineItemIndexes(narrationRequests)).toEqual([0, 1])
    // Between two spine items no unit is heard, and the next ones are not known.
    expect(reader.narration.state).toEqual({
      status: "loading",
      activeUnit: undefined,
    })

    getLatest(narrationRequests).answerWithUnits([cfiOfUnit(1, 0)])
    getLatest(playbacks).reportUnitHeard(0)

    expect(reader.narration.state).toEqual({
      status: "playing",
      activeUnit: { cfi: cfiOfUnit(1, 0), spineItemIndex: 1, unitIndex: 0 },
    })
  })

  it.each([
    { nothingForTheSpineItem: undefined, title: "no narration" },
    { nothingForTheSpineItem: [], title: "no unit" },
  ])(
    "skips a spine item its source has $title for",
    async ({ nothingForTheSpineItem }) => {
      const { source, narrationRequests, playbacks } = createControlledSource()
      const reader = await mountNarrationReader([source])

      reader.narration.play()
      getLatest(narrationRequests).answerWithUnits(nothingForTheSpineItem)

      expect(getSpineItemIndexes(narrationRequests)).toEqual([0, 1])
      expect(playbacks).toHaveLength(0)
      expect(reader.narration.state.status).toBe("loading")
    },
  )

  it("returns to idle after the last spine item, at the end of the book", async () => {
    const { source, narrationRequests, playbacks } = createControlledSource()
    const reader = await mountNarrationReader([source])

    reader.navigation.goToSpineItem({ indexOrId: 2 })
    await vi.runAllTimersAsync()
    reader.narration.play()
    getLatest(narrationRequests).answerWithUnits([cfiOfUnit(2, 0)])
    getLatest(playbacks).reportUnitHeard(0)
    getLatest(playbacks).complete()

    expect(reader.narration.state).toEqual({
      status: "idle",
      activeUnit: undefined,
      endOfPlayback: "endOfBook",
    })
    expect(getSpineItemIndexes(narrationRequests)).toEqual([2])
  })

  it("ignores a report for a unit the narration does not have", async () => {
    const { reader, playbacks } = await mountReaderPlayingFirstUnit()
    const states = recordNarrationStates(reader)

    getLatest(playbacks).reportUnitHeard(3)
    getLatest(playbacks).reportUnitHeard(-1)

    expect(states).toHaveLength(1)
    expect(reader.narration.state.activeUnit?.unitIndex).toBe(0)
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
  }[])(
    "goes through a book with $title, and ends idle with nothing to narrate",
    async ({ sources }) => {
      const reader = await mountNarrationReader(sources)
      const states = recordNarrationStates(reader)

      reader.narration.play()

      expect(states).toEqual([
        { status: "idle", activeUnit: undefined },
        { status: "loading", activeUnit: undefined },
        {
          status: "idle",
          activeUnit: undefined,
          endOfPlayback: "nothingToNarrate",
        },
      ])
    },
  )

  /**
   * A spine item with nothing to narrate ends as soon as it starts. Started
   * inside the end of the one before, a book with thousands of them in a row
   * would fill the stack.
   */
  it("starts each spine item once the one before returned, so the stack does not grow with the spine items", async () => {
    const { source, narrationRequests, playbacks } = createControlledSource()
    const stackDepthOfRequests: number[] = []
    const sourceOfFirstSpineItemOnly: NarrationSource = {
      getNarrationOfSpineItem: (params) => {
        if (params.spineItem.index === 0) {
          return source.getNarrationOfSpineItem(params)
        }

        stackDepthOfRequests.push(getStackDepth())

        return of(undefined)
      },
    }
    const reader = await mountNarrationReader([sourceOfFirstSpineItemOnly], {
      numberOfSpineItems: 30,
    })

    reader.narration.play()
    getLatest(narrationRequests).answerWithUnits([cfiOfUnit(0, 0)])
    getLatest(playbacks).reportUnitHeard(0)
    getLatest(playbacks).complete()

    // A unit was heard before the spine items with nothing to narrate.
    expect(reader.narration.state).toEqual({
      status: "idle",
      activeUnit: undefined,
      endOfPlayback: "endOfBook",
    })
    expect(stackDepthOfRequests).toHaveLength(29)
    // The spine item after the one that was heard starts the queue. Every
    // one after it starts from that queue, at the same depth.
    expect(new Set(stackDepthOfRequests.slice(1)).size).toBe(1)
  })
})

describe("narration start", () => {
  /** A cfi in the text of a spine item, at a character of its units. */
  const cfiOfCharacter = (spineItemIndex: number, characterOffset: number) =>
    `epubcfi(/6/${(spineItemIndex + 1) * 2}[${spineItemIndex}]!/4/2/1:${characterOffset})`

  /**
   * jsdom lays nothing out, so the pagination of the reader never names a
   * character. This makes it name one, as the start of the visible page.
   */
  const showPageStartingAt = (
    reader: Awaited<ReturnType<typeof mountNarrationReader>>,
    cfi: string,
  ) => {
    const pagination = reader.pagination.state

    if (!pagination.isSettled) throw new Error("the pagination is not settled")

    vi.spyOn(reader.pagination, "state$", "get").mockReturnValue(
      of({
        ...pagination,
        begin: { ...pagination.begin, cfi },
        end: { ...pagination.end, cfi },
      }),
    )
  }

  it("a first start begins with the unit the visible page starts in", async () => {
    const { source, narrationRequests, playbacks } = createControlledSource()
    const reader = await mountNarrationReader([source])

    // The page starts in the middle of the second unit.
    showPageStartingAt(reader, cfiOfCharacter(0, 25))
    reader.narration.play()
    getLatest(narrationRequests).answerWithUnits([
      cfiOfUnit(0, 0),
      cfiOfUnit(0, 1),
      cfiOfUnit(0, 2),
    ])

    expect(getLatest(playbacks).startUnitIndex).toBe(1)
    expect(reader.narration.state).toEqual({
      status: "loading",
      activeUnit: { cfi: cfiOfUnit(0, 1), spineItemIndex: 0, unitIndex: 1 },
    })
  })

  it("a first start begins with the next unit when the visible page starts between two units", async () => {
    const { source, narrationRequests, playbacks } = createControlledSource()
    const reader = await mountNarrationReader([source])

    // The first unit ends at character 10, and the second starts at 20.
    showPageStartingAt(reader, cfiOfCharacter(0, 15))
    reader.narration.play()
    getLatest(narrationRequests).answerWithUnits([
      cfiOfUnit(0, 0),
      cfiOfUnit(0, 1),
    ])

    expect(getLatest(playbacks).startUnitIndex).toBe(1)
  })

  it("a first start goes to the next spine item when the visible page starts after the last unit", async () => {
    const { source, narrationRequests, playbacks } = createControlledSource()
    const reader = await mountNarrationReader([source])

    // The last page of the spine item shows what follows its last unit.
    showPageStartingAt(reader, cfiOfCharacter(0, 35))
    reader.narration.play()
    getLatest(narrationRequests).answerWithUnits([
      cfiOfUnit(0, 0),
      cfiOfUnit(0, 1),
    ])

    expect(playbacks).toHaveLength(0)
    expect(getSpineItemIndexes(narrationRequests)).toEqual([0, 1])

    getLatest(narrationRequests).answerWithUnits([cfiOfUnit(1, 0)])

    expect(getLatest(playbacks).startUnitIndex).toBe(0)
  })

  it("a first start waits for the reader to land, and begins with the spine item it lands on", async () => {
    const { source, narrationRequests } = createControlledSource()
    const reader = await mountNarrationReader([source])
    const states = recordNarrationStates(reader)

    // The pagination still names the first spine item.
    reader.navigation.goToSpineItem({ indexOrId: 2 })
    reader.narration.play()

    expect(reader.pagination.state.isSettled).toBe(false)
    expect(narrationRequests).toHaveLength(0)

    await vi.runAllTimersAsync()

    expect(getSpineItemIndexes(narrationRequests)).toEqual([2])
    expect(states).toEqual([
      { status: "idle", activeUnit: undefined },
      { status: "loading", activeUnit: undefined },
    ])
  })

  it("a pause while a first start waits keeps the start, for the page shown at the next play", async () => {
    const { source, narrationRequests } = createControlledSource()
    const reader = await mountNarrationReader([source])

    reader.navigation.goToSpineItem({ indexOrId: 2 })
    reader.narration.play()
    reader.narration.pause()
    await vi.runAllTimersAsync()

    expect(narrationRequests).toHaveLength(0)
    expect(reader.narration.state).toEqual({
      status: "paused",
      activeUnit: undefined,
      hasError: false,
    })

    reader.navigation.goToSpineItem({ indexOrId: 1 })
    await vi.runAllTimersAsync()
    reader.narration.play()

    expect(getSpineItemIndexes(narrationRequests)).toEqual([1])
  })

  it("a first start does not start again when the reader shows another page", async () => {
    const { reader, narrationRequests, playbacks } =
      await mountReaderPlayingFirstUnit()

    reader.navigation.goToSpineItem({ indexOrId: 2 })
    await vi.runAllTimersAsync()

    expect(reader.pagination.state.begin.spineItemIndex).toBe(2)
    expect(getLatest(playbacks).isSubscribed).toBe(true)
    expect(narrationRequests).toHaveLength(1)
  })

  it("a resume of a first start that was paused before its units were known begins on the same page", async () => {
    const { source, narrationRequests, playbacks } = createControlledSource()
    const reader = await mountNarrationReader([source])

    // The page starts in the middle of the second unit.
    showPageStartingAt(reader, cfiOfCharacter(0, 25))
    reader.narration.play()
    reader.narration.pause()
    reader.narration.play()
    getLatest(narrationRequests).answerWithUnits([
      cfiOfUnit(0, 0),
      cfiOfUnit(0, 1),
      cfiOfUnit(0, 2),
    ])

    expect(getLatest(playbacks).startUnitIndex).toBe(1)
  })

  it("a resume begins with the active unit, not with the visible page", async () => {
    const { reader, narrationRequests, playbacks } =
      await mountReaderPlayingFirstUnit()

    reader.narration.pause()
    showPageStartingAt(reader, cfiOfCharacter(0, 25))
    reader.narration.play()

    expect(narrationRequests).toHaveLength(1)
    expect(playbacks.map(({ startUnitIndex }) => startUnitIndex)).toEqual([
      0, 0,
    ])
  })

  it("plays from the unit a cfi is in, in the spine item of that cfi", async () => {
    const { source, narrationRequests, playbacks } = createControlledSource()
    const reader = await mountNarrationReader([source])

    reader.narration.playFromCfi(cfiOfCharacter(1, 25))

    expect(getSpineItemIndexes(narrationRequests)).toEqual([1])

    getLatest(narrationRequests).answerWithUnits([
      cfiOfUnit(1, 0),
      cfiOfUnit(1, 1),
      cfiOfUnit(1, 2),
    ])

    // Character 25 is in the second unit, which starts at character 20.
    expect(getLatest(playbacks).startUnitIndex).toBe(1)
    expect(reader.narration.state).toEqual({
      status: "loading",
      activeUnit: { cfi: cfiOfUnit(1, 1), spineItemIndex: 1, unitIndex: 1 },
    })
  })

  it("plays from a cfi of the spine item it is on without asking its source again", async () => {
    const { reader, narrationRequests, playbacks } =
      await mountReaderPlayingFirstUnit()
    const replacedPlayback = getLatest(playbacks)

    reader.narration.playFromCfi(cfiOfCharacter(0, 45))

    expect(replacedPlayback.isSubscribed).toBe(false)
    expect(narrationRequests).toHaveLength(1)
    expect(playbacks.map(({ startUnitIndex }) => startUnitIndex)).toEqual([
      0, 2,
    ])
  })

  it("goes from the unit that plays to the unit of a cfi, with no state without a unit between them", async () => {
    const { reader } = await mountReaderPlayingFirstUnit()
    const states = recordNarrationStates(reader)

    reader.narration.playFromCfi(cfiOfCharacter(0, 45))

    expect(
      states.map(({ status, activeUnit }) => [status, activeUnit?.unitIndex]),
    ).toEqual([
      ["playing", 0],
      ["loading", 2],
    ])
  })

  it("plays from a cfi of the spine item it is paused on without asking its source again", async () => {
    const { reader, narrationRequests, playbacks } =
      await mountReaderPlayingFirstUnit()

    reader.narration.pause()
    reader.narration.playFromCfi(cfiOfCharacter(0, 45))

    expect(narrationRequests).toHaveLength(1)
    expect(getLatest(playbacks).startUnitIndex).toBe(2)
  })

  it("plays from a cfi of the spine item it is paused on by an error, without asking its source again", async () => {
    const { reader, narrationRequests, playbacks } =
      await mountReaderPlayingFirstUnit()

    getLatest(playbacks).fail(new Error("the voice failed"))
    reader.narration.playFromCfi(cfiOfCharacter(0, 45))

    expect(narrationRequests).toHaveLength(1)
    expect(getLatest(playbacks).startUnitIndex).toBe(2)
    expect(reader.narration.state).toEqual({
      status: "loading",
      activeUnit: { cfi: cfiOfUnit(0, 2), spineItemIndex: 0, unitIndex: 2 },
    })
  })

  it("plays from the next unit for a cfi between two units", async () => {
    const { reader, playbacks } = await mountReaderPlayingFirstUnit()

    // The first unit ends at character 10, and the second starts at 20.
    reader.narration.playFromCfi(cfiOfCharacter(0, 15))

    expect(getLatest(playbacks).startUnitIndex).toBe(1)
  })

  it("plays the unit again when asked to play from the cfi of the active unit", async () => {
    const { reader, playbacks } = await mountReaderPlayingFirstUnit()

    getLatest(playbacks).reportUnitHeard(1)
    reader.narration.playFromCfi(reader.narration.state.activeUnit?.cfi ?? "")

    expect(playbacks.map(({ startUnitIndex }) => startUnitIndex)).toEqual([
      0, 1,
    ])
  })

  it("goes to the next spine item when asked to play from a cfi after the last unit", async () => {
    const { reader, narrationRequests, playbacks } =
      await mountReaderPlayingFirstUnit()

    reader.narration.playFromCfi(cfiOfCharacter(0, 500))

    expect(playbacks).toHaveLength(1)
    expect(getSpineItemIndexes(narrationRequests)).toEqual([0, 1])
  })

  it("plays from a cfi of another spine item while it plays", async () => {
    const { reader, narrationRequests, playbacks } =
      await mountReaderPlayingFirstUnit()
    const replacedPlayback = getLatest(playbacks)

    reader.narration.playFromCfi(cfiOfCharacter(2, 0))

    expect(replacedPlayback.isSubscribed).toBe(false)
    expect(getSpineItemIndexes(narrationRequests)).toEqual([0, 2])
    expect(reader.narration.state).toEqual({
      status: "loading",
      activeUnit: undefined,
    })
  })

  it.each([
    {
      title: "a spine item the book does not have",
      cfi: "epubcfi(/6/40!/4/2/1:0)",
    },
    { title: "a text that is not a cfi", cfi: "not a cfi" },
    {
      title: "a range with no end",
      cfi: "epubcfi(/6/2[0]!/4/2,/1:0)",
    },
  ])("keeps playing when asked to play from $title", async ({ cfi }) => {
    const { reader, narrationRequests, playbacks } =
      await mountReaderPlayingFirstUnit()
    const states = recordNarrationStates(reader)

    reader.narration.playFromCfi(cfi)

    expect(getLatest(playbacks).isSubscribed).toBe(true)
    expect(narrationRequests).toHaveLength(1)
    expect(states).toHaveLength(1)
  })
})

describe("narration sources", () => {
  it("asks the second source only when the first has nothing for the spine item", async () => {
    const first = createControlledSource()
    const second = createControlledSource()
    const reader = await mountNarrationReader([first.source, second.source])

    reader.narration.play()

    expect(first.narrationRequests).toHaveLength(1)
    expect(second.narrationRequests).toHaveLength(0)

    getLatest(first.narrationRequests).answerWithUnits(undefined)

    expect(getSpineItemIndexes(second.narrationRequests)).toEqual([0])

    getLatest(second.narrationRequests).answerWithUnits([cfiOfUnit(0, 5)])
    getLatest(second.playbacks).complete()

    // Each spine item is offered to the first source again.
    expect(getSpineItemIndexes(first.narrationRequests)).toEqual([0, 1])

    getLatest(first.narrationRequests).answerWithUnits([cfiOfUnit(1, 3)])
    getLatest(first.playbacks).reportUnitHeard(0)

    expect(reader.narration.state.activeUnit?.cfi).toBe(cfiOfUnit(1, 3))
    expect(second.narrationRequests).toHaveLength(1)
  })

  it("asks the second source when the first gives a narration with no unit", async () => {
    const first = createControlledSource()
    const second = createControlledSource()
    const reader = await mountNarrationReader([first.source, second.source])

    reader.narration.play()
    getLatest(first.narrationRequests).answerWithUnits([])

    expect(getSpineItemIndexes(second.narrationRequests)).toEqual([0])
  })

  it("pauses on the spine item when a source fails to answer, without asking the next source", async () => {
    const first = createControlledSource()
    const second = createControlledSource()
    const reader = await mountNarrationReader([first.source, second.source])
    const error = new Error("the source is offline")

    reader.narration.play()
    getLatest(first.narrationRequests).fail(error)

    // The spine item is not skipped, and not given to another source: the
    // source that failed may be the one that narrates it.
    expect(second.narrationRequests).toHaveLength(0)
    expect(reader.narration.state).toEqual({
      status: "paused",
      activeUnit: undefined,
      hasError: true,
    })

    vi.runAllTimers()
    expect(reportedErrors).toEqual([error])

    reader.narration.play()

    expect(getSpineItemIndexes(first.narrationRequests)).toEqual([0, 0])
    expect(reader.narration.state).toEqual({
      status: "loading",
      activeUnit: undefined,
    })
  })
})

describe("narration commands", () => {
  it("pause stops the sound and keeps the unit, and play resumes from that unit", async () => {
    const { reader, narrationRequests, playbacks } =
      await mountReaderPlayingFirstUnit()

    getLatest(playbacks).reportUnitHeard(1)
    const pausedPlayback = getLatest(playbacks)

    reader.narration.pause()

    expect(pausedPlayback.isSubscribed).toBe(false)
    expect(reader.narration.state).toEqual({
      status: "paused",
      activeUnit: { cfi: cfiOfUnit(0, 1), spineItemIndex: 0, unitIndex: 1 },
      hasError: false,
    })

    reader.narration.play()

    // The narration of the spine item is kept: its source is not asked again.
    expect(narrationRequests).toHaveLength(1)
    expect(playbacks.map(({ startUnitIndex }) => startUnitIndex)).toEqual([
      0, 1,
    ])
    expect(reader.narration.state).toEqual({
      status: "loading",
      activeUnit: { cfi: cfiOfUnit(0, 1), spineItemIndex: 0, unitIndex: 1 },
    })

    getLatest(playbacks).reportUnitHeard(1)

    expect(reader.narration.state.status).toBe("playing")
  })

  it("a pause before the first unit is heard keeps the units its source gave", async () => {
    const { source, narrationRequests, playbacks } = createControlledSource()
    const reader = await mountNarrationReader([source])

    reader.narration.play()
    getLatest(narrationRequests).answerWithUnits([
      cfiOfUnit(0, 0),
      cfiOfUnit(0, 1),
    ])
    reader.narration.pause()

    expect(reader.narration.state).toEqual({
      status: "paused",
      activeUnit: { cfi: cfiOfUnit(0, 0), spineItemIndex: 0, unitIndex: 0 },
      hasError: false,
    })

    reader.narration.play()

    expect(narrationRequests).toHaveLength(1)
    expect(playbacks.map(({ startUnitIndex }) => startUnitIndex)).toEqual([
      0, 0,
    ])
  })

  it("a pause before the units are known keeps the spine item, and a late answer changes nothing", async () => {
    const { source, narrationRequests, playbacks } = createControlledSource()
    const reader = await mountNarrationReader([source])

    reader.navigation.goToSpineItem({ indexOrId: 1 })
    await vi.runAllTimersAsync()
    reader.narration.play()
    const replacedRequest = getLatest(narrationRequests)

    reader.narration.pause()
    const states = recordNarrationStates(reader)

    expect(replacedRequest.isSubscribed).toBe(false)

    replacedRequest.answerWithUnits([cfiOfUnit(1, 0)])

    expect(playbacks).toHaveLength(0)
    expect(states).toEqual([
      { status: "paused", activeUnit: undefined, hasError: false },
    ])

    // The reader shows spine item 0, and the narration resumes at spine item
    // 1, where it paused.
    reader.navigation.goToSpineItem({ indexOrId: 0 })
    await vi.runAllTimersAsync()
    reader.narration.play()

    expect(getSpineItemIndexes(narrationRequests)).toEqual([1, 1])
  })

  it("pause changes nothing while idle", async () => {
    const { source } = createControlledSource()
    const reader = await mountNarrationReader([source])
    const states = recordNarrationStates(reader)

    reader.narration.pause()

    expect(states).toEqual([{ status: "idle", activeUnit: undefined }])
  })

  it("stop stops the sound and forgets the place: the next play is a first start", async () => {
    const { reader, narrationRequests, playbacks } =
      await mountReaderPlayingFirstUnit()

    // The narration is on the second unit of spine item 1, and the reader
    // shows spine item 0.
    getLatest(playbacks).complete()
    getLatest(narrationRequests).answerWithUnits([
      cfiOfUnit(1, 0),
      cfiOfUnit(1, 1),
    ])
    getLatest(playbacks).reportUnitHeard(1)
    expect(reader.narration.state.activeUnit).toEqual({
      cfi: cfiOfUnit(1, 1),
      spineItemIndex: 1,
      unitIndex: 1,
    })
    expect(reader.pagination.state.begin.spineItemIndex).toBe(0)
    const stoppedPlayback = getLatest(playbacks)

    reader.narration.stop()

    expect(stoppedPlayback.isSubscribed).toBe(false)
    expect(reader.narration.state).toEqual({
      status: "idle",
      activeUnit: undefined,
    })

    reader.narration.play()

    expect(getSpineItemIndexes(narrationRequests)).toEqual([0, 1, 0])

    getLatest(narrationRequests).answerWithUnits([
      cfiOfUnit(0, 0),
      cfiOfUnit(0, 1),
    ])

    expect(getLatest(playbacks).startUnitIndex).toBe(0)
  })

  it.each([
    { title: "playing", reachState: () => {} },
    {
      title: "loading the next spine item",
      reachState: (
        playbacks: ReturnType<typeof createControlledSource>["playbacks"],
      ) => getLatest(playbacks).complete(),
    },
  ])("play changes nothing while $title", async ({ reachState }) => {
    const { reader, narrationRequests, playbacks } =
      await mountReaderPlayingFirstUnit()

    reachState(playbacks)
    const numberOfNarrationRequests = narrationRequests.length
    const numberOfPlaybacks = playbacks.length
    const states = recordNarrationStates(reader)

    reader.narration.play()

    expect(narrationRequests).toHaveLength(numberOfNarrationRequests)
    expect(playbacks).toHaveLength(numberOfPlaybacks)
    expect(
      getLatest(narrationRequests).isSubscribed ||
        getLatest(playbacks).isSubscribed,
    ).toBe(true)
    expect(states).toHaveLength(1)
  })

  it("destroying the reader stops the sound and completes the state", async () => {
    const { reader, playbacks } = await mountReaderPlayingFirstUnit()
    let isStateComplete = false

    reader.narration.state$.subscribe({
      complete: () => {
        isStateComplete = true
      },
    })
    reader.destroy()

    expect(getLatest(playbacks).isSubscribed).toBe(false)
    expect(isStateComplete).toBe(true)
  })
})

describe("narration errors", () => {
  it("an error of the source pauses on the latest unit heard, with the error reported", async () => {
    const { reader, playbacks } = await mountReaderPlayingFirstUnit()
    const error = new Error("the voice failed")

    getLatest(playbacks).reportUnitHeard(2)
    getLatest(playbacks).fail(error)

    expect(reader.narration.state).toEqual({
      status: "paused",
      activeUnit: { cfi: cfiOfUnit(0, 2), spineItemIndex: 0, unitIndex: 2 },
      hasError: true,
    })

    vi.runAllTimers()
    expect(reportedErrors).toEqual([error])

    reader.narration.play()

    expect(getLatest(playbacks).startUnitIndex).toBe(2)
    expect(reader.narration.state).toEqual({
      status: "loading",
      activeUnit: { cfi: cfiOfUnit(0, 2), spineItemIndex: 0, unitIndex: 2 },
    })
  })

  it("an error before any unit is heard pauses on the unit that was about to be", async () => {
    const { source, narrationRequests, playbacks } = createControlledSource()
    const reader = await mountNarrationReader([source])

    reader.narration.play()
    getLatest(narrationRequests).answerWithUnits([
      cfiOfUnit(0, 0),
      cfiOfUnit(0, 1),
    ])
    getLatest(playbacks).fail(new Error("the voice failed"))

    expect(reader.narration.state).toEqual({
      status: "paused",
      activeUnit: { cfi: cfiOfUnit(0, 0), spineItemIndex: 0, unitIndex: 0 },
      hasError: true,
    })
  })

  it("a report that is not a progress pauses with an error, and the narration still answers", async () => {
    const reader = await mountNarrationReader([
      {
        getNarrationOfSpineItem: () =>
          of({
            units: [{ cfi: cfiOfUnit(0, 0) }],
            // What a source written in plain JavaScript could emit.
            play: () => of(undefined as unknown as NarrationProgress),
          }),
      },
    ])

    reader.narration.play()

    expect(reader.narration.state).toEqual({
      status: "paused",
      activeUnit: { cfi: cfiOfUnit(0, 0), spineItemIndex: 0, unitIndex: 0 },
      hasError: true,
    })

    reader.narration.stop()

    expect(reader.narration.state.status).toBe("idle")
  })

  it("stop forgets the error with the place", async () => {
    const { reader, playbacks } = await mountReaderPlayingFirstUnit()

    getLatest(playbacks).fail(new Error("the voice failed"))
    reader.narration.stop()

    expect(reader.narration.state).toEqual({
      status: "idle",
      activeUnit: undefined,
    })
  })

  it("a second pause keeps the error", async () => {
    const { reader, playbacks } = await mountReaderPlayingFirstUnit()

    getLatest(playbacks).fail(new Error("the voice failed"))
    reader.narration.pause()

    expect(reader.narration.state).toMatchObject({
      status: "paused",
      hasError: true,
    })
  })
})

describe("narration sources that misbehave", () => {
  it("pauses on the unit that was about to be heard when play throws as it is called", async () => {
    const error = new Error("the source cannot play")
    const reader = await mountNarrationReader([
      {
        getNarrationOfSpineItem: () =>
          of({
            units: [{ cfi: cfiOfUnit(0, 0) }],
            play: () => {
              throw error
            },
          }),
      },
    ])

    reader.narration.play()

    expect(reader.narration.state).toEqual({
      status: "paused",
      activeUnit: { cfi: cfiOfUnit(0, 0), spineItemIndex: 0, unitIndex: 0 },
      hasError: true,
    })

    vi.runAllTimers()
    expect(reportedErrors).toEqual([error])
  })

  it("pauses at the spine item its source fails for, after the first one, and play asks for that spine item again", async () => {
    const { reader, narrationRequests, playbacks } =
      await mountReaderPlayingFirstUnit()

    getLatest(playbacks).complete()
    getLatest(narrationRequests).fail(new Error("the source is offline"))

    expect(reader.narration.state).toEqual({
      status: "paused",
      activeUnit: undefined,
      hasError: true,
    })

    reader.narration.play()

    expect(getSpineItemIndexes(narrationRequests)).toEqual([0, 1, 1])
  })

  it("pauses with an error when the unit to start with cannot be found, as a unit has a cfi that cannot be read", async () => {
    const { source, narrationRequests, playbacks } = createControlledSource()
    const reader = await mountNarrationReader([source])

    reader.narration.play()
    getLatest(narrationRequests).answerWithUnits(["not a cfi"])

    expect(playbacks).toHaveLength(0)
    expect(reader.narration.state).toEqual({
      status: "paused",
      activeUnit: undefined,
      hasError: true,
    })

    vi.runAllTimers()
    expect(reportedErrors).toHaveLength(1)
  })

  it("pauses with an error, and goes on answering, when it cannot find the unit of a cfi in the spine item it is on", async () => {
    const { source, narrationRequests, playbacks } = createControlledSource()
    const reader = await mountNarrationReader([source])

    reader.narration.play()
    // The search for the first unit does not read the cfi of the last one.
    getLatest(narrationRequests).answerWithUnits([
      cfiOfUnit(0, 0),
      cfiOfUnit(0, 1),
      "not a cfi",
    ])
    getLatest(playbacks).reportUnitHeard(0)
    reader.narration.playFromCfi(cfiOfUnit(0, 2))

    expect(getLatest(playbacks).isSubscribed).toBe(false)
    expect(reader.narration.state).toEqual({
      status: "paused",
      activeUnit: undefined,
      hasError: true,
    })

    reader.narration.stop()
    reader.narration.play()

    expect(reader.narration.state.status).toBe("loading")
    expect(getSpineItemIndexes(narrationRequests)).toEqual([0, 0])
  })

  it("takes the first answer of a source that never completes", async () => {
    const reader = await mountNarrationReader([
      { getNarrationOfSpineItem: () => concat(of(undefined), NEVER) },
    ])

    reader.narration.play()

    // The three spine items were asked for, one after the other.
    expect(reader.narration.state.status).toBe("idle")
  })

  /** A source whose sound cannot be stopped without an error. */
  const createSourceThatThrowsWhenStopped = (
    error: Error,
  ): NarrationSource => ({
    getNarrationOfSpineItem: () =>
      of({
        units: [{ cfi: cfiOfUnit(0, 0) }],
        play: () =>
          new Observable<NarrationProgress>((subscriber) => {
            subscriber.next({ unitIndex: 0 })

            return () => {
              throw error
            }
          }),
      }),
  })

  it("reports what a source throws as it is unsubscribed from, when the source ended as it was subscribed to", async () => {
    const error = new Error("the source cannot be left")
    const reader = await mountNarrationReader([
      {
        getNarrationOfSpineItem: () =>
          new Observable((subscriber) => {
            subscriber.next(undefined)
            subscriber.complete()

            return () => {
              throw error
            }
          }),
      },
    ])

    reader.narration.play()

    // The three spine items were asked for, and each time the source threw.
    expect(reader.narration.state.status).toBe("idle")

    vi.runAllTimers()
    expect(reportedErrors).toEqual([error, error, error])
  })

  it("pauses, and goes on answering, when its source throws as its sound is stopped", async () => {
    const error = new Error("the sound cannot be stopped")
    const reader = await mountNarrationReader([
      createSourceThatThrowsWhenStopped(error),
    ])

    reader.narration.play()
    expect(reader.narration.state.status).toBe("playing")

    reader.narration.pause()

    expect(reader.narration.state.status).toBe("paused")

    vi.runAllTimers()
    expect(reportedErrors).toEqual([error])

    reader.narration.play()

    expect(reader.narration.state.status).toBe("playing")
  })

  it("destroys the reader when its source throws as its sound is stopped", async () => {
    const reader = await mountNarrationReader([
      createSourceThatThrowsWhenStopped(
        new Error("the sound cannot be stopped"),
      ),
    ])
    let isReaderDestroyed = false

    reader.$.destroy$.subscribe(() => {
      isReaderDestroyed = true
    })
    reader.narration.play()
    reader.destroy()

    expect(isReaderDestroyed).toBe(true)
  })
})

describe("narration states", () => {
  it("never reports a unit as playing before its source said it is heard", async () => {
    const { source, narrationRequests, playbacks } = createControlledSource()
    const reader = await mountNarrationReader([source])
    /** The units heard since the latest `play()`. */
    let unitsHeard: string[] = []
    const unitsReportedPlaying: string[] = []
    const unitsReportedPlayingBeforeHeard: string[] = []

    reader.narration.state$.subscribe(({ status, activeUnit }) => {
      if (status !== "playing") return

      unitsReportedPlaying.push(activeUnit.cfi)

      if (!unitsHeard.includes(activeUnit.cfi)) {
        unitsReportedPlayingBeforeHeard.push(activeUnit.cfi)
      }
    })

    const play = () => {
      unitsHeard = []
      reader.narration.play()
    }
    const hearUnit = (spineItemIndex: number, unitIndex: number) => {
      unitsHeard.push(cfiOfUnit(spineItemIndex, unitIndex))
      getLatest(playbacks).reportUnitHeard(unitIndex)
    }

    play()
    getLatest(narrationRequests).answerWithUnits([
      cfiOfUnit(0, 0),
      cfiOfUnit(0, 1),
    ])
    hearUnit(0, 0)
    reader.narration.pause()
    play()
    hearUnit(0, 0)
    hearUnit(0, 1)
    getLatest(playbacks).complete()
    getLatest(narrationRequests).answerWithUnits([cfiOfUnit(1, 0)])
    reader.narration.stop()
    play()
    getLatest(narrationRequests).answerWithUnits([
      cfiOfUnit(0, 0),
      cfiOfUnit(0, 1),
    ])
    hearUnit(0, 0)

    expect(unitsReportedPlayingBeforeHeard).toEqual([])
    expect(unitsReportedPlaying).toEqual([
      cfiOfUnit(0, 0),
      cfiOfUnit(0, 0),
      cfiOfUnit(0, 1),
      cfiOfUnit(0, 0),
    ])
  })

  it("gives every subscriber the states in the order they were made, when one of them sends a command", async () => {
    const { source, narrationRequests, playbacks } = createControlledSource()
    const reader = await mountNarrationReader([source])
    const statesOfFirstSubscriber: NarrationState["status"][] = []
    const statesOfSecondSubscriber: NarrationState["status"][] = []

    reader.narration.state$.subscribe(({ status }) => {
      statesOfFirstSubscriber.push(status)

      // The second subscriber has not received `playing` yet.
      if (status === "playing") reader.narration.pause()
    })
    reader.narration.state$.subscribe(({ status }) => {
      statesOfSecondSubscriber.push(status)
    })

    reader.narration.play()
    getLatest(narrationRequests).answerWithUnits([cfiOfUnit(0, 0)])
    getLatest(playbacks).reportUnitHeard(0)

    expect(statesOfFirstSubscriber).toEqual([
      "idle",
      "loading",
      "loading",
      "playing",
      "paused",
    ])
    expect(statesOfSecondSubscriber).toEqual(statesOfFirstSubscriber)
    expect(reader.narration.state.status).toBe("paused")
  })

  it("applies at once a play then a pause that a subscriber sends while it receives a state", async () => {
    const { source, narrationRequests, playbacks } = createControlledSource()
    const reader = await mountNarrationReader([source])
    let hasRetried = false

    reader.narration.state$.subscribe((state) => {
      if (hasRetried || state.status !== "paused" || !state.hasError) return

      hasRetried = true
      reader.narration.play()
      // Were the play still waiting, the pause would find the narration
      // paused on its error and change nothing, and the play would be lost.
      reader.narration.pause()
    })

    reader.narration.play()
    getLatest(narrationRequests).answerWithUnits([cfiOfUnit(0, 0)])
    getLatest(playbacks).reportUnitHeard(0)
    getLatest(playbacks).fail(new Error("the voice failed"))

    expect(hasRetried).toBe(true)
    expect(playbacks.map(({ startUnitIndex }) => startUnitIndex)).toEqual([
      0, 0,
    ])
    expect(reader.narration.state).toEqual({
      status: "paused",
      activeUnit: { cfi: cfiOfUnit(0, 0), spineItemIndex: 0, unitIndex: 0 },
      hasError: false,
    })
  })

  it("plays again when a subscriber pauses then plays while it receives a state", async () => {
    const { source, narrationRequests, playbacks } = createControlledSource()
    const reader = await mountNarrationReader([source])
    let hasRestarted = false

    reader.narration.state$.subscribe(({ status }) => {
      if (status !== "playing" || hasRestarted) return

      hasRestarted = true
      reader.narration.pause()
      // The state still reads `playing`, but the pause applied: this play
      // must not be dropped as one sent while the narration plays.
      reader.narration.play()
    })

    reader.narration.play()
    getLatest(narrationRequests).answerWithUnits([cfiOfUnit(0, 0)])
    getLatest(playbacks).reportUnitHeard(0)

    expect(playbacks.map(({ isSubscribed }) => isSubscribed)).toEqual([
      false,
      true,
    ])
    expect(reader.narration.state.status).toBe("loading")
  })
})

describe("a requested playback", () => {
  /**
   * A source that records, at each playback it is told of, the number of
   * narrations it had been asked for by then, and whether its latest
   * playback was still listened to.
   */
  const createSourceToldOfPlaybacks = () => {
    const controlledSource = createControlledSource()
    const numberOfNarrationRequestsAtEachPlaybackRequest: number[] = []
    const isLatestPlaybackSubscribedAtEachPlaybackRequest: (
      | boolean
      | undefined
    )[] = []
    const source: NarrationSource = {
      ...controlledSource.source,
      onPlaybackRequest: () => {
        numberOfNarrationRequestsAtEachPlaybackRequest.push(
          controlledSource.narrationRequests.length,
        )
        isLatestPlaybackSubscribedAtEachPlaybackRequest.push(
          controlledSource.playbacks.at(-1)?.isSubscribed,
        )
      },
    }

    return {
      ...controlledSource,
      source,
      numberOfNarrationRequestsAtEachPlaybackRequest,
      isLatestPlaybackSubscribedAtEachPlaybackRequest,
    }
  }

  it("is told to each source in the call of play(), before a source is asked for its narration", async () => {
    const first = createSourceToldOfPlaybacks()
    const second = createSourceToldOfPlaybacks()
    const reader = await mountNarrationReader([first.source, second.source])

    reader.narration.play()

    expect(first.numberOfNarrationRequestsAtEachPlaybackRequest).toEqual([0])
    expect(second.numberOfNarrationRequestsAtEachPlaybackRequest).toEqual([0])
    expect(first.narrationRequests).toHaveLength(1)
  })

  it("is told in the call of playFromCfi()", async () => {
    const { source, numberOfNarrationRequestsAtEachPlaybackRequest } =
      createSourceToldOfPlaybacks()
    const reader = await mountNarrationReader([source])

    reader.narration.playFromCfi(cfiOfUnit(1, 0))

    expect(numberOfNarrationRequestsAtEachPlaybackRequest).toEqual([0])
  })

  it("is told once the sound of the playback it replaces is stopped", async () => {
    const {
      source,
      narrationRequests,
      playbacks,
      isLatestPlaybackSubscribedAtEachPlaybackRequest,
    } = createSourceToldOfPlaybacks()
    const reader = await mountNarrationReader([source])

    reader.narration.play()
    getLatest(narrationRequests).answerWithUnits([
      cfiOfUnit(0, 0),
      cfiOfUnit(0, 1),
    ])
    getLatest(playbacks).reportUnitHeard(0)
    const isPlaybackSubscribedBeforePlayFromCfi =
      getLatest(playbacks).isSubscribed

    reader.narration.playFromCfi(cfiOfUnit(0, 1))

    expect(isPlaybackSubscribedBeforePlayFromCfi).toBe(true)
    // No playback at the first request, then the one that is replaced.
    expect(isLatestPlaybackSubscribedAtEachPlaybackRequest).toEqual([
      undefined,
      false,
    ])
  })

  it("is told again when a play resumes the narration", async () => {
    const {
      source,
      narrationRequests,
      numberOfNarrationRequestsAtEachPlaybackRequest,
    } = createSourceToldOfPlaybacks()
    const reader = await mountNarrationReader([source])

    reader.narration.play()
    getLatest(narrationRequests).answerWithUnits([cfiOfUnit(0, 0)])
    reader.narration.pause()
    reader.narration.play()

    expect(numberOfNarrationRequestsAtEachPlaybackRequest).toEqual([0, 1])
  })

  it("is not told for a command that starts no playback", async () => {
    const { source, numberOfNarrationRequestsAtEachPlaybackRequest } =
      createSourceToldOfPlaybacks()
    const reader = await mountNarrationReader([source])

    reader.narration.play()
    // A playback is under way: this play is dropped.
    reader.narration.play()
    reader.narration.pause()
    reader.narration.stop()
    reader.narration.playFromCfi("not a cfi")

    expect(numberOfNarrationRequestsAtEachPlaybackRequest).toEqual([0])
  })

  it("goes on when a source fails there, with the error reported", async () => {
    const error = new Error("the source cannot open its sound")
    const failing = createControlledSource()
    const next = createSourceToldOfPlaybacks()
    const reader = await mountNarrationReader([
      {
        ...failing.source,
        onPlaybackRequest: () => {
          throw error
        },
      },
      next.source,
    ])

    reader.narration.play()

    expect(next.numberOfNarrationRequestsAtEachPlaybackRequest).toEqual([0])
    expect(failing.narrationRequests).toHaveLength(1)
    expect(reader.narration.state.status).toBe("loading")

    vi.runAllTimers()
    expect(reportedErrors).toEqual([error])
  })
})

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

  it("is not known before a first playback", async () => {
    const reader = await mountNarrationReader([createControlledSource().source])

    expect(reader.narration.state).toStrictEqual({
      status: "idle",
      activeUnit: undefined,
      endOfPlayback: undefined,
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

  it("is the end of the book for a playback that resumed, then made a unit heard", async () => {
    const { source, narrationRequests, playbacks } = createControlledSource()
    const reader = await mountNarrationReader([source], {
      numberOfSpineItems: 1,
    })

    reader.narration.play()
    getLatest(narrationRequests).answerWithUnits([cfiOfUnit(0, 0)])
    reader.narration.pause()
    reader.narration.play()
    getLatest(playbacks).reportUnitHeard(0)
    getLatest(playbacks).complete()

    expect(reader.narration.state).toEqual({
      status: "idle",
      activeUnit: undefined,
      endOfPlayback: "endOfBook",
    })
  })

  it("is forgotten by stop()", async () => {
    const { reader } = await mountReaderAtEndOfBook()
    const endOfPlaybackBeforeStop =
      reader.narration.state.status === "idle"
        ? reader.narration.state.endOfPlayback
        : undefined

    reader.narration.stop()

    expect(endOfPlaybackBeforeStop).toBe("endOfBook")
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

  it("is replaced by the playback that the next play() starts, from the visible page", async () => {
    const { reader, narrationRequests } = await mountReaderAtEndOfBook()
    const states = recordNarrationStates(reader)

    reader.narration.play()

    expect(states).toEqual([
      { status: "idle", activeUnit: undefined, endOfPlayback: "endOfBook" },
      { status: "loading", activeUnit: undefined },
    ])
    expect(getSpineItemIndexes(narrationRequests)).toEqual([2, 2])
  })

  it("is told to subscribers once, as one state", async () => {
    const { source } = createControlledSource()
    const reader = await mountNarrationReader(
      [{ ...source, getNarrationOfSpineItem: () => of(undefined) }],
      { numberOfSpineItems: 2 },
    )
    const states = recordNarrationStates(reader)

    reader.narration.play()
    // A second playback that ends the same way is a new state each time.
    reader.narration.play()

    expect(states.map((state) => state.status)).toEqual([
      "idle",
      "loading",
      "idle",
      "loading",
      "idle",
    ])
  })
})
