import { type Observable, of, switchMap } from "rxjs"
import type { CurrentBookSession } from "../book/createBookSession.ts"
import { createUnpaginatedInfo } from "./Pagination.ts"
import type { PaginationInfo } from "./types.ts"

/**
 * The pagination of the reader: the pagination of the book it shows. Without
 * a book, nothing is paginated.
 */
export const createReaderPagination = (session$: CurrentBookSession) => {
  // One object, so that a reader without a book gives the same one each time.
  const paginationWhileNoBook = createUnpaginatedInfo()

  /**
   * The pagination of each book shown as soon as you subscribe, then each new
   * result. It emits nothing of a previous book once the book changes, and
   * completes when the reader is destroyed.
   */
  const state$: Observable<PaginationInfo> = session$.pipe(
    switchMap((session) => session?.pagination ?? of(paginationWhileNoBook)),
  )

  return {
    /** The pagination of the book shown now. */
    get state(): PaginationInfo {
      return session$.value?.pagination.value ?? paginationWhileNoBook
    },
    state$,
  }
}
