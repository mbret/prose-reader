/* @vitest-environment happy-dom */

import { ChakraProvider, defaultSystem } from "@chakra-ui/react"
import { createReader, type Manifest } from "@prose-reader/core"
import { gesturesEnhancer } from "@prose-reader/enhancer-gestures"
import { act } from "react"
import { createRoot } from "react-dom/client"
import { NEVER } from "rxjs"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { ReactReader } from "../../ReactReader.tsx"
import { ReactReaderProvider } from "../../ReactReaderProvider.tsx"

const REFLOWABLE_MANIFEST: Manifest = {
  filename: `novel`,
  mediaType: `application/epub+zip`,
  title: `A novel`,
  renditionLayout: `reflowable`,
  renditionSpread: undefined,
  readingDirection: `ltr`,
  spineItems: [
    {
      id: `chapter-1`,
      href: `/chapter_1.xhtml`,
      containerUri: `chapter_1.xhtml`,
      index: 0,
      mediaType: `application/xhtml+xml`,
      renditionLayout: `reflowable`,
      progressionWeight: 1,
    },
  ],
  items: [],
}

const createAppReader = gesturesEnhancer(createReader)

let container: HTMLDivElement
let root: ReturnType<typeof createRoot>

beforeEach(() => {
  // happy-dom lays nothing out: every element measures as a phone's screen,
  // so the reader lays the book out, and its pages get their margins.
  vi.spyOn(HTMLElement.prototype, `clientWidth`, `get`).mockReturnValue(400)
  vi.spyOn(HTMLElement.prototype, `clientHeight`, `get`).mockReturnValue(800)
  container = document.createElement(`div`)
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.restoreAllMocks()
})

const renderReaderOfNovel = async ({
  pageMarginTop,
  pageMarginBottom,
  enablePageHeaderAndFooter,
}: {
  pageMarginTop: number
  pageMarginBottom: number
  enablePageHeaderAndFooter?: boolean
}) => {
  const createNovelReader = () => {
    const reader = createAppReader({ pageMarginTop, pageMarginBottom })

    reader.load({ manifest: REFLOWABLE_MANIFEST, getResource: () => NEVER })

    return reader
  }

  await act(async () =>
    root.render(
      <ChakraProvider value={defaultSystem}>
        <ReactReaderProvider createReader={createNovelReader}>
          <ReactReader enablePageHeaderAndFooter={enablePageHeaderAndFooter} />
        </ReactReaderProvider>
      </ChakraProvider>,
    ),
  )
  await act(() => vi.waitFor(() => expect(getProgressTexts()).not.toEqual([])))
}

/**
 * The progress the view shows over the pages, wherever it shows it: in the
 * footer of a page, or floating in a corner. The closed quick menu, which
 * shows it too, stays in the document, hidden.
 */
const getProgressTexts = () =>
  [...container.querySelectorAll(`p`)]
    .filter((paragraph) => !paragraph.closest(`[hidden]`))
    .map((paragraph) => paragraph.textContent ?? ``)
    .filter((text) => /\d ?%( of book)?$/.test(text))

describe(`PageHeadersAndFooters`, () => {
  it(`shows the progress in the footer of a page whose top and bottom margins can hold it, and in a corner otherwise`, async () => {
    await renderReaderOfNovel({ pageMarginTop: 48, pageMarginBottom: 48 })
    const withRoomInMargin = getProgressTexts()

    await act(async () => root.unmount())
    root = createRoot(container)

    await renderReaderOfNovel({ pageMarginTop: 48, pageMarginBottom: 24 })

    expect({
      withRoomInMargin,
      withoutRoomInMargin: getProgressTexts(),
    }).toEqual({
      withRoomInMargin: [`Last page in chapter · 1% of book`],
      withoutRoomInMargin: [`1 %`],
    })
  })

  it(`shows the progress in a corner when the app turns the page footer off`, async () => {
    await renderReaderOfNovel({
      pageMarginTop: 48,
      pageMarginBottom: 48,
      enablePageHeaderAndFooter: false,
    })

    expect(getProgressTexts()).toEqual([`1 %`])
  })
})
