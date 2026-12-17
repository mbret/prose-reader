/* @vitest-environment happy-dom */

import { ChakraProvider, defaultSystem } from "@chakra-ui/react"
import {
  type CreateReaderOptions,
  createReader,
  type Manifest,
} from "@prose-reader/core"
import { gesturesEnhancer } from "@prose-reader/enhancer-gestures"
import { narrationEnhancer } from "@prose-reader/enhancer-narration"
import { act } from "react"
import { createRoot } from "react-dom/client"
import { NEVER } from "rxjs"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { ReactReader } from "../ReactReader.tsx"
import { ReactReaderProvider } from "../ReactReaderProvider.tsx"

const ONE_PAGE_MANIFEST: Manifest = {
  filename: `book`,
  mediaType: `application/epub+zip`,
  title: `book`,
  renditionLayout: `pre-paginated`,
  renditionSpread: undefined,
  readingDirection: `ltr`,
  spineItems: [
    {
      id: `page-1`,
      href: `/page_1.xhtml`,
      containerUri: `page_1.xhtml`,
      index: 0,
      renditionLayout: `pre-paginated`,
      progressionWeight: 0,
    },
  ],
  items: [],
}

const RIGHT_TO_LEFT_MANIFEST: Manifest = {
  ...ONE_PAGE_MANIFEST,
  readingDirection: `rtl`,
}

const createReaderWithGestures = (options: Partial<CreateReaderOptions> = {}) =>
  gesturesEnhancer(createReader)({
    manifest: ONE_PAGE_MANIFEST,
    getResource: () => NEVER,
    ...options,
  })

const createReaderWithNarration = () =>
  narrationEnhancer(gesturesEnhancer(createReader))({
    manifest: ONE_PAGE_MANIFEST,
    getResource: () => NEVER,
    // A first play waits for a settled pagination, which this environment
    // never gives: the narration stays loading. With one, this source would
    // keep it loading too.
    narration: { sources: [{ getNarrationOfSpineItem: () => NEVER }] },
  })

describe(`BottomBar`, () => {
  let container: HTMLDivElement
  let root: ReturnType<typeof createRoot>

  /** Renders the reader's view with its quick menu open. */
  const renderQuickMenu = async (
    createReaderOfBook: Parameters<
      typeof ReactReaderProvider
    >[0][`createReader`],
  ) => {
    await act(async () => {
      root.render(
        <ChakraProvider value={defaultSystem}>
          <ReactReaderProvider createReader={createReaderOfBook}>
            <ReactReader quickMenuOpen />
          </ReactReaderProvider>
        </ChakraProvider>,
      )
    })
  }

  const getLabelsOfNarrationButtons = () =>
    [...container.querySelectorAll(`button`)]
      .map((button) => button.getAttribute(`aria-label`) ?? ``)
      .filter((label) => /read(ing)? aloud/i.test(label))

  const clickButton = (label: string) =>
    act(async () => {
      container
        .querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)
        ?.click()
    })

  beforeEach(() => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
    container = document.createElement(`div`)
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(async () => {
    await act(async () => {
      root.unmount()
    })
    container.remove()
  })

  it(`gives a name to every button of the quick menu`, async () => {
    await renderQuickMenu(createReaderWithNarration)

    const buttonsWithoutName = [...container.querySelectorAll(`button`)].filter(
      (button) => !button.getAttribute(`aria-label`) && !button.textContent,
    )

    expect(buttonsWithoutName.map((button) => button.outerHTML)).toEqual([])
  })

  it.each<{
    book: string
    options: Partial<CreateReaderOptions>
    labelsOfChapterButtons: string[]
  }>([
    {
      book: `a book read from left to right`,
      options: {},
      labelsOfChapterButtons: [`Previous chapter`, `Next chapter`],
    },
    {
      book: `a book read from right to left`,
      options: { manifest: RIGHT_TO_LEFT_MANIFEST },
      labelsOfChapterButtons: [`Next chapter`, `Previous chapter`],
    },
    {
      book: `a book read from right to left, with pages that turn vertically`,
      options: {
        manifest: RIGHT_TO_LEFT_MANIFEST,
        pageTurnDirection: `vertical`,
      },
      labelsOfChapterButtons: [`Previous chapter`, `Next chapter`],
    },
  ])(
    `names the chapter buttons after where they go, for $book`,
    async ({ options, labelsOfChapterButtons }) => {
      await renderQuickMenu(() => createReaderWithGestures(options))

      expect(
        [...container.querySelectorAll(`button`)]
          .map((button) => button.getAttribute(`aria-label`) ?? ``)
          .filter((label) => label.endsWith(`chapter`)),
      ).toEqual(labelsOfChapterButtons)
    },
  )

  describe(`the controls of the narration`, () => {
    it(`are not shown for a reader without the narration enhancer`, async () => {
      await renderQuickMenu(createReaderWithGestures)

      expect(getLabelsOfNarrationButtons()).toEqual([])
    })

    it(`play and stop the narration of a reader with the narration enhancer`, async () => {
      const createReaderOfBook = vi.fn(createReaderWithNarration)

      await renderQuickMenu(createReaderOfBook)
      const reader = createReaderOfBook.mock.results[0]?.value
      const labelsWhileIdle = getLabelsOfNarrationButtons()
      await clickButton(`Read aloud`)
      const statusOncePlayed = reader?.narration.state.status
      const labelsOncePlayed = getLabelsOfNarrationButtons()
      await clickButton(`Stop reading aloud`)

      expect({
        labelsWhileIdle,
        statusOncePlayed,
        labelsOncePlayed,
        statusOnceStopped: reader?.narration.state.status,
      }).toEqual({
        labelsWhileIdle: [`Read aloud`, `Stop reading aloud`],
        statusOncePlayed: `loading`,
        labelsOncePlayed: [`Pause reading aloud`, `Stop reading aloud`],
        statusOnceStopped: `idle`,
      })
    })
  })
})
