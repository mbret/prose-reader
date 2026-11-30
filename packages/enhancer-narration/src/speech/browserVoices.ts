import {
  defer,
  fromEvent,
  map,
  Observable,
  of,
  startWith,
  tap,
  throwError,
} from "rxjs"
import type { SpeechEngine, SpeechEvent } from "./types.ts"

export type BrowserVoicesOptions = {
  /**
   * Picks the voice of a text among the voices of the browser. It is called
   * for each text, so the voice can change while the narration plays.
   *
   * Without it, or when it gives `undefined`, the browser picks a voice for
   * the language of the text.
   */
  getVoice?: (params: {
    /** The language of the text, `undefined` when its document names none. */
    language: string | undefined
    /** The voices of the browser. It is empty until the browser loaded them. */
    voices: SpeechSynthesisVoice[]
  }) => SpeechSynthesisVoice | undefined
}

export type BrowserVoicesEngine = SpeechEngine & {
  /**
   * The voices of the browser, and each change of them. A browser can load
   * its voices after the page: the list is then empty at first.
   */
  voices$: Observable<SpeechSynthesisVoice[]>
}

/**
 * The speech synthesis of the page, `undefined` where the browser has none:
 * an Android WebView, or a page that is not rendered in a browser.
 */
const getSpeechSynthesisOfPage = (): SpeechSynthesis | undefined =>
  globalThis.speechSynthesis

/**
 * A speech engine that speaks with the voices of the browser: the Web Speech
 * API. It needs no key. Most voices are those of the device. Some browsers
 * also list voices that a server makes, which need the network.
 *
 * The page has one speech synthesis: one engine speaks at a time, and what
 * stops its voice stops any other speech of the page.
 */
export const browserVoices = ({
  getVoice,
}: BrowserVoicesOptions = {}): BrowserVoicesEngine => ({
  voices$: defer(() => {
    const speechSynthesis = getSpeechSynthesisOfPage()

    if (!speechSynthesis) return of<SpeechSynthesisVoice[]>([])

    // The speech synthesis of an older Safari has voices, and no events.
    if (typeof speechSynthesis.addEventListener !== "function") {
      return of(speechSynthesis.getVoices())
    }

    return fromEvent(speechSynthesis, "voiceschanged").pipe(
      startWith(undefined),
      map(() => speechSynthesis.getVoices()),
    )
  }),
  onPlaybackRequested: () => {
    // Some browsers let a page speak only once it spoke in a click or a tap,
    // and the first text of a narration comes after that click. An empty
    // text spoken now opens the speech of the page for the texts to come.
    getSpeechSynthesisOfPage()?.speak(new SpeechSynthesisUtterance(""))
  },
  speak: ({ text, language }) =>
    defer(() => {
      const speechSynthesis = getSpeechSynthesisOfPage()

      if (!speechSynthesis) {
        return throwError(
          () => new Error("This browser has no speech synthesis"),
        )
      }

      const utterance = new SpeechSynthesisUtterance(text)
      const voice = getVoice?.({
        language,
        voices: speechSynthesis.getVoices(),
      })
      const languageOfUtterance = voice?.lang ?? language

      if (voice) utterance.voice = voice
      if (languageOfUtterance) utterance.lang = languageOfUtterance

      return new Observable<SpeechEvent>((subscriber) => {
        utterance.onstart = () => {
          subscriber.next({ type: "start" })
        }
        utterance.onend = () => {
          subscriber.complete()
        }
        utterance.onerror = ({ error }) => {
          subscriber.error(
            new Error(`The browser could not speak the text: ${error}`),
          )
        }

        speechSynthesis.speak(utterance)

        // The handlers also keep the utterance from being collected while it
        // is spoken: a browser can drop the events of one that is.
        return () => {
          // A browser reports the text it is told to stop as an error.
          utterance.onstart = null
          utterance.onend = null
          utterance.onerror = null
        }
      }).pipe(
        // Only a text that is still spoken is stopped. The synthesis has one
        // queue for the page: emptied after a text that ended, it could drop
        // the text that the narration asks for next.
        tap({ unsubscribe: () => speechSynthesis.cancel() }),
      )
    }),
})
