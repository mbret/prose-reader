import { EMPTY, type Observable, of, switchMap } from "rxjs"
import type { ReaderBook } from "../book/createReaderBook.ts"
import type { Navigator } from "./Navigator.ts"
import type { UserNavigationEntry } from "./types.ts"

/**
 * The book the reader shows, undefined while it shows none. It emits the
 * current one as soon as you subscribe, then each new one, and completes when
 * the reader is destroyed.
 */
export type CurrentReaderBook = Observable<ReaderBook | undefined> & {
  readonly value: ReaderBook | undefined
}

const getCurrentNavigator = (book$: CurrentReaderBook) => {
  const book = book$.value

  if (!book) throw new Error(`The reader shows no book to navigate.`)

  return book.navigator
}

/**
 * Follows the streams of the navigator of each book the reader shows. Without
 * a book, it gives `whileNoBook`.
 */
const followNavigator = <Value>(
  book$: CurrentReaderBook,
  selectStream: (navigator: Navigator) => Observable<Value>,
  whileNoBook: Observable<Value> = EMPTY,
) =>
  book$.pipe(
    switchMap((book) => (book ? selectStream(book.navigator) : whileNoBook)),
  )

/**
 * The navigation of the reader: the commands and the streams of the
 * navigator of the book it shows. Each stream follows the navigator of each
 * new book and emits nothing of the previous one once the book changes. Each
 * completes when the reader is destroyed.
 */
export const createReaderNavigation = (book$: CurrentReaderBook) => ({
  /** The navigation the reader is at in its book. */
  getNavigation: () => getCurrentNavigator(book$).getNavigation(),
  navigate: (to: UserNavigationEntry) => {
    getCurrentNavigator(book$).navigate(to)
  },
  /** Holds the navigation for a pan, and returns its release. */
  lock: () => getCurrentNavigator(book$).lock(),
  /** Whether a `lock()` is held. */
  isLocked$: followNavigator(
    book$,
    (navigator) => navigator.isLocked$,
    of(false),
  ),
  /** `busy` while a navigation or a lock holds the viewport, `free` otherwise. */
  navigationState$: followNavigator(
    book$,
    (navigator) => navigator.navigationState$,
    of(`free` as const),
  ),
  /** Every navigation as it happens, restorations included. */
  navigation$: followNavigator(book$, (navigator) => navigator.navigation$),
  /**
   * Each request made through `navigate()` whose target names a place in
   * the book, once the reader has handled it.
   */
  navigationRequest$: followNavigator(
    book$,
    (navigator) => navigator.navigationRequest$,
  ),
  /**
   * The latest navigation, and whether it holds on the current layout:
   * whether its position and the pages agree.
   */
  navigationAgainstCurrentLayout$: followNavigator(
    book$,
    (navigator) => navigator.navigationAgainstCurrentLayout$,
  ),
  /** The position of the latest navigation, only when it changes. */
  position$: followNavigator(book$, (navigator) => navigator.position$),
  /** Where the reader is in the book: the cfi to save and reopen at. */
  readingPosition$: followNavigator(
    book$,
    (navigator) => navigator.readingPosition$,
  ),
})

export type ReaderNavigation = ReturnType<typeof createReaderNavigation>
