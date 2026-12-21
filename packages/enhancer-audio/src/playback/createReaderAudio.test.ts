/* @vitest-environment happy-dom */

import { BehaviorSubject } from "rxjs"
import { afterEach, describe, expect, it, vi } from "vitest"
import {
  createAudio,
  createManifestSpineItem,
  createReader,
  flush,
} from "../tests/audioReader.ts"
import type { AudioEnhancerState } from "../types.ts"
import { createReaderAudio } from "./createReaderAudio.ts"
import type { AudioControllerBook } from "./types.ts"

/**
 * A reader whose book the test replaces, with the pagination and the
 * navigation of the first book's stand-in.
 */
const createReaderOfTwoBooks = () => {
  const firstBook = createReader({
    spineItems: [createManifestSpineItem({ id: `first-track`, index: 0 })],
  })
  const secondBook = createReader({
    spineItems: [
      createManifestSpineItem({ id: `second-track-1`, index: 0 }),
      createManifestSpineItem({ id: `second-track-2`, index: 1 }),
    ],
  })
  const book$ = new BehaviorSubject<AudioControllerBook>(firstBook.reader.book)
  const { audio, visualizer } = createAudio()
  const readerAudio = createReaderAudio({
    reader: {
      book$,
      pagination: firstBook.reader.pagination,
      navigation: firstBook.reader.navigation,
    },
    audio,
    visualizer,
  })

  vi.spyOn(audio.element, `play`).mockImplementation(() => Promise.resolve())

  return {
    audio,
    readerAudio,
    showSecondBook: () => book$.next(secondBook.reader.book),
  }
}

describe(`Given the audio of a reader`, () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it(`gives the tracks of each book shown`, () => {
    const { readerAudio, showSecondBook } = createReaderOfTwoBooks()
    const states: AudioEnhancerState[] = []

    readerAudio.api.state$.subscribe((state) => states.push(state))
    showSecondBook()

    expect(states.map(({ tracks }) => tracks.map(({ id }) => id))).toEqual([
      [`first-track`],
      [`second-track-1`, `second-track-2`],
    ])
    expect(readerAudio.api.state.tracks).toHaveLength(2)

    readerAudio.destroy()
  })

  it(`unloads the source of the previous book when the book changes`, async () => {
    const { audio, readerAudio, showSecondBook } = createReaderOfTwoBooks()

    readerAudio.api.select(`first-track`, { navigate: false, play: true })
    await flush()

    expect(audio.hasSource).toBe(true)
    expect(readerAudio.api.state.currentTrack?.id).toBe(`first-track`)

    showSecondBook()

    expect(audio.hasSource).toBe(false)
    expect(readerAudio.api.state.currentTrack).toBeUndefined()

    readerAudio.destroy()
  })

  it(`sends the commands to the book shown`, async () => {
    const { readerAudio, showSecondBook } = createReaderOfTwoBooks()

    showSecondBook()

    readerAudio.api.select(`first-track`, { navigate: false })
    await flush()

    expect(readerAudio.api.state.currentTrack).toBeUndefined()

    readerAudio.api.select(`second-track-2`, { navigate: false })
    await flush()

    expect(readerAudio.api.state.currentTrack?.id).toBe(`second-track-2`)

    readerAudio.destroy()
  })
})
