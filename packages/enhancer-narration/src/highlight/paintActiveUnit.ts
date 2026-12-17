import {
  type ProseParsedCfi,
  type Reader,
  setPropertyIfChanged,
} from "@prose-reader/core"
import { paintHighlight } from "@prose-reader/highlight"
import {
  EMPTY,
  ignoreElements,
  type Observable,
  of,
  switchMap,
  tap,
} from "rxjs"

/** A yellow. */
const DEFAULT_HIGHLIGHT_COLOR_OF_ACTIVE_UNIT = "rgb(255 213 0)"

/**
 * Paints the active unit of the narration in the book for as long as the
 * narration has one, so the unit stays painted while the narration is
 * paused. The element of the highlight has the
 * `data-prose-reader-narration-active-unit` attribute.
 *
 * `parsedCfiOfActiveUnit$` gives `undefined` while the narration has no
 * active unit, and for a unit whose cfi cannot be read: that unit is not
 * painted.
 */
export const paintActiveUnitOfNarration = (
  reader: Reader,
  parsedCfiOfActiveUnit$: Observable<ProseParsedCfi | undefined>,
  highlightColor = DEFAULT_HIGHLIGHT_COLOR_OF_ACTIVE_UNIT,
) =>
  parsedCfiOfActiveUnit$.pipe(
    switchMap((parsedCfiOfActiveUnit) => {
      if (!parsedCfiOfActiveUnit) return EMPTY

      return paintHighlight(
        reader,
        of({ parsedCfi: parsedCfiOfActiveUnit, color: highlightColor }),
      ).pipe(
        // The highlight has a new element each time its document loads.
        tap(({ container }) => {
          setPropertyIfChanged(
            container.dataset,
            "proseReaderNarrationActiveUnit",
            "",
          )
        }),
        ignoreElements(),
      )
    }),
  )
