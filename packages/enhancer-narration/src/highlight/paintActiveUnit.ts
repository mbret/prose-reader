import {
  type Reader,
  reportRecoveredError,
  upsertCSSToFrame,
} from "@prose-reader/core"
import { isShallowEqual } from "@prose-reader/shared"
import {
  catchError,
  defer,
  distinctUntilChanged,
  EMPTY,
  map,
  Observable,
  switchMap,
} from "rxjs"
import type { NarrationState } from "../types.ts"

/**
 * The name of the CSS custom highlight that holds the active unit, in the
 * document of its spine item: `::highlight(prose-reader-narration-active-unit)`
 * styles it.
 */
export const NARRATION_ACTIVE_UNIT_HIGHLIGHT_NAME =
  "prose-reader-narration-active-unit"

const ACTIVE_UNIT_STYLE_ELEMENT_ID = "prose-reader-narration-active-unit-style"

/**
 * A background that the text shows through, and no text color: the text
 * keeps its own on any theme of the book, and the text layer of a PDF page,
 * which is transparent over the image of the page, stays so.
 */
const DEFAULT_ACTIVE_UNIT_STYLE = `::highlight(${NARRATION_ACTIVE_UNIT_HIGHLIGHT_NAME}) { background-color: rgb(255 213 0 / 0.4); }`

/**
 * Paints the range as the active unit, in the document of the frame, for as
 * long as it is subscribed to. The browser paints a custom highlight itself:
 * nothing is measured, and the layout of the document does not change.
 */
const paintRangeAsActiveUnit = (
  range: Range,
  frame: HTMLIFrameElement,
  windowOfFrame: Window & typeof globalThis,
) =>
  new Observable<never>(() => {
    // First in the head: a style of the app for the highlight comes after
    // it, and wins.
    upsertCSSToFrame(
      frame,
      ACTIVE_UNIT_STYLE_ELEMENT_ID,
      DEFAULT_ACTIVE_UNIT_STYLE,
      true,
    )

    // The registry and the constructor of the window of the frame, not of
    // the window of the reader.
    windowOfFrame.CSS.highlights.set(
      NARRATION_ACTIVE_UNIT_HIGHLIGHT_NAME,
      new windowOfFrame.Highlight(range),
    )

    return () => {
      windowOfFrame.CSS.highlights.delete(NARRATION_ACTIVE_UNIT_HIGHLIGHT_NAME)
    }
  })

/**
 * Paints the active unit of the narration in the book, while its spine item
 * has a loaded document: when the unit changes, and again each time the
 * document loads. The unit stays painted while the narration is paused.
 *
 * It paints nothing in a browser without the CSS Custom Highlight API.
 */
export const paintActiveUnitOfNarration = (
  reader: Reader,
  state$: Observable<NarrationState>,
) =>
  state$.pipe(
    map(({ activeUnit }) => activeUnit),
    distinctUntilChanged(isShallowEqual),
    switchMap((activeUnit) => {
      const spineItem =
        activeUnit && reader.spineItemsManager.get(activeUnit.spineItemIndex)

      if (!activeUnit || !spineItem) return EMPTY

      return spineItem.watch("loadStatus").pipe(
        map(() => spineItem.loadedDocument),
        distinctUntilChanged(),
        switchMap((loadedDocument) =>
          defer(() => {
            const frame = spineItem.renderer.getDocumentFrame()
            const windowOfFrame = loadedDocument?.defaultView

            if (
              !frame ||
              !windowOfFrame?.Highlight ||
              !windowOfFrame.CSS?.highlights
            ) {
              return EMPTY
            }

            const parsedCfi = reader.cfi.parseCfi(activeUnit.cfi)

            if (!parsedCfi) {
              throw new Error(
                `The cfi of a unit of the narration cannot be read: "${activeUnit.cfi}"`,
              )
            }

            // A cfi resolves in a loaded document only.
            const { range } = reader.cfi.resolveCfi(parsedCfi)

            return range
              ? paintRangeAsActiveUnit(range, frame, windowOfFrame)
              : EMPTY
          }).pipe(
            // A unit whose cfi cannot be read is not painted. The narration
            // goes on, and the units after it are painted.
            catchError((error: unknown) => {
              reportRecoveredError(error)

              return EMPTY
            }),
          ),
        ),
      )
    }),
  )
