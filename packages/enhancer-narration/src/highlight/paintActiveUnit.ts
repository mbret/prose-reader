import { type Reader, upsertCSSToFrame } from "@prose-reader/core"
import { distinctUntilChanged, EMPTY, map, Observable, switchMap } from "rxjs"
import type { NarrationState } from "../types.ts"

/**
 * The name of the CSS custom highlight that holds the active unit, in the
 * document of its spine item: `::highlight(prose-reader-narration-active-unit)`
 * styles it.
 */
export const NARRATION_ACTIVE_UNIT_HIGHLIGHT_NAME =
  "prose-reader-narration-active-unit"

const STYLE_ELEMENT_ID = "prose-reader-narration-style"

/**
 * The colors a browser gives to marked text. They are set together, so the
 * text stays readable on any theme of the book.
 */
const DEFAULT_STYLE = `::highlight(${NARRATION_ACTIVE_UNIT_HIGHLIGHT_NAME}) { background-color: Mark; color: MarkText; }`

/**
 * Paints the range as the active unit, in the document of the frame, for as
 * long as it is subscribed to. The browser paints a custom highlight itself:
 * nothing is measured, and the layout of the document does not change.
 *
 * It does nothing in a browser without the CSS Custom Highlight API.
 */
const paintRangeAsActiveUnit = (
  range: Range,
  frame: HTMLIFrameElement | undefined,
) =>
  new Observable<never>(() => {
    // The registry and the constructor of the window of the frame, not of
    // the window of the reader.
    const windowOfRange = frame?.contentDocument?.defaultView
    const highlights = windowOfRange?.CSS?.highlights

    if (!windowOfRange?.Highlight || !highlights) return

    // First in the head: a style of the app for the highlight comes after
    // it, and wins.
    upsertCSSToFrame(frame, STYLE_ELEMENT_ID, DEFAULT_STYLE, true)

    highlights.set(
      NARRATION_ACTIVE_UNIT_HIGHLIGHT_NAME,
      new windowOfRange.Highlight(range),
    )

    return () => {
      highlights.delete(NARRATION_ACTIVE_UNIT_HIGHLIGHT_NAME)
    }
  })

/**
 * Paints the active unit of the narration in the book, while its spine item
 * has a loaded document: when the unit changes, and again each time the
 * document loads. The unit stays painted while the narration is paused.
 */
export const paintActiveUnitOfNarration = (
  reader: Reader,
  state$: Observable<NarrationState>,
) =>
  state$.pipe(
    map(({ activeUnit }) => activeUnit),
    distinctUntilChanged(
      (previous, current) =>
        previous?.cfi === current?.cfi &&
        previous?.spineItemIndex === current?.spineItemIndex,
    ),
    switchMap((activeUnit) => {
      const spineItem =
        activeUnit && reader.spineItemsManager.get(activeUnit.spineItemIndex)

      if (!activeUnit || !spineItem) return EMPTY

      return spineItem.watch("loadStatus").pipe(
        map(() => spineItem.loadedDocument),
        distinctUntilChanged(),
        switchMap((loadedDocument) => {
          // A cfi resolves in a loaded document only.
          const range = loadedDocument
            ? reader.cfi.resolveCfi({ cfi: activeUnit.cfi }).range
            : undefined

          return range
            ? paintRangeAsActiveUnit(
                range,
                spineItem.renderer.getDocumentFrame(),
              )
            : EMPTY
        }),
      )
    }),
  )
