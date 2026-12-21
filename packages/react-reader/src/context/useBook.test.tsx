/* @vitest-environment happy-dom */

import { act } from "react"
import { createRoot } from "react-dom/client"
import { BehaviorSubject } from "rxjs"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { ReaderInContext } from "../tests/ReaderInContext.tsx"
import type { ReactReaderReader } from "./context.ts"
import { ReaderContextProvider } from "./ReaderContextProvider.tsx"
import { useBook } from "./useBook.ts"

type BookOfTest = { manifest: { title: string } }

/**
 * A reader that shows the book a test gives it. As the core reader does, it
 * gives its books as a plain observable: a hook cannot read the current one
 * from it before it subscribes.
 */
const createReaderShowing = (firstBook: BookOfTest) => {
  const bookSubject = new BehaviorSubject(firstBook)

  // Cast: the fake holds only what useBook reads of a reader, and the context
  // holds a whole reader.
  const reader = {
    get book() {
      return bookSubject.value
    },
    book$: bookSubject.asObservable(),
  } as unknown as ReactReaderReader

  return {
    reader,
    show: (book: BookOfTest) => bookSubject.next(book),
  }
}

describe(`useBook`, () => {
  let container: HTMLDivElement
  let root: ReturnType<typeof createRoot>
  let titlesOfRenders: (string | undefined)[]

  const BookTitle = () => {
    const book = useBook()

    titlesOfRenders.push(book?.manifest.title)

    return null
  }

  beforeEach(() => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
    container = document.createElement(`div`)
    document.body.appendChild(container)
    root = createRoot(container)
    titlesOfRenders = []
  })

  afterEach(async () => {
    await act(async () => {
      root.unmount()
    })
    container.remove()
  })

  it(`gives the book of the reader from the first render, then each book that the reader shows`, async () => {
    const { reader, show } = createReaderShowing({
      manifest: { title: `First book` },
    })

    await act(async () => {
      root.render(
        <ReaderContextProvider>
          <ReaderInContext reader={reader} />
        </ReaderContextProvider>,
      )
    })
    await act(async () => {
      root.render(
        <ReaderContextProvider>
          <ReaderInContext reader={reader} />
          <BookTitle />
        </ReaderContextProvider>,
      )
    })
    await act(async () => {
      show({ manifest: { title: `Second book` } })
    })

    expect({
      firstRender: titlesOfRenders[0],
      titles: [...new Set(titlesOfRenders)],
    }).toEqual({
      firstRender: `First book`,
      titles: [`First book`, `Second book`],
    })
  })
})
