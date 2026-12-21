import { of } from "rxjs"
import { describe, expect, it } from "vitest"
import type { GetResource } from "../../book/BookContext.ts"
import { ResourceHandler } from "./ResourceHandler.ts"

const item = {
  id: `chapter`,
  href: `https://books.example/chapter.xhtml`,
  mediaType: `application/xhtml+xml`,
}

const createResourceHandler = (getResource: GetResource | undefined) =>
  new ResourceHandler(item, getResource)

describe(`Given a getResource that returns a Promise`, () => {
  it(`serves the response the promise resolves to`, async () => {
    const response = new Response(`<html></html>`)
    const resourceHandler = createResourceHandler(() =>
      Promise.resolve(response),
    )

    expect(await resourceHandler.getResource()).toBe(response)
  })

  it(`falls back to the item's url when the promise resolves to nothing`, async () => {
    const resourceHandler = createResourceHandler(() =>
      Promise.resolve(undefined),
    )

    expect(await resourceHandler.getResource()).toEqual(new URL(item.href))
  })
})

describe(`Given a getResource that returns an Observable`, () => {
  it(`serves the last value it emits`, async () => {
    const response = new Response(`<html></html>`)
    const resourceHandler = createResourceHandler(() =>
      of(new URL(`https://books.example/elsewhere.xhtml`), response),
    )

    expect(await resourceHandler.getResource()).toBe(response)
  })
})
