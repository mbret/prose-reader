import { collapse } from "@prose-reader/cfi"
import type { Reader } from "@prose-reader/core"
import {
  catchError,
  combineLatest,
  defer,
  distinctUntilChanged,
  EMPTY,
  filter,
  map,
  merge,
  type Observable,
  scan,
  startWith,
  switchMap,
  tap,
} from "rxjs"
import type { NarrationActiveUnit, NarrationState } from "../types.ts"

/**
 * Whether the reader is with the narration.
 *
 * - `following`: the reader shows the active unit, or is taken to it as soon
 *   as it does not.
 * - `goingToUnit`: the reader was asked to go to the active unit, and has
 *   not arrived yet.
 * - `notFollowing`: the reader is left where it is. It was asked to go
 *   elsewhere, or it could not be taken to the unit.
 */
type FollowState = "following" | "goingToUnit" | "notFollowing"

type FollowEvent =
  | { type: "playbackRequested" }
  | { type: "unitChanged" }
  | { type: "readerAskedToGoElsewhere" }
  | { type: "unitShown" }
  | { type: "unitNotShown"; startOfUnitCfi: string }

/** The state an event leads to, and where the reader has to go for it. */
type FollowStep = {
  followState: FollowState
  /** The cfi the reader is asked to go to: the start of the active unit. */
  cfiToGoTo: string | undefined
}

const getFollowStateAfterEvent = (
  followState: FollowState,
  event: FollowEvent,
): FollowState => {
  switch (event.type) {
    // A playback that a command starts brings the reader to the narration.
    case "playbackRequested":
      return "following"
    // The reader was on its way to the unit before: it goes to this one.
    case "unitChanged":
      return followState === "goingToUnit" ? "following" : followState
    case "readerAskedToGoElsewhere":
      return "notFollowing"
    case "unitShown":
      return "following"
    // A reader that was asked to go to the unit and does not show it could
    // not be taken there. Asking again would not end.
    case "unitNotShown":
      return followState === "following" ? "goingToUnit" : "notFollowing"
  }
}

/**
 * Whether the reader shows a page that the unit has text on, each time the
 * pagination settles and each time the pages of the unit are known anew. A
 * unit that starts on the page before the first one shown is shown: a reader
 * that opens on the end of a sentence stays there. It emits nothing while
 * that is not known: while the reader moves or lays out, and until the spine
 * item of the unit is laid out.
 *
 * The pagination is not settled from the moment the reader is asked to move,
 * so a reading made after such a request describes where the reader landed.
 */
const watchIsUnitShown = (
  reader: Reader,
  { cfi, spineItemIndex }: NarrationActiveUnit,
) =>
  combineLatest([
    // Locating a cfi keeps its spine item loaded, so a unit that the
    // narration reaches far from the reader gets its pages too.
    reader
      .locateResource([
        { cfi: collapse(cfi) },
        { cfi: collapse(cfi, { to: "end" }) },
      ])
      .pipe(
        map(([startOfUnit, endOfUnit]) => ({
          firstPageOfUnit: startOfUnit?.meta.absolutePageIndex,
          lastPageOfUnit: endOfUnit?.meta.absolutePageIndex,
        })),
        startWith({ firstPageOfUnit: undefined, lastPageOfUnit: undefined }),
      ),
    reader.pagination.state$,
  ]).pipe(
    map(([{ firstPageOfUnit, lastPageOfUnit }, pagination]) => {
      if (!pagination.isSettled) return undefined

      const { begin, end } = pagination

      if (
        begin.spineItemIndex === undefined ||
        end.spineItemIndex === undefined
      ) {
        return undefined
      }

      // A unit of a spine item that the reader does not show is not shown,
      // whatever its pages: the reader goes to it without waiting for that
      // spine item to be laid out.
      if (
        spineItemIndex < begin.spineItemIndex ||
        spineItemIndex > end.spineItemIndex
      ) {
        return false
      }

      if (
        firstPageOfUnit === undefined ||
        lastPageOfUnit === undefined ||
        begin.absolutePageIndex === undefined ||
        end.absolutePageIndex === undefined
      ) {
        return undefined
      }

      return (
        lastPageOfUnit >= begin.absolutePageIndex &&
        firstPageOfUnit <= end.absolutePageIndex
      )
    }),
    filter((isUnitShown) => isUnitShown !== undefined),
  )

/** What happens to the follow while the narration is on one unit. */
const watchFollowEventsOfUnit = (
  reader: Reader,
  unit: NarrationActiveUnit,
): Observable<FollowEvent> =>
  defer(() => {
    const startOfUnitCfi = collapse(unit.cfi)

    return merge(
      reader.navigation.navigationRequest$.pipe(
        // The request of the follow itself, or one that goes where the
        // follow would take the reader.
        filter(
          ({ target }) =>
            !(target.type === "cfi" && target.value === startOfUnitCfi),
        ),
        map((): FollowEvent => ({ type: "readerAskedToGoElsewhere" })),
      ),
      watchIsUnitShown(reader, unit).pipe(
        map(
          (isUnitShown): FollowEvent =>
            isUnitShown
              ? { type: "unitShown" }
              : { type: "unitNotShown", startOfUnitCfi },
        ),
      ),
    ).pipe(startWith<FollowEvent>({ type: "unitChanged" }))
  }).pipe(
    // A unit whose cfi cannot be read is not followed, and the narration
    // plays on. The cfi is not reported here: the painter of the active unit
    // reports it when it paints that unit.
    catchError(() => EMPTY),
  )

/**
 * Makes the reader follow the narration: when the narration reaches a unit
 * that has no text on the pages the reader shows, the reader goes to the
 * page that unit starts on.
 *
 * It follows a reader that is with the narration. A reader that is asked to
 * go elsewhere is left there, and is followed again once it shows the active
 * unit, or once a command starts a playback. A layout that moves the active
 * unit to another page is not a request to go elsewhere: the reader is taken
 * to that page.
 */
export const followActiveUnitOfNarration = (
  reader: Reader,
  {
    state$,
    playbackRequest$,
  }: {
    state$: Observable<NarrationState>
    /** Each command that starts a playback, before the playback starts. */
    playbackRequest$: Observable<unknown>
  },
) =>
  merge(
    playbackRequest$.pipe(
      map((): FollowEvent => ({ type: "playbackRequested" })),
    ),
    state$.pipe(
      // The reader follows a narration that is heard, or about to be.
      map((state) =>
        state.status === "playing" || state.status === "loading"
          ? state.activeUnit
          : undefined,
      ),
      distinctUntilChanged(
        (previous, current) => previous?.cfi === current?.cfi,
      ),
      switchMap((unit) =>
        unit ? watchFollowEventsOfUnit(reader, unit) : EMPTY,
      ),
    ),
  ).pipe(
    scan<FollowEvent, FollowStep>(
      ({ followState }, event) => ({
        followState: getFollowStateAfterEvent(followState, event),
        cfiToGoTo:
          event.type === "unitNotShown" && followState === "following"
            ? event.startOfUnitCfi
            : undefined,
      }),
      { followState: "following", cfiToGoTo: undefined },
    ),
    tap(({ cfiToGoTo }) => {
      if (cfiToGoTo !== undefined) reader.navigation.goToCfi(cfiToGoTo)
    }),
  )
