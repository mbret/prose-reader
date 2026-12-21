import { EMPTY, type Observable, of, switchMap } from "rxjs"
import type { CurrentBookSession } from "../book/createBookSession.ts"
import type { Navigator } from "./Navigator.ts"
import type { UserNavigationEntry } from "./types.ts"

const getCurrentNavigator = (session$: CurrentBookSession) => {
  const session = session$.value

  if (!session) throw new Error(`The reader shows no book to navigate.`)

  return session.book.navigator
}

/**
 * Follows the streams of the navigator of each book the reader shows. Without
 * a book, it gives `whileNoBook`.
 */
const followNavigator = <Value>(
  session$: CurrentBookSession,
  selectStream: (navigator: Navigator) => Observable<Value>,
  whileNoBook: Observable<Value> = EMPTY,
) =>
  session$.pipe(
    switchMap((session) =>
      session ? selectStream(session.book.navigator) : whileNoBook,
    ),
  )

/**
 * The navigation of the reader: the commands and the streams of the
 * navigator of the book it shows. Each stream follows the navigator of each
 * new book and emits nothing of the previous one once the book changes. Each
 * completes when the reader is destroyed.
 */
export const createReaderNavigation = (session$: CurrentBookSession) => ({
  /** The navigation the reader is at in its book. */
  getNavigation: () => getCurrentNavigator(session$).getNavigation(),
  navigate: (to: UserNavigationEntry) => {
    getCurrentNavigator(session$).navigate(to)
  },
  /** Holds the navigation for a pan, and returns its release. */
  lock: () => getCurrentNavigator(session$).lock(),
  /** Whether a `lock()` is held. */
  isLocked$: followNavigator(
    session$,
    (navigator) => navigator.isLocked$,
    of(false),
  ),
  /** `busy` while a navigation or a lock holds the viewport, `free` otherwise. */
  navigationState$: followNavigator(
    session$,
    (navigator) => navigator.navigationState$,
    of(`free` as const),
  ),
  /** Every navigation as it happens, restorations included. */
  navigation$: followNavigator(session$, (navigator) => navigator.navigation$),
  /**
   * Each request made through `navigate()` whose target names a place in
   * the book, once the reader has handled it.
   */
  navigationRequest$: followNavigator(
    session$,
    (navigator) => navigator.navigationRequest$,
  ),
  /**
   * The latest navigation, and whether it holds on the current layout:
   * whether its position and the pages agree.
   */
  navigationAgainstCurrentLayout$: followNavigator(
    session$,
    (navigator) => navigator.navigationAgainstCurrentLayout$,
  ),
  /** The position of the latest navigation, only when it changes. */
  position$: followNavigator(session$, (navigator) => navigator.position$),
  /** Where the reader is in the book: the cfi to save and reopen at. */
  readingPosition$: followNavigator(
    session$,
    (navigator) => navigator.readingPosition$,
  ),
})

export type ReaderNavigation = ReturnType<typeof createReaderNavigation>
