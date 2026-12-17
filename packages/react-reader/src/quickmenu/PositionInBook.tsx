import { Text } from "@chakra-ui/react"
import { getDisplayableBookProgress } from "../navigation/getDisplayableBookProgress.ts"
import { useNavigationContext } from "../navigation/useNavigationContext.ts"
import { usePagination } from "../pagination/usePagination.ts"

type ChapterInfo = NonNullable<
  ReturnType<typeof usePagination>
>["begin"]["chapterInfo"]

/** Each title of the chain, from the chapter down to the deepest section. */
const getTitleChainOfChapter = (chapterInfo: ChapterInfo): string =>
  chapterInfo?.subChapter
    ? `${chapterInfo.title} / ${getTitleChainOfChapter(chapterInfo.subChapter)}`
    : chapterInfo?.title || ""

/**
 * The chapter the view begins in. A line without a title keeps its height,
 * so that the controls under it stay in place from one chapter to the next.
 */
export const ChapterTitleOfPosition = () => {
  const pagination = usePagination()
  const chapterTitle = getTitleChainOfChapter(pagination?.begin.chapterInfo)

  return (
    <Text truncate maxWidth="100%" fontSize="sm" fontWeight="medium">
      {chapterTitle || `\u00A0`}
    </Text>
  )
}

/**
 * Where the view is: its pages, counted in the chapter when the book has
 * chapters and in the whole book otherwise, then the progress in the book.
 * It counts the pages as the scrubber above it does.
 */
export const PageCounterOfPosition = () => {
  const pagination = usePagination()
  const {
    hasOnlyOnePage,
    firstPageIndexOfView,
    lastPageIndexOfView,
    totalApproximatePages,
  } = useNavigationContext()

  if (!pagination) return null

  const pages =
    lastPageIndexOfView > firstPageIndexOfView
      ? `Pages ${firstPageIndexOfView + 1}–${lastPageIndexOfView + 1} of ${totalApproximatePages}`
      : `Page ${firstPageIndexOfView + 1} of ${totalApproximatePages}`
  const pagesInChapterOrBook = pagination.hasChapters
    ? `${pages} in chapter`
    : pages
  const bookProgress = `${getDisplayableBookProgress(pagination.percentageEstimateOfBook)}%`

  return (
    <Text fontSize="xs" color="fg.muted" truncate maxWidth="100%">
      {hasOnlyOnePage
        ? bookProgress
        : `${pagesInChapterOrBook} · ${bookProgress}`}
    </Text>
  )
}
