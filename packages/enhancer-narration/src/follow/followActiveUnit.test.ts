// @vitest-environment jsdom
import { config } from "rxjs"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
  cfiOfUnit,
  createControlledSource,
  getLatest,
  installNarrationReaderTestEnvironment,
  mountNarrationReader,
  type NarrationReader,
  setAreReadersHidden,
} from "../tests/narrationReader.ts"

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

/**
 * The book of the tests has one page for each spine item: the reader shows a
 * unit when it shows the spine item of that unit.
 */
const getShownSpineItemIndex = (reader: NarrationReader) =>
  reader.pagination.state.begin.spineItemIndex

type ControlledSource = ReturnType<typeof createControlledSource>

/**
 * A reader that shows spine item 0, whose narration plays the one unit of
 * that spine item.
 */
const mountReaderWithNarrationOnFirstSpineItem = async () => {
  const controlledSource = createControlledSource()
  const reader = await mountNarrationReader([controlledSource.source], {
    numberOfSpineItems: 5,
  })

  reader.narration.play()
  getLatest(controlledSource.narrationRequests).answerWithUnits([
    cfiOfUnit(0, 0),
  ])
  getLatest(controlledSource.playbacks).reportUnitHeard(0)
  await vi.runAllTimersAsync()

  return { reader, ...controlledSource }
}

/**
 * Ends the spine item the narration is on, and starts the next one with the
 * units of `cfis`: the first of them is the active unit, not heard yet.
 */
const narrateNextSpineItem = async (
  { narrationRequests, playbacks }: ControlledSource,
  cfis: string[],
) => {
  getLatest(playbacks).complete()
  await vi.runAllTimersAsync()
  getLatest(narrationRequests).answerWithUnits(cfis)
  await vi.runAllTimersAsync()
}

/** Takes the reader to a spine item, as a user who turns pages does. */
const goToSpineItemAsUser = async (
  reader: NarrationReader,
  spineItemIndex: number,
) => {
  reader.navigation.goToSpineItem({ indexOrId: spineItemIndex })
  await vi.runAllTimersAsync()
}

const recordNavigationRequests = (reader: NarrationReader) => {
  const targets: unknown[] = []

  reader.navigation.navigationRequest$.subscribe(({ target }) => {
    targets.push(target)
  })

  return targets
}

describe("the reader follows the narration", () => {
  it("goes to the page of the unit the narration reaches, before that unit is heard", async () => {
    const { reader, ...source } =
      await mountReaderWithNarrationOnFirstSpineItem()

    await narrateNextSpineItem(source, [cfiOfUnit(1, 0)])

    expect(reader.narration.state.status).toBe("loading")
    expect(getShownSpineItemIndex(reader)).toBe(1)
  })

  it("goes to the unit the narration reaches while the reader is still on its way to the unit before", async () => {
    const { reader, narrationRequests, playbacks } =
      await mountReaderWithNarrationOnFirstSpineItem()

    // No timer runs between the two units: the reader has not arrived at
    // spine item 1 when the narration reaches spine item 2.
    getLatest(playbacks).complete()
    getLatest(narrationRequests).answerWithUnits([cfiOfUnit(1, 0)])
    getLatest(playbacks).reportUnitHeard(0)
    getLatest(playbacks).complete()
    getLatest(narrationRequests).answerWithUnits([cfiOfUnit(2, 0)])
    const isReaderOnItsWay = !reader.pagination.state.isSettled
    await vi.runAllTimersAsync()

    expect(isReaderOnItsWay).toBe(true)
    expect(reader.narration.state.activeUnit?.spineItemIndex).toBe(2)
    expect(getShownSpineItemIndex(reader)).toBe(2)
  })

  it("stays on its page while it shows the units the narration reaches", async () => {
    const source = createControlledSource()
    const reader = await mountNarrationReader([source.source])
    const navigationRequests = recordNavigationRequests(reader)

    reader.narration.play()
    getLatest(source.narrationRequests).answerWithUnits([
      cfiOfUnit(0, 0),
      cfiOfUnit(0, 1),
    ])
    getLatest(source.playbacks).reportUnitHeard(0)
    await vi.runAllTimersAsync()
    getLatest(source.playbacks).reportUnitHeard(1)
    await vi.runAllTimersAsync()

    expect(navigationRequests).toEqual([])
    expect(getShownSpineItemIndex(reader)).toBe(0)
  })

  it("leaves a reader that was taken elsewhere where it is", async () => {
    const { reader, ...source } =
      await mountReaderWithNarrationOnFirstSpineItem()

    await goToSpineItemAsUser(reader, 3)
    await narrateNextSpineItem(source, [cfiOfUnit(1, 0)])

    expect(reader.narration.state.activeUnit?.spineItemIndex).toBe(1)
    expect(getShownSpineItemIndex(reader)).toBe(3)
  })

  it("leaves a reader that is taken elsewhere while the narration waits for the units of the next spine item", async () => {
    const { reader, narrationRequests, playbacks } =
      await mountReaderWithNarrationOnFirstSpineItem()

    // The narration asks its source for spine item 1, and has no answer yet.
    getLatest(playbacks).complete()
    await vi.runAllTimersAsync()
    await goToSpineItemAsUser(reader, 3)
    getLatest(narrationRequests).answerWithUnits([cfiOfUnit(1, 0)])
    await vi.runAllTimersAsync()

    expect(reader.narration.state.activeUnit?.spineItemIndex).toBe(1)
    expect(getShownSpineItemIndex(reader)).toBe(3)
  })

  it("leaves a reader that is taken elsewhere after a play(), before the first unit of that playback", async () => {
    const { source, narrationRequests } = createControlledSource()
    const reader = await mountNarrationReader([source], {
      numberOfSpineItems: 5,
    })

    reader.narration.play()
    await goToSpineItemAsUser(reader, 3)
    getLatest(narrationRequests).answerWithUnits([cfiOfUnit(0, 0)])
    await vi.runAllTimersAsync()

    expect(reader.narration.state.activeUnit?.spineItemIndex).toBe(0)
    expect(getShownSpineItemIndex(reader)).toBe(3)
  })

  it("follows again once the reader shows the active unit", async () => {
    const { reader, ...source } =
      await mountReaderWithNarrationOnFirstSpineItem()

    await goToSpineItemAsUser(reader, 3)
    await narrateNextSpineItem(source, [cfiOfUnit(1, 0)])
    // The user comes back to the page that is read.
    await goToSpineItemAsUser(reader, 1)
    await narrateNextSpineItem(source, [cfiOfUnit(2, 0)])

    expect(getShownSpineItemIndex(reader)).toBe(2)
  })

  it("is with the narration again when the reader is taken away, then back, before the next unit", async () => {
    const { reader, ...source } =
      await mountReaderWithNarrationOnFirstSpineItem()

    await goToSpineItemAsUser(reader, 3)
    await goToSpineItemAsUser(reader, 0)
    await narrateNextSpineItem(source, [cfiOfUnit(1, 0)])

    expect(getShownSpineItemIndex(reader)).toBe(1)
  })

  it("does not move the reader while the narration is paused", async () => {
    const { reader, ...source } =
      await mountReaderWithNarrationOnFirstSpineItem()
    const navigationRequests = recordNavigationRequests(reader)

    // The narration reaches a unit that the reader does not show, and that
    // the reader, hidden, is not taken to.
    setAreReadersHidden(true)
    await narrateNextSpineItem(source, [cfiOfUnit(1, 0)])
    reader.narration.pause()
    setAreReadersHidden(false)
    await vi.runAllTimersAsync()

    expect(navigationRequests).toEqual([])
    expect(getShownSpineItemIndex(reader)).toBe(0)
  })

  it("does not move the reader for a narration that a subscriber stops as it receives a state", async () => {
    const { reader, ...source } =
      await mountReaderWithNarrationOnFirstSpineItem()
    const navigationRequests = recordNavigationRequests(reader)

    reader.narration.state$.subscribe(({ activeUnit }) => {
      if (activeUnit?.spineItemIndex === 1) reader.narration.stop()
    })
    // The reader, hidden, is not taken to the unit before the stop.
    setAreReadersHidden(true)
    await narrateNextSpineItem(source, [cfiOfUnit(1, 0)])
    setAreReadersHidden(false)
    await vi.runAllTimersAsync()

    expect(reader.narration.state.status).toBe("idle")
    expect(navigationRequests).toEqual([])
    expect(getShownSpineItemIndex(reader)).toBe(0)
  })

  it("brings the reader to the narration at a play() that resumes it", async () => {
    const { reader, ...source } =
      await mountReaderWithNarrationOnFirstSpineItem()

    await narrateNextSpineItem(source, [cfiOfUnit(1, 0)])
    await goToSpineItemAsUser(reader, 3)
    reader.narration.pause()
    reader.narration.play()
    await vi.runAllTimersAsync()

    expect(getShownSpineItemIndex(reader)).toBe(1)
  })

  it("brings the reader to the place of a playFromCfi(), also after it was taken elsewhere", async () => {
    const { reader, narrationRequests } =
      await mountReaderWithNarrationOnFirstSpineItem()
    const navigationRequests = recordNavigationRequests(reader)

    await goToSpineItemAsUser(reader, 3)
    reader.narration.playFromCfi(cfiOfUnit(2, 0))
    getLatest(narrationRequests).answerWithUnits([cfiOfUnit(2, 0)])
    await vi.runAllTimersAsync()

    expect(getShownSpineItemIndex(reader)).toBe(2)
    // The request of the user, then one request of the follow: the reader
    // is not taken to the unit that was active before the command.
    expect(navigationRequests).toHaveLength(2)
  })

  it("brings the reader to the active unit at a playFromCfi() that starts that unit again", async () => {
    const { reader } = await mountReaderWithNarrationOnFirstSpineItem()

    await goToSpineItemAsUser(reader, 3)
    reader.narration.playFromCfi(cfiOfUnit(0, 0))
    await vi.runAllTimersAsync()

    expect(reader.narration.state.activeUnit?.cfi).toBe(cfiOfUnit(0, 0))
    expect(getShownSpineItemIndex(reader)).toBe(0)
  })

  it("asks nothing of a reader that has no size, and takes it to the active unit once it has one", async () => {
    const { reader, ...source } =
      await mountReaderWithNarrationOnFirstSpineItem()
    const navigationRequests = recordNavigationRequests(reader)

    setAreReadersHidden(true)
    await narrateNextSpineItem(source, [cfiOfUnit(1, 0)])
    await narrateNextSpineItem(source, [cfiOfUnit(2, 0)])
    const numberOfRequestsWhileHidden = navigationRequests.length
    setAreReadersHidden(false)
    await vi.runAllTimersAsync()

    expect(numberOfRequestsWhileHidden).toBe(0)
    expect(navigationRequests).toHaveLength(1)
    expect(getShownSpineItemIndex(reader)).toBe(2)
  })

  it("asks the reader once to go to a unit that it then does not show, and leaves it there", async () => {
    const { reader, ...source } =
      await mountReaderWithNarrationOnFirstSpineItem()
    const navigationRequests = recordNavigationRequests(reader)

    getLatest(source.playbacks).complete()
    await vi.runAllTimersAsync()
    // A source that gives, for spine item 1, a unit of spine item 2: the
    // reader that goes to its cfi does not show spine item 1.
    getLatest(source.narrationRequests).answerWithUnits([cfiOfUnit(2, 0)])
    // The unit starts to be heard while the reader is on its way to it: it
    // is the same unit, and the reader is not asked again for it.
    getLatest(source.playbacks).reportUnitHeard(0)
    await vi.runAllTimersAsync()
    const shownSpineItemIndexAfterUnitOfOtherSpineItem =
      getShownSpineItemIndex(reader)
    await narrateNextSpineItem(source, [cfiOfUnit(4, 0)])

    expect(navigationRequests).toHaveLength(1)
    expect(shownSpineItemIndexAfterUnitOfOtherSpineItem).toBe(2)
    // The reader could not be taken to the unit: it is not followed.
    expect(getShownSpineItemIndex(reader)).toBe(2)
  })

  it("does not follow a unit whose cfi cannot be read, and follows the next one", async () => {
    const { reader, ...source } =
      await mountReaderWithNarrationOnFirstSpineItem()

    await narrateNextSpineItem(source, [cfiOfUnit(1, 0), "not a cfi"])
    getLatest(source.playbacks).reportUnitHeard(1)
    await vi.runAllTimersAsync()
    const shownSpineItemIndexOnUnreadableUnit = getShownSpineItemIndex(reader)
    await narrateNextSpineItem(source, [cfiOfUnit(2, 0)])

    expect(shownSpineItemIndexOnUnreadableUnit).toBe(1)
    expect(getShownSpineItemIndex(reader)).toBe(2)
    // The follow reports nothing for the cfi. The painter of the active
    // unit reports it when it paints, and it paints only in a document
    // frame, which the spine items of this book do not have.
    expect(reportedErrors).toEqual([])
  })

  it("leaves a reader that is taken elsewhere while the narration is on a unit whose cfi cannot be read", async () => {
    const { reader, ...source } =
      await mountReaderWithNarrationOnFirstSpineItem()

    await narrateNextSpineItem(source, [cfiOfUnit(1, 0), "not a cfi"])
    getLatest(source.playbacks).reportUnitHeard(1)
    await vi.runAllTimersAsync()
    await goToSpineItemAsUser(reader, 3)
    await narrateNextSpineItem(source, [cfiOfUnit(2, 0)])

    expect(reader.narration.state.activeUnit?.spineItemIndex).toBe(2)
    expect(getShownSpineItemIndex(reader)).toBe(3)
  })
})
