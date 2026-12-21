import { type Observable, of, switchMap } from "rxjs"
import type { CurrentReaderBook } from "../book/createReaderBook.ts"
import { createUnpaginatedInfo } from "./Pagination.ts"
import type { PaginationInfo } from "./types.ts"

/**
 * The pagination of the reader: the pagination of the book it shows. Without
 * a book, nothing is paginated.
 */
export const createReaderPagination = (book$: CurrentReaderBook) => {
  // One object, so that a reader without a book gives the same one each time.
  const paginationWhileNoBook = createUnpaginatedInfo()

  /**
   * The pagination of each book shown as soon as you subscribe, then each new
   * result. It emits nothing of a previous book once the book changes, and
   * completes when the reader is destroyed.
   */
  const state$: Observable<PaginationInfo> = book$.pipe(
    switchMap((book) => book?.pagination ?? of(paginationWhileNoBook)),
  )

  return {
    /** The pagination of the book shown now. */
    get state(): PaginationInfo {
      return book$.value?.pagination.value ?? paginationWhileNoBook
    },
    state$,
  }
}
