import { createReader } from "@prose-reader/core"
import {
  NARRATION_ACTIVE_UNIT_HIGHLIGHT_NAME,
  narrationEnhancer,
  type SpeechEngine,
  type SpeechEvent,
  speech,
} from "@prose-reader/enhancer-narration"
import { Observable } from "rxjs"
import { NUMBERED_SENTENCES_BOOK } from "../../server/numberedSentences"
import { openFixtureBook } from "../fixtureBook"

async function run() {
  const spokenTexts: string[] = []
  const voiceStarted: SpeechEvent = { type: "start" }

  let endTextBeingSpoken = () => {}

  /** A voice that starts each text at once, and ends it when a spec says so. */
  const engine: SpeechEngine = {
    speak: ({ text }) =>
      new Observable<SpeechEvent>((subscriber) => {
        spokenTexts.push(text)
        subscriber.next(voiceStarted)
        endTextBeingSpoken = () => subscriber.complete()
      }),
  }

  const reader = narrationEnhancer(createReader)({
    ...(await openFixtureBook(NUMBERED_SENTENCES_BOOK)),
    pageTurnAnimation: "none",
    layoutLayerTransition: false,
    narration: { sources: [speech({ engine })] },
  })

  const container = document.getElementById(`app`)

  if (!container) throw new Error("the page has no app element")

  reader.mount(container)

  // @ts-expect-error export for debug
  window.reader = reader
  // @ts-expect-error export for the specs
  window.spokenTexts = spokenTexts
  // @ts-expect-error export for the specs
  window.endTextBeingSpoken = () => endTextBeingSpoken()
  // @ts-expect-error export for the specs
  window.activeUnitHighlightName = NARRATION_ACTIVE_UNIT_HIGHLIGHT_NAME
}

run()
