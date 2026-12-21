import { describe, expect, it } from "vitest"
import { extendReader } from "./extendReader.ts"

/** A reader whose `book` follows what the test shows, as `reader.book` does. */
const createReaderShowing = (firstBook: string) => {
  let book = firstBook

  return {
    reader: {
      id: `reader`,
      get book() {
        return book
      },
      destroy: () => `destroyed by the reader`,
    },
    show: (nextBook: string) => {
      book = nextBook
    },
  }
}

describe(`extendReader`, () => {
  it(`gives a reader whose getters follow the reader it extends`, () => {
    const { reader, show } = createReaderShowing(`first book`)
    const extendedReader = extendReader(reader, { search: `search` })

    show(`second book`)

    expect(extendedReader.book).toBe(`second book`)
  })

  it(`gives a reader whose getters follow the extension`, () => {
    const { reader } = createReaderShowing(`first book`)
    let state = `first state`
    const extendedReader = extendReader(reader, {
      get state() {
        return state
      },
    })

    state = `second state`

    expect(extendedReader.state).toBe(`second state`)
  })

  it(`keeps the properties of the reader that the extension does not name, and replaces the others`, () => {
    const { reader } = createReaderShowing(`first book`)
    const extendedReader = extendReader(reader, {
      destroy: () => `destroyed by the enhancer`,
    })

    expect({
      id: extendedReader.id,
      book: extendedReader.book,
      destroyedBy: extendedReader.destroy(),
      readerDestroyedBy: reader.destroy(),
    }).toEqual({
      id: `reader`,
      book: `first book`,
      destroyedBy: `destroyed by the enhancer`,
      readerDestroyedBy: `destroyed by the reader`,
    })
  })
})
