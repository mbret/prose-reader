import type { Reader, SpineItem } from "@prose-reader/core"
import {
  concatMap,
  defer,
  filter,
  finalize,
  from,
  map,
  type Observable,
  of,
  take,
} from "rxjs"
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
 * The document the reader loads for a spine item, `undefined` for a spine
 * item that the reader displays without one. It makes the reader load the
 * spine item, and holds it loaded until its document is there. It fails with
 * the error of a document that does not load.
 *
 * The sentences come from the tree of the document, so it does not wait for
 * the layout of the spine item.
 */
const loadDocumentOfSpineItem$ = (
  reader: Reader,
  spineItem: SpineItem,
): Observable<Document | undefined> =>
  defer(() => {
    const releaseSpineItem = reader.keepSpineItemLoaded(spineItem)

    return spineItem.watch("loadStatus").pipe(
      filter((loadStatus) => loadStatus === "loaded" || loadStatus === "error"),
      take(1),
      map(() => {
        const { loadStatus, loadError } = spineItem.value

        if (loadStatus === "error") throw loadError

        return spineItem.loadedDocument
      }),
      finalize(releaseSpineItem),
    )
  })

/**
 * A narration source that speaks the text of the book: text-to-speech. Each
 * unit is a sentence, which the engine makes heard.
 *
 * It reads the document the reader loads for a spine item, so it narrates
 * what the reader shows as a document: an HTML or XHTML document, or the
 * text layer of a PDF page. It has nothing for the rest, such as an image,
 * and does not load a spine item whose renderer says that it has no text.
 */
export const speech = ({ engine }: SpeechSourceOptions): NarrationSource => ({
  onPlaybackRequest: () => engine.onPlaybackRequest?.(),
  getNarrationOfSpineItem: ({ reader, spineItem }) => {
    if (!spineItem.renderer.mayContainText) return of(undefined)

    return loadDocumentOfSpineItem$(reader, spineItem).pipe(
      map((documentOfSpineItem): SpineItemNarration | undefined => {
        if (!documentOfSpineItem) return undefined

        // The range of a sentence keeps its document, also once the reader
        // unloads the spine item, for as long as the narration keeps the
        // units.
        const units = getSpeakableSentencesOfDocument(documentOfSpineItem).map(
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
    )
  },
})
