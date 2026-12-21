/* @vitest-environment happy-dom */

import { ChakraProvider, defaultSystem } from "@chakra-ui/react"
import {
  type CreateReaderOptions,
  createReader,
  type Manifest,
} from "@prose-reader/core"
import { annotationsEnhancer } from "@prose-reader/enhancer-annotations"
import { galleryEnhancer } from "@prose-reader/enhancer-gallery"
import { gesturesEnhancer } from "@prose-reader/enhancer-gestures"
import { narrationEnhancer } from "@prose-reader/enhancer-narration"
import { refitEnhancer } from "@prose-reader/enhancer-refit"
import { searchEnhancer } from "@prose-reader/enhancer-search"
import { act } from "react"
import { createRoot } from "react-dom/client"
import { NEVER } from "rxjs"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { ReactReader } from "../ReactReader.tsx"
import { ReactReaderProvider } from "../ReactReaderProvider.tsx"
import {
  getLabelsOfBottomBarTools,
  selectBottomBarTool,
} from "../tests/bottomBarTools.ts"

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

const COMIC_MANIFEST: Manifest = {
  ...ONE_PAGE_MANIFEST,
  spineItems: ONE_PAGE_MANIFEST.spineItems.map((spineItem) => ({
    ...spineItem,
    href: `/page_1.jpg`,
    mediaType: `image/jpeg`,
  })),
}

const RIGHT_TO_LEFT_MANIFEST: Manifest = {
  ...ONE_PAGE_MANIFEST,
  readingDirection: `rtl`,
}

type ReaderOptions = Partial<CreateReaderOptions> & { manifest?: Manifest }

const createReaderWithGestures = ({
  manifest = ONE_PAGE_MANIFEST,
  ...options
}: ReaderOptions = {}) => {
  const reader = gesturesEnhancer(createReader)(options)

  reader.load({ manifest, getResource: () => NEVER })

  return reader
}

/** A reader with every enhancer that adds a tool to the bottom bar. */
const createReaderWithEveryTool = () => {
  const reader = narrationEnhancer(
    refitEnhancer(
      galleryEnhancer(
        searchEnhancer(annotationsEnhancer(gesturesEnhancer(createReader))),
      ),
    ),
  )({
    narration: { sources: [{ getNarrationOfSpineItem: () => NEVER }] },
  })

  reader.load({ manifest: ONE_PAGE_MANIFEST, getResource: () => NEVER })

  return reader
}

const createReaderWithNarration = (manifest = ONE_PAGE_MANIFEST) => {
  const reader = narrationEnhancer(gesturesEnhancer(createReader))({
    // A first play waits for a settled pagination, which this environment
    // never gives: the narration stays loading. With one, this source would
    // keep it loading too.
    narration: { sources: [{ getNarrationOfSpineItem: () => NEVER }] },
  })

  reader.load({ manifest, getResource: () => NEVER })

  return reader
}

const createReaderOfComicWithNarration = () =>
  createReaderWithNarration(COMIC_MANIFEST)

describe(`BottomBar`, () => {
  let container: HTMLDivElement
  let root: ReturnType<typeof createRoot>

  /** Renders the reader's view with its quick menu open. */
  const renderQuickMenu = async (
    createReaderOfBook: Parameters<
      typeof ReactReaderProvider
    >[0][`createReader`],
    onItemClick?: Parameters<typeof ReactReader>[0][`onItemClick`],
  ) => {
    await act(async () => {
      root.render(
        <ChakraProvider value={defaultSystem}>
          <ReactReaderProvider createReader={createReaderOfBook}>
            <ReactReader quickMenuOpen onItemClick={onItemClick} />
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
    options: ReaderOptions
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

  describe(`the tools`, () => {
    it(`shows the tools used while reading in the bar, and the others in the More tools menu`, async () => {
      await renderQuickMenu(createReaderWithEveryTool)

      expect(await getLabelsOfBottomBarTools()).toEqual({
        inBar: [
          `Table of contents`,
          `Search`,
          `Font size`,
          `Theme`,
          `Read aloud`,
          `More tools`,
        ],
        inMenu: [
          `Bookmarks`,
          `Annotations`,
          `Layout`,
          `Zoom in`,
          `Show thumbnails`,
          `Gallery`,
          `Viewport fit`,
          `Help`,
        ],
      })
    })

    it(`leave out the tools of the enhancers the reader does not have`, async () => {
      await renderQuickMenu(createReaderWithGestures)

      expect(await getLabelsOfBottomBarTools()).toEqual({
        inBar: [`Table of contents`, `Font size`, `Theme`, `More tools`],
        inMenu: [`Layout`, `Zoom in`, `Show thumbnails`, `Help`],
      })
    })

    it(`report a tool picked in the More tools menu to the app, and close the menu`, async () => {
      const onItemClick = vi.fn()

      await renderQuickMenu(createReaderWithGestures, onItemClick)
      await selectBottomBarTool(`Help`)

      expect({
        itemsReported: onItemClick.mock.calls.map(([item]) => item),
        isMenuOpen: !!document.querySelector(
          `[role="menu"][data-state="open"]`,
        ),
      }).toEqual({ itemsReported: [`help`], isMenuOpen: false })
    })
  })

  describe(`the controls of the narration`, () => {
    it(`are not shown for a reader without the narration enhancer`, async () => {
      await renderQuickMenu(createReaderWithGestures)

      expect(getLabelsOfNarrationButtons()).toEqual([])
    })

    it(`are hidden until the Read aloud button of the bottom bar is selected, then play and stop the narration of the reader`, async () => {
      const createReaderOfBook = vi.fn(createReaderWithNarration)

      await renderQuickMenu(createReaderOfBook)
      const reader = createReaderOfBook.mock.results[0]?.value
      const labelsBeforeSelection = getLabelsOfNarrationButtons()
      await clickButton(`Read aloud`)
      const labelsOnceSelected = getLabelsOfNarrationButtons()
      await clickButton(`Start reading aloud`)
      const statusOncePlayed = reader?.narration.state.status
      const labelsOncePlayed = getLabelsOfNarrationButtons()
      await clickButton(`Stop reading aloud`)

      expect({
        labelsBeforeSelection,
        labelsOnceSelected,
        statusOncePlayed,
        labelsOncePlayed,
        statusOnceStopped: reader?.narration.state.status,
      }).toEqual({
        labelsBeforeSelection: [`Read aloud`],
        labelsOnceSelected: [
          `Start reading aloud`,
          `Stop reading aloud`,
          `Read aloud`,
        ],
        statusOncePlayed: `loading`,
        labelsOncePlayed: [
          `Pause reading aloud`,
          `Stop reading aloud`,
          `Read aloud`,
        ],
        statusOnceStopped: `idle`,
      })
    })

    it(`are hidden, and the Read aloud button is disabled, for a comic: also when it replaces a book that they are shown for`, async () => {
      await renderQuickMenu(createReaderWithNarration)
      await clickButton(`Read aloud`)
      const labelsForBookWithText = getLabelsOfNarrationButtons()
      await renderQuickMenu(createReaderOfComicWithNarration)

      expect({
        labelsForBookWithText,
        labelsForComic: getLabelsOfNarrationButtons(),
        isReadAloudButtonDisabledForComic:
          container.querySelector(
            `button[aria-label="Read aloud"]:disabled`,
          ) !== null,
      }).toEqual({
        labelsForBookWithText: [
          `Start reading aloud`,
          `Stop reading aloud`,
          `Read aloud`,
        ],
        labelsForComic: [`Read aloud`],
        isReadAloudButtonDisabledForComic: true,
      })
    })

    it(`leave the narration as it is once hidden, and the Read aloud button then has a mark`, async () => {
      const createReaderOfBook = vi.fn(createReaderWithNarration)
      const getReadAloudButton = () => {
        const readAloudButton = container.querySelector(
          `button[aria-label="Read aloud"]`,
        )

        return {
          isExpanded: readAloudButton?.getAttribute(`aria-expanded`),
          hasMark: !!readAloudButton?.querySelector(`:scope > :not(svg)`),
        }
      }

      await renderQuickMenu(createReaderOfBook)
      const reader = createReaderOfBook.mock.results[0]?.value
      const readAloudButtonBeforeSelection = getReadAloudButton()
      await clickButton(`Read aloud`)
      await clickButton(`Start reading aloud`)
      const readAloudButtonOncePlayed = getReadAloudButton()
      await clickButton(`Read aloud`)

      expect({
        readAloudButtonBeforeSelection,
        readAloudButtonOncePlayed,
        readAloudButtonOnceDeselected: getReadAloudButton(),
        labelsOnceDeselected: getLabelsOfNarrationButtons(),
        statusOnceDeselected: reader?.narration.state.status,
      }).toEqual({
        readAloudButtonBeforeSelection: { isExpanded: `false`, hasMark: false },
        readAloudButtonOncePlayed: { isExpanded: `true`, hasMark: false },
        readAloudButtonOnceDeselected: { isExpanded: `false`, hasMark: true },
        labelsOnceDeselected: [`Read aloud`],
        statusOnceDeselected: `loading`,
      })
    })
  })
})
