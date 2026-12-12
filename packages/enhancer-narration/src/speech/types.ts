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
