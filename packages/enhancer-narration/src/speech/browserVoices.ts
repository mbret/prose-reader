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
import { pickVoiceOfHigherQuality } from "./pickVoiceOfHigherQuality.ts"
import type { SpeechEngine, SpeechEvent } from "./types.ts"

export type BrowserVoicesOptions = {
  /**
   * Picks the voice of a text among the voices of the browser. It is called
   * for each text, so the voice can change while the narration plays.
   *
   * Without it, or when it gives `undefined`, the engine picks a voice of
   * higher quality that the device has for the language of the text: an
   * Enhanced or a Premium voice of macOS and iOS, a voice that Windows names
   * Natural. Where it knows none, the browser picks a voice for the language.
   */
  getVoice?: (params: {
    /** The language of the text, `undefined` when its document names none. */
    language: string | undefined
    /** The voices of the browser. It is empty until the browser loaded them. */
    voices: SpeechSynthesisVoice[]
  }) => SpeechSynthesisVoice | undefined
  /**
   * Whether the engine also picks among the remote voices: the voices that a
   * server makes, such as the "Online (Natural)" voices of Edge. A remote
   * voice needs the network, and its maker receives each text. `false` by
   * default.
   *
   * It does not limit the browser. Where the engine picks no voice, a browser
   * can use a remote one, as Chrome does on a device that has no voice for
   * the language.
   */
  includeRemoteVoices?: boolean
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
  includeRemoteVoices = false,
}: BrowserVoicesOptions = {}): BrowserVoicesEngine => {
  /** Whether the browser started a text of this engine: the page speaks. */
  let hasBrowserStartedText = false

  // Some browsers load their voices only once a page asks for them. Asked
  // for now, the voices are there to pick from at the first text.
  getSpeechSynthesisOfPage()?.getVoices()

  return {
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
    onPlaybackRequest: () => {
      const speechSynthesis = getSpeechSynthesisOfPage()

      if (!speechSynthesis || hasBrowserStartedText) return

      // Some browsers let a page speak only once it asked to in a click or a
      // tap, and the first text of a narration can come after that click. An
      // empty text asked for now opens the speech of the page. It is taken out
      // of the queue at once, so that the first text does not wait for the
      // browser to end it.
      speechSynthesis.speak(new SpeechSynthesisUtterance(""))
      speechSynthesis.cancel()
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
        const voices = speechSynthesis.getVoices()
        const voice =
          getVoice?.({ language, voices }) ??
          pickVoiceOfHigherQuality({ language, voices, includeRemoteVoices })
        const languageOfUtterance = voice?.lang ?? language

        if (voice) utterance.voice = voice
        if (languageOfUtterance) utterance.lang = languageOfUtterance

        return new Observable<SpeechEvent>((subscriber) => {
          utterance.onstart = () => {
            hasBrowserStartedText = true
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
  }
}
