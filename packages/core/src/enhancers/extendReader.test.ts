import { describe, expect, it } from "vitest"
import {
  createTestReader,
  getTestContainer,
  installReaderTestEnvironment,
} from "../tests/readerHarness.ts"
import { extendReader } from "./extendReader.ts"

installReaderTestEnvironment()

/** A reader that an enhancer extended with a getter of its own. */
const createReaderWithCounter = () => {
  let count = 0
  const reader = extendReader(createTestReader(), {
    get count() {
      return count
    },
  })

  return {
    reader,
    increment: () => {
      count += 1
    },
  }
}

describe(`extendReader`, () => {
  it(`gives a reader whose getters follow the enhancers below`, () => {
    const { reader, increment } = createReaderWithCounter()
    const extendedReader = extendReader(reader, { search: `search` })

    increment()

    expect(extendedReader.count).toBe(1)
  })

  it(`keeps the properties of the reader that the extension does not name, and replaces the others`, () => {
    const reader = createTestReader()
    const destroy = () => `destroyed by the enhancer`
    const extendedReader = extendReader(reader, { destroy })

    expect({
      id: extendedReader.id,
      destroy: extendedReader.destroy,
    }).toEqual({
      id: reader.id,
      destroy,
    })
  })
})

describe(`Given a reader that the last enhancer built`, () => {
  it(`mounts it when that enhancer used extendReader`, () => {
    const reader = extendReader(createTestReader(), {})

    expect(() => reader.mount(getTestContainer())).not.toThrow()
  })

  it(`throws on mount when that enhancer used a spread`, () => {
    const reader = { ...createTestReader() }

    expect(() => reader.mount(getTestContainer())).toThrowError(/extendReader/)
  })

  it(`throws on mount when an enhancer below it used a spread`, () => {
    const reader = extendReader({ ...createTestReader() }, {})

    expect(() => reader.mount(getTestContainer())).toThrowError(/extendReader/)
  })
})
