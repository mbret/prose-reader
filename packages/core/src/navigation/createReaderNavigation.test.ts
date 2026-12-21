import { BehaviorSubject, Subject } from "rxjs"
import { describe, expect, it, vi } from "vitest"
import type { BookSession } from "../book/createBookSession.ts"
import { createReaderNavigation } from "./createReaderNavigation.ts"

/** A navigator whose streams and commands the test drives and observes. */
const createNavigatorOfBook = () => {
  const readingPosition$ = new Subject<unknown>()
  const navigationState$ = new BehaviorSubject<`free` | `busy`>(`free`)
  const navigator = {
    readingPosition$,
    navigationState$,
    isLocked$: new BehaviorSubject(false),
    navigation$: new Subject(),
    navigationRequest$: new Subject(),
    navigationAgainstCurrentLayout$: new Subject(),
    navigate: vi.fn(),
    lock: vi.fn(() => () => {}),
    getNavigation: vi.fn(),
  }

  // Cast: the reader's navigation only reads the navigator of a book.
  const book = { book: { navigator } } as unknown as BookSession

  return { book, navigator }
}

describe(`Given the navigation of a reader`, () => {
  it(`its streams follow the navigator of each book shown, and emit nothing of a previous one`, () => {
    const firstBook = createNavigatorOfBook()
    const secondBook = createNavigatorOfBook()
    const book$ = new BehaviorSubject<BookSession | undefined>(firstBook.book)
    const navigation = createReaderNavigation(book$)
    const readingPositions: unknown[] = []

    navigation.readingPosition$.subscribe((readingPosition) =>
      readingPositions.push(readingPosition),
    )

    firstBook.navigator.readingPosition$.next(`first book, page 1`)
    book$.next(secondBook.book)
    firstBook.navigator.readingPosition$.next(`first book, page 2`)
    secondBook.navigator.readingPosition$.next(`second book, page 1`)

    expect(readingPositions).toEqual([
      `first book, page 1`,
      `second book, page 1`,
    ])
  })

  it(`its commands go to the navigator of the book shown`, () => {
    const firstBook = createNavigatorOfBook()
    const secondBook = createNavigatorOfBook()
    const book$ = new BehaviorSubject<BookSession | undefined>(firstBook.book)
    const navigation = createReaderNavigation(book$)

    book$.next(secondBook.book)
    navigation.navigate({ target: { type: `spineItem`, value: 1 } })
    navigation.lock()

    expect(firstBook.navigator.navigate).not.toHaveBeenCalled()
    expect(firstBook.navigator.lock).not.toHaveBeenCalled()
    expect(secondBook.navigator.navigate).toHaveBeenCalledOnce()
    expect(secondBook.navigator.lock).toHaveBeenCalledOnce()
  })

  it(`without a book, the viewport is free, nothing is locked and nothing navigates`, () => {
    const navigation = createReaderNavigation(
      new BehaviorSubject<BookSession | undefined>(undefined),
    )
    const navigationStates: string[] = []
    const lockStates: boolean[] = []
    const readingPositions: unknown[] = []

    navigation.navigationState$.subscribe((state) =>
      navigationStates.push(state),
    )
    navigation.isLocked$.subscribe((isLocked) => lockStates.push(isLocked))
    navigation.readingPosition$.subscribe((readingPosition) =>
      readingPositions.push(readingPosition),
    )

    expect(navigationStates).toEqual([`free`])
    expect(lockStates).toEqual([false])
    expect(readingPositions).toEqual([])
    expect(() =>
      navigation.navigate({ target: { type: `spineItem`, value: 0 } }),
    ).toThrow()
  })

  it(`its streams follow the viewport state of the book shown`, () => {
    const firstBook = createNavigatorOfBook()
    const secondBook = createNavigatorOfBook()
    const book$ = new BehaviorSubject<BookSession | undefined>(firstBook.book)
    const navigation = createReaderNavigation(book$)
    const navigationStates: string[] = []

    navigation.navigationState$.subscribe((state) =>
      navigationStates.push(state),
    )

    firstBook.navigator.navigationState$.next(`busy`)
    book$.next(secondBook.book)
    firstBook.navigator.navigationState$.next(`free`)
    firstBook.navigator.navigationState$.next(`busy`)

    expect(navigationStates).toEqual([`free`, `busy`, `free`])
  })

  it(`its streams complete once the reader is destroyed`, () => {
    const { book, navigator } = createNavigatorOfBook()
    const book$ = new BehaviorSubject<BookSession | undefined>(book)
    const navigation = createReaderNavigation(book$)
    const onComplete = vi.fn()

    navigation.readingPosition$.subscribe({ complete: onComplete })

    // The reader destroys its book, then completes the stream of its books.
    navigator.readingPosition$.complete()
    book$.complete()

    expect(onComplete).toHaveBeenCalledOnce()
  })
})
