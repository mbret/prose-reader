import type { Reader, ReaderBook, SpineItem } from "@prose-reader/core"
import type { Observable } from "rxjs"

/**
 * A piece of a book that a source can make heard: a sentence that a voice
 * speaks, or a text element with its recorded audio clip.
 */
export type NarrationUnit = {
  /**
   * Where the unit is in the book: a cfi of the book, as `reader.book.cfi` makes
   * them.
   *
   * Give the range of the text of the unit, from its first character to its
   * last: the enhancer finds the unit at a place of the book by where each
   * unit starts and ends. Both ends have to be in a text node. An end on an
   * element is not ordered with the text inside that element.
   *
   * A cfi that is not a range is a unit with no length.
   */
  cfi: string
}

/** What a source reports while it plays the units of a spine item. */
export type NarrationProgress = {
  /** The index, in the units of the spine item, of the unit that is heard. */
  unitIndex: number
}

/**
 * What a source can narrate of one spine item.
 *
 * The enhancer keeps it while the narration is on the spine item: it calls
 * `play()` again to resume after a pause, after `play()` failed, and to play
 * from a cfi of the spine item.
 */
export type SpineItemNarration = {
  /**
   * The units of the spine item, in reading order, which is the order of
   * their cfis: the unit at a place of the book is found by that order.
   *
   * The `cfi` of a unit can be a getter that works it out when it is read.
   * The enhancer reads the cfi of the units it needs, not of all of them.
   */
  units: readonly NarrationUnit[]
  /**
   * Makes the units heard in order, from the one at `startUnitIndex` to the
   * last one.
   *
   * It emits each time a unit starts to be heard, not when its sound is
   * requested or fetched, and completes once the last unit was heard. A
   * report for a unit that `units` does not have is ignored. Unsubscribing
   * stops the sound.
   */
  play: (params: { startUnitIndex: number }) => Observable<NarrationProgress>
}

/**
 * Where units and their sound come from: a voice that speaks the text of the
 * book, the audio the book ships, or anything an app writes.
 */
export type NarrationSource = {
  /**
   * What the source can narrate of a spine item. It is asked each time the
   * narration reaches the spine item.
   *
   * It emits once: `undefined`, or no unit, when the source has nothing for
   * the spine item. The enhancer then asks the next source.
   *
   * It is not asked about a spine item whose renderer says that it has no
   * text (`mayContainText`): a unit is a range of text.
   *
   * When it fails, the narration pauses at the spine item, and the next
   * `play()` asks the sources again. The spine item is not given to the next
   * source: the one that failed may be the one that narrates it.
   */
  getNarrationOfSpineItem: (params: {
    reader: Reader
    /** The book of the spine item, which the reader shows. */
    book: ReaderBook
    spineItem: SpineItem
  }) => Observable<SpineItemNarration | undefined>
  /**
   * Called at each `play()` and `playFromCfi()` that starts a playback, in
   * the same call, once the sound of the playback it replaces is stopped
   * and before anything else.
   *
   * Some browsers let a page make sound only from a click or a tap. The
   * narration can ask for its first sound later than that: it waits for the
   * pagination and for the units of the spine item. A source does here what
   * has to happen in the click itself, as `browserVoices()` does for the
   * speech of the page.
   *
   * An error thrown in the call is reported, and the playback goes on. A
   * promise that rejects is not caught. Do not send a command of the
   * narration from it.
   */
  onPlaybackRequest?: () => void
}

/** The unit the narration is on. */
export type NarrationActiveUnit = {
  /** Where the unit is in the book. */
  cfi: string
  /** The index in the spine of the item the unit belongs to. */
  spineItemIndex: number
  /** The index of the unit in the units of that spine item, from `0`. */
  unitIndex: number
}

/**
 * How a playback ended by itself, once the narration went through the last
 * spine item of the book.
 *
 * - `endOfBook`: the narration made at least one unit heard since it left
 *   `idle`, through its pauses and its `playFromCfi()`.
 * - `nothingToNarrate`: it made none, as when no source has a unit from the
 *   place it started at to the end of the book.
 */
export type NarrationEndOfPlayback = "endOfBook" | "nothingToNarrate"

export type NarrationState =
  | {
      /** Nothing is narrated. */
      status: "idle"
      activeUnit: undefined
      /**
       * How the latest playback ended, when it ended by itself. `undefined`
       * before a first playback, and after `stop()`.
       */
      endOfPlayback: NarrationEndOfPlayback | undefined
    }
  | {
      /**
       * Playback is asked, and no unit is heard yet: a source prepares the
       * spine item, or the sound of the active unit.
       */
      status: "loading"
      /**
       * The unit that is about to be heard. `undefined` while the units of
       * the spine item are not known: at a first start, between two spine
       * items, and at a `playFromCfi()` of another spine item.
       */
      activeUnit: NarrationActiveUnit | undefined
    }
  | {
      /** The active unit is heard. */
      status: "playing"
      activeUnit: NarrationActiveUnit
    }
  | {
      /** The sound is stopped, and `play()` resumes from the active unit. */
      status: "paused"
      /**
       * The unit the narration was on. `undefined` when the narration did
       * not know the unit to start with yet: `play()` starts where it was
       * about to start.
       */
      activeUnit: NarrationActiveUnit | undefined
      /**
       * Whether a source paused the narration by failing: to play, to say
       * what it narrates of the spine item, or with a unit whose cfi cannot
       * be read. `play()` tries again.
       */
      hasError: boolean
    }

export type NarrationEnhancerOptions = {
  narration: {
    /**
     * The sources of the reader, by priority. For each spine item, the
     * narration comes from the first source that has units for it.
     */
    sources: readonly NarrationSource[]
    /**
     * The color of the highlight of the active unit on the page, as a CSS
     * color. The highlight paints it partly transparent, so the text shows
     * through. A yellow, `rgb(255 213 0)`, by default.
     */
    highlightColor?: string
  }
}

export type NarrationEnhancerAPI = {
  readonly __PROSE_READER_ENHANCER_NARRATION: boolean
  narration: {
    state$: Observable<NarrationState>
    readonly state: NarrationState
    /**
     * Whether no spine item of the book shown may contain text, as in a
     * comic: the narration then has no unit to make heard. `true` while the
     * reader shows no book.
     *
     * While it is `false`, a playback can still end with `nothingToNarrate`:
     * a source learns what a spine item has when the narration reaches it.
     */
    readonly hasNothingToNarrate: boolean
    /**
     * `hasNothingToNarrate` as soon as you subscribe, then each time the
     * book shown changes it.
     */
    hasNothingToNarrate$: Observable<boolean>
    /**
     * Starts the narration, or resumes it from the active unit. It does
     * nothing while the narration is `playing` or `loading`.
     *
     * Call it from a click or a tap: some browsers let a page make sound
     * only from one.
     *
     * A first start begins at the start of the first visible page, as
     * `playFromCfi()` does for a cfi, once the pagination is settled. From
     * there the narration goes through the book, one spine item after the
     * other, and returns to `idle` after the last one.
     */
    play: () => void
    /**
     * Plays from the cfi, whatever the narration was doing: "read aloud from
     * here". It begins with the unit the cfi is in, or with the next one
     * when the cfi is between two units. After the last unit of its spine
     * item, it begins with the next spine item.
     *
     * It does nothing for a cfi that cannot be read, or that the reader
     * finds no spine item for.
     *
     * Call it from a click or a tap, as `play()`.
     */
    playFromCfi: (cfi: string) => void
    /**
     * Stops the sound and keeps the place of the narration: `play()` resumes
     * from the active unit, from its start. It does nothing while `idle`.
     */
    pause: () => void
    /**
     * Stops the sound and forgets the place of the narration, and how its
     * latest playback ended. The next `play()` is a first start.
     */
    stop: () => void
  }
}
