import {
  type Reader,
  reportRecoveredError,
  setPropertyIfChanged,
} from "@prose-reader/core"
import { paintHighlight } from "@prose-reader/highlight"
import { isShallowEqual } from "@prose-reader/shared"
import {
  catchError,
  defer,
  distinctUntilChanged,
  EMPTY,
  ignoreElements,
  map,
  type Observable,
  of,
  switchMap,
  tap,
} from "rxjs"
import type { NarrationActiveUnit, NarrationState } from "../types.ts"

/** A yellow. */
const DEFAULT_HIGHLIGHT_COLOR_OF_ACTIVE_UNIT = "rgb(255 213 0)"

/** It fails for a unit whose cfi cannot be read. */
const paintHighlightOfUnit = (
  reader: Reader,
  { cfi }: NarrationActiveUnit,
  highlightColor: string,
) =>
  defer(() => {
    const parsedCfi = reader.cfi.parseCfi(cfi)

    if (!parsedCfi) {
      throw new Error(
        `The cfi of a unit of the narration cannot be read: "${cfi}"`,
      )
    }

    return paintHighlight(reader, of({ parsedCfi, color: highlightColor }))
  })

/**
 * Paints the active unit of the narration in the book for as long as the
 * narration has one, so the unit stays painted while the narration is
 * paused. The element of the highlight has the
 * `data-prose-reader-narration-active-unit` attribute.
 */
export const paintActiveUnitOfNarration = (
  reader: Reader,
  state$: Observable<NarrationState>,
  highlightColor = DEFAULT_HIGHLIGHT_COLOR_OF_ACTIVE_UNIT,
) =>
  state$.pipe(
    map(({ activeUnit }) => activeUnit),
    distinctUntilChanged(isShallowEqual),
    switchMap((activeUnit) => {
      if (!activeUnit) return EMPTY

      // Each unit has a highlight of its own, so an error ends the highlight
      // of that unit only: the narration goes on, and the units after it are
      // painted.
      return paintHighlightOfUnit(reader, activeUnit, highlightColor).pipe(
        // The highlight has a new element each time its document loads.
        tap(({ container }) => {
          setPropertyIfChanged(
            container.dataset,
            "proseReaderNarrationActiveUnit",
            "",
          )
        }),
        ignoreElements(),
        catchError((error: unknown) => {
          reportRecoveredError(error)

          return EMPTY
        }),
      )
    }),
  )
