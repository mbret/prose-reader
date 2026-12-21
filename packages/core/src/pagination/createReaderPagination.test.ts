import { BehaviorSubject } from "rxjs"
import { describe, expect, it, vi } from "vitest"
import type { BookSession } from "../book/createBookSession.ts"
import { createReaderPagination } from "./createReaderPagination.ts"
import { createEmptyPaginationEdge } from "./edges.ts"
import { Pagination } from "./Pagination.ts"
import type { PaginationInfo } from "./types.ts"

/** A result of the pagination, before it settles, on the given spine item. */
const createResultOnSpineItem = (spineItemIndex: number): PaginationInfo => {
  const edge = { ...createEmptyPaginationEdge(), spineItemIndex }

  return { isSettled: false, begin: edge, end: edge }
}

/** A book whose pagination the test publishes results to. */
const createPaginatedBook = () => {
  const pagination = new Pagination()

  // Cast: the reader's pagination only reads the pagination of a book.
  const book = { pagination } as unknown as BookSession

  return { book, pagination }
}

describe(`Given the pagination of a reader`, () => {
  it(`follows the pagination of each book shown, and emits nothing of a previous one`, () => {
    const firstBook = createPaginatedBook()
    const secondBook = createPaginatedBook()
    const book$ = new BehaviorSubject<BookSession | undefined>(firstBook.book)
    const pagination = createReaderPagination(book$)
    const results: PaginationInfo[] = []
    const firstBookBeforeAResult = firstBook.pagination.value

    pagination.state$.subscribe((result) => results.push(result))

    firstBook.pagination.update(createResultOnSpineItem(1))
    const firstBookResult = firstBook.pagination.value

    book$.next(secondBook.book)
    firstBook.pagination.update(createResultOnSpineItem(2))

    expect(results).toEqual([
      firstBookBeforeAResult,
      firstBookResult,
      secondBook.pagination.value,
    ])
    expect(results.at(-1)).toBe(secondBook.pagination.value)
    expect(pagination.state).toBe(secondBook.pagination.value)
  })

  it(`without a book, gives the same unsettled pagination, synchronously and as a stream`, () => {
    const pagination = createReaderPagination(
      new BehaviorSubject<BookSession | undefined>(undefined),
    )
    const onResult = vi.fn()

    pagination.state$.subscribe(onResult)

    expect(pagination.state.isSettled).toBe(false)
    expect(onResult).toHaveBeenCalledExactlyOnceWith(pagination.state)
    expect(pagination.state).toBe(pagination.state)
  })

  it(`completes once the reader is destroyed`, () => {
    const { book, pagination: paginationOfBook } = createPaginatedBook()
    const book$ = new BehaviorSubject<BookSession | undefined>(book)
    const onComplete = vi.fn()

    createReaderPagination(book$).state$.subscribe({ complete: onComplete })

    // The reader destroys its book, then completes the stream of its books.
    paginationOfBook.destroy()
    book$.complete()

    expect(onComplete).toHaveBeenCalledOnce()
  })
})
