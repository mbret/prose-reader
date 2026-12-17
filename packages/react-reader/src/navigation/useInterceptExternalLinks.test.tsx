/* @vitest-environment happy-dom */

import { act } from "react"
import { createRoot } from "react-dom/client"
import { fromEvent, merge, share, tap } from "rxjs"
import { afterEach, describe, expect, it, onTestFinished, vi } from "vitest"
import { useInterceptExternalLinks } from "./useInterceptExternalLinks.ts"

const useReaderMock = vi.hoisted(() => vi.fn())

vi.mock(`../context/useReader.ts`, () => ({
  useReader: useReaderMock,
}))

const InterceptExternalLinksProbe = () => {
  useInterceptExternalLinks()

  return null
}

/**
 * A book document's links, with the reader's `links$` built on them the way
 * the html enhancer builds it: one listener per link, which prevents the
 * browser from following it.
 */
const createBookDocumentLinks = (html: string) => {
  const bookDocument = document.createElement(`div`)

  bookDocument.innerHTML = html
  document.body.append(bookDocument)
  onTestFinished(() => bookDocument.remove())

  const links$ = merge(
    ...Array.from(bookDocument.querySelectorAll(`a`)).map((link) =>
      fromEvent<MouseEvent>(link, `click`),
    ),
  ).pipe(
    tap((event) => event.preventDefault()),
    share(),
  )

  return { bookDocument, links$ }
}

const renderProbe = async () => {
  const container = document.createElement(`div`)
  const root = createRoot(container)

  await act(async () => {
    root.render(<InterceptExternalLinksProbe />)
  })

  onTestFinished(() => act(() => root.unmount()))
}

const click = (element: Element | null) => {
  if (!element) throw new Error(`The element to click is missing`)

  element.dispatchEvent(
    new MouseEvent(`click`, { bubbles: true, cancelable: true }),
  )
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe(`useInterceptExternalLinks`, () => {
  it(`opens each external link the user confirms in a new tab, which cannot reach the reader`, async () => {
    const { bookDocument, links$ } = createBookDocumentLinks(`
      <a id="first" href="https://example.com/first"><em>first</em></a>
      <a id="second" href="https://example.org/second">second</a>
    `)
    const open = vi.spyOn(window, `open`).mockReturnValue(null)

    // happy-dom has no `confirm`.
    vi.stubGlobal(`confirm`, () => true)
    useReaderMock.mockReturnValue({ links$ })

    await renderProbe()

    click(bookDocument.querySelector(`#first em`))
    click(bookDocument.querySelector(`#second`))

    const openedWindows = open.mock.calls.map(([url, target, features]) => [
      String(url),
      target,
      features,
    ])

    expect(openedWindows).toEqual([
      [`https://example.com/first`, `_blank`, `noopener`],
      [`https://example.org/second`, `_blank`, `noopener`],
    ])
  })
})
