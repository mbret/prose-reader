/* @vitest-environment happy-dom */

import { ChakraProvider, defaultSystem } from "@chakra-ui/react"
import type { Reader } from "@prose-reader/core"
import { act } from "react"
import { createRoot } from "react-dom/client"
import { of } from "rxjs"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import type { ReactReaderReader } from "../context/context.ts"
import { ReaderContextProvider } from "../context/ReaderContextProvider.tsx"
import { ReaderInContext } from "../tests/ReaderInContext.tsx"
import { PageCounterOfPosition } from "./PositionInBook.tsx"

type PaginationState = Reader["pagination"]["state"]

type PageOfView = {
  spineItemIndex: number
  pageIndexInSpineItem: number
  numberOfPagesInSpineItem: number
  absolutePageIndex: number
}

/**
 * A reader holding what the page counter reads of one: the pages its view
 * shows, and whether its book has chapters, which a fully pre-paginated book
 * does not.
 */
const createReaderShowing = ({
  begin,
  end = begin,
  numberOfTotalPages,
  percentageEstimateOfBook,
  hasChapters,
}: {
  begin: PageOfView
  end?: PageOfView
  numberOfTotalPages: number
  percentageEstimateOfBook: number
  hasChapters: boolean
}) => {
  const pagination = {
    begin,
    end,
    numberOfTotalPages,
    percentageEstimateOfBook,
  }

  // Cast: the fake holds only what the page counter reads of a reader and of
  // its pagination, and the context holds a whole reader.
  return {
    pagination: { state$: of(pagination as unknown as PaginationState) },
    context: of({
      manifest: { spineItems: [{ mediaType: `application/xhtml+xml` }] },
      isFullyPrePaginated: !hasChapters,
    }),
  } as unknown as ReactReaderReader
}

describe(`PageCounterOfPosition`, () => {
  let container: HTMLDivElement
  let root: ReturnType<typeof createRoot>

  const renderPageCounterOf = async (
    reader: ReturnType<typeof createReaderShowing>,
  ) => {
    await act(async () => {
      root.render(
        <ChakraProvider value={defaultSystem}>
          <ReaderContextProvider>
            <ReaderInContext reader={reader} />
            <PageCounterOfPosition />
          </ReaderContextProvider>
        </ChakraProvider>,
      )
    })

    return container.textContent
  }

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

  it.each<{
    view: string
    reader: ReturnType<typeof createReaderShowing>
    pageCounter: string
  }>([
    {
      view: `one page of a chapter`,
      reader: createReaderShowing({
        begin: {
          spineItemIndex: 2,
          pageIndexInSpineItem: 1,
          numberOfPagesInSpineItem: 4,
          absolutePageIndex: 9,
        },
        numberOfTotalPages: 40,
        percentageEstimateOfBook: 0.25,
        hasChapters: true,
      }),
      pageCounter: `Page 2 of 4 in chapter · 25% of book`,
    },
    {
      view: `a spread of two pages of a chapter`,
      reader: createReaderShowing({
        begin: {
          spineItemIndex: 2,
          pageIndexInSpineItem: 0,
          numberOfPagesInSpineItem: 4,
          absolutePageIndex: 8,
        },
        end: {
          spineItemIndex: 2,
          pageIndexInSpineItem: 1,
          numberOfPagesInSpineItem: 4,
          absolutePageIndex: 9,
        },
        numberOfTotalPages: 40,
        percentageEstimateOfBook: 0.25,
        hasChapters: true,
      }),
      pageCounter: `Pages 1–2 of 4 in chapter · 25% of book`,
    },
    {
      view: `a spread across two chapters, counted in the chapter it begins with`,
      reader: createReaderShowing({
        begin: {
          spineItemIndex: 2,
          pageIndexInSpineItem: 3,
          numberOfPagesInSpineItem: 4,
          absolutePageIndex: 11,
        },
        end: {
          spineItemIndex: 3,
          pageIndexInSpineItem: 0,
          numberOfPagesInSpineItem: 6,
          absolutePageIndex: 12,
        },
        numberOfTotalPages: 40,
        percentageEstimateOfBook: 0.3,
        hasChapters: true,
      }),
      pageCounter: `Page 4 of 4 in chapter · 30% of book`,
    },
    {
      view: `a spread of a book without chapters, counted in the book`,
      reader: createReaderShowing({
        begin: {
          spineItemIndex: 2,
          pageIndexInSpineItem: 0,
          numberOfPagesInSpineItem: 1,
          absolutePageIndex: 2,
        },
        end: {
          spineItemIndex: 3,
          pageIndexInSpineItem: 0,
          numberOfPagesInSpineItem: 1,
          absolutePageIndex: 3,
        },
        numberOfTotalPages: 10,
        percentageEstimateOfBook: 0.4,
        hasChapters: false,
      }),
      pageCounter: `Pages 3–4 of 10 · 40% of book`,
    },
    {
      view: `a book of one page, which only has its progress`,
      reader: createReaderShowing({
        begin: {
          spineItemIndex: 0,
          pageIndexInSpineItem: 0,
          numberOfPagesInSpineItem: 1,
          absolutePageIndex: 0,
        },
        numberOfTotalPages: 1,
        percentageEstimateOfBook: 1,
        hasChapters: false,
      }),
      pageCounter: `100% of book`,
    },
  ])(`counts the pages of $view`, async ({ reader, pageCounter }) => {
    expect(await renderPageCounterOf(reader)).toBe(pageCounter)
  })
})
