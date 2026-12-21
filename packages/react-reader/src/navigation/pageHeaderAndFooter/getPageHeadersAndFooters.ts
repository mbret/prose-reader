import type { PageMargins, Reader } from "@prose-reader/core"
import { getDeepestChapterInfo } from "../../pagination/getDeepestChapterInfo.ts"
import { getBookProgressLabel } from "../getDisplayableBookProgress.ts"

type Pagination = Reader["pagination"]["state"]

type PaginationEdge = Pagination["begin"]

/**
 * The smallest page margin, in pixels, that holds a line of the header or the
 * footer with room above and below it. On a page with a smaller margin, the
 * line would touch the text. A page shows its lines only when its top and
 * bottom margins are both at least this large. The part of a margin that
 * keeps the text clear of a notch or the system bars does not count: the line
 * cannot go there.
 */
export const MIN_PAGE_MARGIN_FOR_HEADER_AND_FOOTER = 32

/** A title of the book or of a chapter, and the direction to show it in. */
export type PageHeaderTitle = {
  text: string
  direction: "ltr" | "rtl" | "auto"
}

/** The header and the footer of one page the view shows. */
export type PageHeaderAndFooter = {
  /**
   * The page's margins. The header sits in the top one and the footer in the
   * bottom one, past their safe area insets, and both align on the left and
   * right ones.
   */
  margins: PageMargins
  header: PageHeaderTitle | undefined
  footer: string | undefined
}

/** The part of a page's top or bottom margin that a line can sit in. */
export const getMarginOutsideSafeArea = (
  margins: PageMargins,
  side: "top" | "bottom",
) => margins[side] - margins.safeAreaInsets[side]

/**
 * The pages the view shows, from left to right, each with its header and
 * footer, or `undefined` for a page whose margins cannot hold them.
 */
export type PageHeadersAndFooters = (PageHeaderAndFooter | undefined)[]

/**
 * The title of the deepest entry of the table of contents a page belongs to:
 * the most specific title the reader can show for where they are. The table
 * of contents gives no direction, so the text decides.
 */
const getMostSpecificChapterTitle = (
  chapterInfo: PaginationEdge["chapterInfo"],
): PageHeaderTitle | undefined => {
  const chapterTitle = getDeepestChapterInfo(chapterInfo)?.title

  return chapterTitle ? { text: chapterTitle, direction: `auto` } : undefined
}

/**
 * How many pages of its chapter follow the page an edge shows. A chapter is a
 * spine item here, as in the rest of react-reader's pagination.
 */
const getPagesLeftInChapter = ({
  numberOfPagesInSpineItem,
  pageIndexInSpineItem = 0,
}: PaginationEdge) => {
  const numberOfPagesLeft = numberOfPagesInSpineItem - pageIndexInSpineItem - 1

  if (numberOfPagesLeft <= 0) return `Last page in chapter`
  if (numberOfPagesLeft === 1) return `1 page left in chapter`

  return `${numberOfPagesLeft} pages left in chapter`
}

/**
 * A chapter opens with its own title, so its first page has no header, as in
 * a printed book.
 */
const isFirstPageOfChapter = (edge: PaginationEdge) =>
  (edge.pageIndexInSpineItem ?? 0) === 0

/**
 * The header and footer of each page the view shows. One page shows the
 * chapter title above the text, and below it the pages left in the chapter
 * and the progress in the book. A spread shares them out as a printed book
 * does: the book title above the first page in reading order and the chapter
 * title above the second, the pages left below the first and the progress
 * below the second.
 */
export const getPageHeadersAndFooters = ({
  pagination,
  bookTitle,
  isRightToLeft,
  getPageMarginsOfEdge,
}: {
  pagination: Pagination
  bookTitle: PageHeaderTitle
  isRightToLeft: boolean
  getPageMarginsOfEdge: (edge: PaginationEdge) => PageMargins | undefined
}): PageHeadersAndFooters => {
  const { begin, end } = pagination
  const bookProgress = getBookProgressLabel(pagination.percentageEstimateOfBook)

  const withRoomForLines = (
    edge: PaginationEdge,
    lines: Pick<PageHeaderAndFooter, "header" | "footer">,
  ): PageHeaderAndFooter | undefined => {
    const margins = getPageMarginsOfEdge(edge)

    if (
      !margins ||
      getMarginOutsideSafeArea(margins, "top") <
        MIN_PAGE_MARGIN_FOR_HEADER_AND_FOOTER ||
      getMarginOutsideSafeArea(margins, "bottom") <
        MIN_PAGE_MARGIN_FOR_HEADER_AND_FOOTER
    ) {
      return undefined
    }

    return { margins, ...lines }
  }

  const isSpreadOfTwoPages =
    pagination.isUsingSpread &&
    (begin.spineItemIndex !== end.spineItemIndex ||
      begin.pageIndexInSpineItem !== end.pageIndexInSpineItem)

  if (!isSpreadOfTwoPages) {
    return [
      withRoomForLines(begin, {
        header: isFirstPageOfChapter(begin)
          ? undefined
          : getMostSpecificChapterTitle(begin.chapterInfo),
        footer: `${getPagesLeftInChapter(begin)} · ${bookProgress}`,
      }),
    ]
  }

  /**
   * The pages left are counted from the last page of the spread when it is in
   * the chapter of the first, and from the first page otherwise.
   */
  const lastPageOfFirstPageChapter =
    begin.spineItemIndex === end.spineItemIndex ? end : begin
  const firstPage = withRoomForLines(begin, {
    header: isFirstPageOfChapter(begin) ? undefined : bookTitle,
    footer: getPagesLeftInChapter(lastPageOfFirstPageChapter),
  })
  const secondPage = withRoomForLines(end, {
    header: isFirstPageOfChapter(end)
      ? undefined
      : getMostSpecificChapterTitle(end.chapterInfo),
    footer: bookProgress,
  })

  return isRightToLeft ? [secondPage, firstPage] : [firstPage, secondPage]
}
