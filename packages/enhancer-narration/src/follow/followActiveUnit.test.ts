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
    const { reader } = await mountReaderWithNarrationOnFirstSpineItem()

    reader.narration.pause()
    await goToSpineItemAsUser(reader, 3)

    expect(getShownSpineItemIndex(reader)).toBe(3)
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

    await goToSpineItemAsUser(reader, 3)
    reader.narration.playFromCfi(cfiOfUnit(2, 0))
    getLatest(narrationRequests).answerWithUnits([cfiOfUnit(2, 0)])
    await vi.runAllTimersAsync()

    expect(getShownSpineItemIndex(reader)).toBe(2)
  })

  it("asks the reader once to go to a unit that it then does not show, and leaves it there", async () => {
    const { reader, ...source } =
      await mountReaderWithNarrationOnFirstSpineItem()
    const navigationRequests = recordNavigationRequests(reader)

    // A source that gives, for spine item 1, a unit of spine item 2: the
    // reader that goes to its cfi does not show spine item 1.
    await narrateNextSpineItem(source, [cfiOfUnit(2, 0)])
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
    // The follow does not report the cfi: the painter of the active unit
    // does, when it paints that unit.
    expect(reportedErrors).toEqual([])
  })

  it("stops with the reader", async () => {
    const { reader, ...source } =
      await mountReaderWithNarrationOnFirstSpineItem()
    const navigationRequests = recordNavigationRequests(reader)

    reader.destroy()
    getLatest(source.playbacks).complete()
    await vi.runAllTimersAsync()

    expect(navigationRequests).toEqual([])
  })
})
