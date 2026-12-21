import {
  EMPTY,
  filter,
  first,
  identity,
  map,
  type Observable,
  of,
  share,
  switchMap,
  timeout,
} from "rxjs"
import { takeUntilNextNavigationSettled } from "../../navigation/operators.ts"
import type { Reader } from "../../reader.ts"
import {
  type BoundaryReachedEvent,
  outOfSpineBoundaryOfBook,
} from "./boundary.ts"

const DEFAULT_ITEM_READINESS_TIMEOUT_MS = 5_000

export type BookBoundaryReachedOptions = {
  /**
   * Max wait for the last spine item to become ready before dropping an
   * `"end"` event. `Infinity` waits indefinitely. Ignored for `"start"`
   * (always emits immediately).
   *
   * @defaultValue 5000
   */
  itemReadinessTimeoutMs?: number
}

export type BookBoundaryReachedEvent = BoundaryReachedEvent

/**
 * Product-level "user reached the start/end of the book" signal: composes
 * {@link outOfSpineBoundaryOfBook} with last-item readiness so `"end"` events are
 * withheld while the spine is still growing through lazy loads. `"start"`
 * passes through immediately.
 */
export const observeBookBoundaryReached = (
  reader: Reader,
  {
    itemReadinessTimeoutMs = DEFAULT_ITEM_READINESS_TIMEOUT_MS,
  }: BookBoundaryReachedOptions = {},
): Observable<BookBoundaryReachedEvent> =>
  reader.book$.pipe(
    switchMap((book) =>
      outOfSpineBoundaryOfBook(book).pipe(
        switchMap((event) => {
          if (event.boundary === "start") return of(event)

          const items = book.spineItemsManager.items
          const lastItem = items[items.length - 1]
          if (!lastItem) return EMPTY

          if (lastItem.value.isReady) return of(event)

          return lastItem.isReady$.pipe(
            filter(Boolean),
            first(),
            map(() => event),
            itemReadinessTimeoutMs === Infinity
              ? identity
              : timeout({
                  first: itemReadinessTimeoutMs,
                  with: () => EMPTY,
                }),
            takeUntilNextNavigationSettled(book.navigator),
          )
        }),
      ),
    ),
    share(),
  )
