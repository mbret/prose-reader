import type { Reader } from "@prose-reader/core"

type ChapterInfo = Reader["pagination"]["state"]["begin"]["chapterInfo"]

/**
 * The deepest entry of the table of contents in a chapter chain: the most
 * specific chapter a page belongs to.
 */
export const getDeepestChapterInfo = (chapterInfo: ChapterInfo): ChapterInfo =>
  chapterInfo?.subChapter
    ? getDeepestChapterInfo(chapterInfo.subChapter)
    : chapterInfo
