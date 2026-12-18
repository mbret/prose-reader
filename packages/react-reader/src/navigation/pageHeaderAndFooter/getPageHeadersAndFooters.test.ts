import type { PageMargins, Reader } from "@prose-reader/core"
import { describe, expect, it } from "vitest"
import { getPageHeadersAndFooters } from "./getPageHeadersAndFooters.ts"

type Pagination = Reader["pagination"]["state"]
type PaginationEdge = Pagination["begin"]

const createEdge = ({
  spineItemIndex,
  pageIndexInSpineItem,
  numberOfPagesInSpineItem,
  chapterTitle,
}: {
  spineItemIndex: number
  pageIndexInSpineItem: number
  numberOfPagesInSpineItem: number
  chapterTitle: string
}): PaginationEdge => ({
  cfi: undefined,
  spineItemIndex,
  pageIndexInSpineItem,
  numberOfPagesInSpineItem,
  chapterInfo: {
    title: `Part One`,
    path: `part-1.xhtml`,
    subChapter: { title: chapterTitle, path: `chapter.xhtml` },
  },
  spineItemReadingDirection: `ltr`,
  absolutePageIndex: undefined,
})

const createPagination = ({
  begin,
  end = begin,
  isUsingSpread = false,
}: {
  begin: PaginationEdge
  end?: PaginationEdge
  isUsingSpread?: boolean
}): Pagination => ({
  begin,
  end,
  isSettled: false,
  isUsingSpread,
  numberOfTotalPages: 0,
  percentageEstimateOfBook: 0.184,
})

const NO_SAFE_AREA_INSETS = { top: 0, right: 0, bottom: 0, left: 0 }

const MARGINS_WITH_ROOM: PageMargins = {
  top: 48,
  right: 24,
  bottom: 48,
  left: 24,
  safeAreaInsets: NO_SAFE_AREA_INSETS,
}

const NO_MARGINS: PageMargins = {
  top: 0,
  right: 0,
  bottom: 0,
  left: 0,
  safeAreaInsets: NO_SAFE_AREA_INSETS,
}

const getLines = (
  pagination: Pagination,
  {
    isRightToLeft = false,
    getPageMarginsOfEdge = () => MARGINS_WITH_ROOM,
  }: {
    isRightToLeft?: boolean
    getPageMarginsOfEdge?: (edge: PaginationEdge) => PageMargins | undefined
  } = {},
) =>
  getPageHeadersAndFooters({
    pagination,
    bookTitle: `Pride and Prejudice`,
    isRightToLeft,
    getPageMarginsOfEdge,
  }).map((page) => page && { header: page.header, footer: page.footer })

describe(`getPageHeadersAndFooters`, () => {
  it(`frames one page with its chapter title, the pages left in its chapter and the progress in the book`, () => {
    const pagination = createPagination({
      begin: createEdge({
        spineItemIndex: 3,
        pageIndexInSpineItem: 4,
        numberOfPagesInSpineItem: 12,
        chapterTitle: `Chapter IV`,
      }),
    })

    expect(getLines(pagination)).toEqual([
      { header: `Chapter IV`, footer: `7 pages left in chapter · 18% of book` },
    ])
  })

  it(`leaves the first page of a chapter without a header, since the chapter opens with its own title`, () => {
    const pagination = createPagination({
      begin: createEdge({
        spineItemIndex: 3,
        pageIndexInSpineItem: 0,
        numberOfPagesInSpineItem: 2,
        chapterTitle: `Chapter IV`,
      }),
    })

    expect(getLines(pagination)).toEqual([
      { header: undefined, footer: `1 page left in chapter · 18% of book` },
    ])
  })

  it(`shares the lines of a spread out as a printed book does, from the left in a left-to-right book`, () => {
    const pagination = createPagination({
      isUsingSpread: true,
      begin: createEdge({
        spineItemIndex: 3,
        pageIndexInSpineItem: 4,
        numberOfPagesInSpineItem: 12,
        chapterTitle: `Chapter IV`,
      }),
      end: createEdge({
        spineItemIndex: 3,
        pageIndexInSpineItem: 5,
        numberOfPagesInSpineItem: 12,
        chapterTitle: `Chapter IV`,
      }),
    })

    expect(getLines(pagination)).toEqual([
      { header: `Pride and Prejudice`, footer: `6 pages left in chapter` },
      { header: `Chapter IV`, footer: `18% of book` },
    ])
  })

  it(`puts the first page of a spread on the right in a right-to-left book`, () => {
    const pagination = createPagination({
      isUsingSpread: true,
      begin: createEdge({
        spineItemIndex: 3,
        pageIndexInSpineItem: 4,
        numberOfPagesInSpineItem: 12,
        chapterTitle: `Chapter IV`,
      }),
      end: createEdge({
        spineItemIndex: 3,
        pageIndexInSpineItem: 5,
        numberOfPagesInSpineItem: 12,
        chapterTitle: `Chapter IV`,
      }),
    })

    expect(getLines(pagination, { isRightToLeft: true })).toEqual([
      { header: `Chapter IV`, footer: `18% of book` },
      { header: `Pride and Prejudice`, footer: `6 pages left in chapter` },
    ])
  })

  it(`counts the pages left from the first page of a spread whose second page opens the next chapter`, () => {
    const pagination = createPagination({
      isUsingSpread: true,
      begin: createEdge({
        spineItemIndex: 3,
        pageIndexInSpineItem: 11,
        numberOfPagesInSpineItem: 12,
        chapterTitle: `Chapter IV`,
      }),
      end: createEdge({
        spineItemIndex: 4,
        pageIndexInSpineItem: 0,
        numberOfPagesInSpineItem: 9,
        chapterTitle: `Chapter V`,
      }),
    })

    expect(getLines(pagination)).toEqual([
      { header: `Pride and Prejudice`, footer: `Last page in chapter` },
      { header: undefined, footer: `18% of book` },
    ])
  })

  it(`leaves out a page whose margin cannot hold a line, such as a pre-paginated page`, () => {
    const begin = createEdge({
      spineItemIndex: 0,
      pageIndexInSpineItem: 0,
      numberOfPagesInSpineItem: 1,
      chapterTitle: `Cover`,
    })
    const end = createEdge({
      spineItemIndex: 1,
      pageIndexInSpineItem: 1,
      numberOfPagesInSpineItem: 3,
      chapterTitle: `Chapter I`,
    })
    const pagination = createPagination({ isUsingSpread: true, begin, end })

    expect(
      getLines(pagination, {
        getPageMarginsOfEdge: (edge) =>
          edge === begin ? NO_MARGINS : MARGINS_WITH_ROOM,
      }),
    ).toEqual([undefined, { header: `Chapter I`, footer: `18% of book` }])
  })

  it(`leaves out the lines of a page whose top or bottom margin cannot hold one, whatever the other`, () => {
    const pagination = createPagination({
      begin: createEdge({
        spineItemIndex: 3,
        pageIndexInSpineItem: 4,
        numberOfPagesInSpineItem: 12,
        chapterTitle: `Chapter IV`,
      }),
    })

    expect({
      roomOnTopOnly: getLines(pagination, {
        getPageMarginsOfEdge: () => ({ ...MARGINS_WITH_ROOM, bottom: 24 }),
      }),
      roomAtBottomOnly: getLines(pagination, {
        getPageMarginsOfEdge: () => ({ ...MARGINS_WITH_ROOM, top: 24 }),
      }),
    }).toEqual({ roomOnTopOnly: [undefined], roomAtBottomOnly: [undefined] })
  })

  it(`leaves out the lines of a page whose margins have room for them only over a notch or the system bars`, () => {
    const pagination = createPagination({
      begin: createEdge({
        spineItemIndex: 3,
        pageIndexInSpineItem: 4,
        numberOfPagesInSpineItem: 12,
        chapterTitle: `Chapter IV`,
      }),
    })
    /** Margins of 24px on each side, grown by `insets`. */
    const marginsGrownByInsets = (insets: { top: number; bottom: number }) => ({
      top: 24 + insets.top,
      right: 24,
      bottom: 24 + insets.bottom,
      left: 24,
      safeAreaInsets: { ...NO_SAFE_AREA_INSETS, ...insets },
    })

    expect({
      grownByInsets: getLines(pagination, {
        getPageMarginsOfEdge: () =>
          marginsGrownByInsets({ top: 44, bottom: 30 }),
      }),
      withRoomPastInsets: getLines(pagination, {
        getPageMarginsOfEdge: () => ({
          ...marginsGrownByInsets({ top: 44, bottom: 30 }),
          top: 48 + 44,
          bottom: 48 + 30,
        }),
      }),
    }).toEqual({
      grownByInsets: [undefined],
      withRoomPastInsets: [
        {
          header: `Chapter IV`,
          footer: `7 pages left in chapter · 18% of book`,
        },
      ],
    })
  })
})
