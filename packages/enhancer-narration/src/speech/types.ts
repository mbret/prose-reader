import type { Observable } from "rxjs"
import type { NarrationUnit } from "../types.ts"

/** What an engine reports while it speaks a text. */
export type SpeechEvent = {
  /** The voice starts to be heard. */
  type: "start"
}

/** What makes a text heard: the voices of the browser, or a voice service. */
export type SpeechEngine = {
  /**
   * Speaks a text.
   *
   * It emits `start` once the voice is heard, not when the sound is asked for
   * or fetched, and completes once the text was spoken. Unsubscribing stops
   * the voice.
   */
  speak: (params: {
    text: string
    /** The language of the text, `undefined` when its document names none. */
    language: string | undefined
  }) => Observable<SpeechEvent>
  /**
   * Called when a playback is requested, in the same call as the `play()` or
   * the `playFromCfi()` of the narration, which an app makes from a click or
   * a tap. The first text can come later than that. An engine does here what
   * a browser allows only in the click itself.
   *
   * An error thrown in the call is reported, and the playback goes on.
   */
  onPlaybackRequest?: () => void
}

/** A sentence of a spine item, as the speech source narrates it. */
export type SpeechUnit = NarrationUnit & {
  /** What the voice says: the sentence on one line. */
  text: string
  /**
   * The language of the sentence: the closest `lang` or `xml:lang` attribute
   * of the text it starts in. `undefined` when the document names none.
   */
  language: string | undefined
}

export type SpeechSourceOptions = {
  engine: SpeechEngine
}
