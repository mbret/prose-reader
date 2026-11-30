import { concatMap, from, map, type Observable } from "rxjs"
import type {
  NarrationProgress,
  NarrationSource,
  SpineItemNarration,
} from "../types.ts"
import { getSpeakableSentencesOfDocument } from "./sentences.ts"
import type { SpeechEngine, SpeechSourceOptions, SpeechUnit } from "./types.ts"

/**
 * Speaks the units in order, one text at a time, and reports each unit when
 * the voice of its text starts.
 */
const speakUnitsFromIndex = (
  engine: SpeechEngine,
  units: readonly SpeechUnit[],
  startUnitIndex: number,
): Observable<NarrationProgress> =>
  from(units.slice(startUnitIndex)).pipe(
    concatMap(({ text, language }, indexFromStartUnit) =>
      engine
        .speak({ text, language })
        .pipe(map(() => ({ unitIndex: startUnitIndex + indexFromStartUnit }))),
    ),
  )

/**
 * A unit whose cfi is worked out when it is first read. A chapter can have
 * thousands of sentences, and the cfi of each one costs a walk of its
 * siblings: the narration reads the cfi of the units it plays or looks up.
 */
const createSpeechUnit = ({
  text,
  language,
  getCfi,
}: Pick<SpeechUnit, "text" | "language"> & { getCfi: () => string }) => {
  let knownCfi: string | undefined

  return {
    text,
    language,
    get cfi() {
      knownCfi ??= getCfi()

      return knownCfi
    },
  } satisfies SpeechUnit
}

/**
 * A narration source that speaks the text of the book: text-to-speech. Each
 * unit is a sentence, which the engine makes heard.
 *
 * It reads a spine item through `reader.renderHeadless()`, so it narrates
 * what has a headless document: an HTML or XHTML document, or the text layer
 * of a PDF page. It has nothing for the rest, such as an image.
 */
export const speech = ({ engine }: SpeechSourceOptions): NarrationSource => ({
  onPlaybackRequested: () => engine.onPlaybackRequested?.(),
  getNarrationOfSpineItem: ({ reader, spineItem }) =>
    reader.renderHeadless(spineItem.index).pipe(
      map((headlessDocument): SpineItemNarration | undefined => {
        if (!headlessDocument) return undefined

        // The range of a sentence keeps the headless document, for as long
        // as the narration keeps the units.
        const units = getSpeakableSentencesOfDocument(headlessDocument.doc).map(
          ({ range, text, language }) =>
            createSpeechUnit({
              text,
              language,
              getCfi: () =>
                reader.cfi.generateCfiFromRange(range, spineItem.item),
            }),
        )

        return {
          units,
          play: ({ startUnitIndex }) =>
            speakUnitsFromIndex(engine, units, startUnitIndex),
        }
      }),
    ),
})
