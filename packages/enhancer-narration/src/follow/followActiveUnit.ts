import { collapse } from "@prose-reader/cfi"
import type { Reader } from "@prose-reader/core"
import {
  combineLatest,
  distinctUntilChanged,
  filter,
  ignoreElements,
  map,
  merge,
  type Observable,
  of,
  share,
  switchScan,
  take,
  tap,
} from "rxjs"
import type { NarrationActiveUnit, NarrationState } from "../types.ts"

/**
 * A narration that plays nothing: it is idle or paused. The playback that
 * comes next starts wherever its first unit is.
 */
const NO_PLAYBACK = "noPlayback"

/** Whether the reader shows the page the active unit starts on. */
type ReaderPlace = { isOnPageOfActiveUnit: boolean }

/**
 * Whether the page a cfi is on is one of the pages the reader shows, each
 * time that changes. It emits nothing while that is not known: while the
 * reader moves or lays out, and until the spine item of the cfi is laid out.
 */
const watchIsCfiOnShownPages = (reader: Reader, cfi: string) =>
  combineLatest([
    // Locating a cfi keeps its spine item loaded, so a unit that the
    // narration reaches far from the reader has a page too.
    reader.locateResource({ cfi }),
    reader.pagination.state$,
  ]).pipe(
    map(([{ meta }, pagination]) => {
      const pageOfCfi = meta.absolutePageIndex
      const firstShownPage = pagination.begin.absolutePageIndex
      const lastShownPage = pagination.end.absolutePageIndex

      return !pagination.isSettled ||
        pageOfCfi === undefined ||
        firstShownPage === undefined ||
        lastShownPage === undefined
        ? undefined
        : pageOfCfi >= firstShownPage && pageOfCfi <= lastShownPage
    }),
    filter((isOnShownPages) => isOnShownPages !== undefined),
    distinctUntilChanged(),
  )

/**
 * Makes the reader follow the narration: when the narration reaches a unit
 * that starts on a page the reader does not show, the reader goes to that
 * page.
 *
 * It follows only a reader that was with the narration, on the page of the
 * unit before. A reader that the user took elsewhere stays there, and is
 * followed again once it shows the active unit, or at the next playback: a
 * `play()` after a pause or a stop brings the reader to the narration.
 */
export const followActiveUnitOfNarration = (
  reader: Reader,
  state$: Observable<NarrationState>,
) =>
  state$.pipe(
    map((state) =>
      state.status === "idle" || state.status === "paused"
        ? NO_PLAYBACK
        : state.activeUnit,
    ),
    // A playback whose unit is not known yet changes nothing.
    filter((activeUnitOrNoPlayback) => activeUnitOrNoPlayback !== undefined),
    distinctUntilChanged(
      (previous, current) =>
        previous === current ||
        (previous !== NO_PLAYBACK &&
          current !== NO_PLAYBACK &&
          previous.cfi === current.cfi),
    ),
    switchScan(
      (
        readerPlace: ReaderPlace,
        activeUnitOrNoPlayback: NarrationActiveUnit | typeof NO_PLAYBACK,
      ): Observable<ReaderPlace> => {
        if (activeUnitOrNoPlayback === NO_PLAYBACK) {
          return of({ isOnPageOfActiveUnit: true })
        }

        const startOfUnitCfi = collapse(activeUnitOrNoPlayback.cfi)
        const isUnitOnShownPages$ = watchIsCfiOnShownPages(
          reader,
          startOfUnitCfi,
        ).pipe(share())

        return merge(
          isUnitOnShownPages$.pipe(
            map((isOnPageOfActiveUnit) => ({ isOnPageOfActiveUnit })),
          ),
          // Where the unit is when the narration reaches it, once: a reader
          // that leaves the unit afterwards is left where it goes.
          isUnitOnShownPages$.pipe(
            take(1),
            filter(
              (isOnShownPages) =>
                !isOnShownPages && readerPlace.isOnPageOfActiveUnit,
            ),
            tap(() => reader.navigation.goToCfi(startOfUnitCfi)),
            ignoreElements(),
          ),
        )
      },
      { isOnPageOfActiveUnit: true },
    ),
  )
