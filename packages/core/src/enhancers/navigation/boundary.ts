import { filter, map, type Observable, share, switchMap } from "rxjs"
import type { ReaderBook } from "../../book/createBookSession.ts"
import { waitForNavigationSettled } from "../../navigation/operators.ts"
import type { Reader } from "../../reader.ts"

export type BoundaryReachedEvent = { boundary: "start" | "end" }

/**
 * Emits when a navigation request targets a position outside
 * `reader.book.spine.boundingBox`, and nothing until the spine has one. Pure
 * geometric primitive, with no content-lifecycle semantics. For "end of book
 * reached" with lazy-load awareness, compose with readiness signals (see
 * `observeBookBoundaryReached`).
 */
export const outOfSpineBoundary = (
  reader: Reader,
): Observable<BoundaryReachedEvent> =>
  reader.book$.pipe(switchMap(outOfSpineBoundaryOfBook), share())

/** `outOfSpineBoundary`, for the navigations in one book. */
export const outOfSpineBoundaryOfBook = ({
  navigator,
}: ReaderBook): Observable<BoundaryReachedEvent> =>
  navigator.navigation$.pipe(
    filter((navigation) => navigation.triggeredBy === "user"),
    waitForNavigationSettled(navigator.navigationState$),
    map((navigation) => {
      const requested = navigation.requestedPosition
      const visibleArea = navigation.requestedVisibleArea

      return requested && visibleArea
        ? navigator.navigationResolver.getBoundaryForPosition(
            requested,
            visibleArea,
          )
        : undefined
    }),
    filter((boundary): boundary is "start" | "end" => boundary !== undefined),
    map((boundary) => ({ boundary })),
  )
