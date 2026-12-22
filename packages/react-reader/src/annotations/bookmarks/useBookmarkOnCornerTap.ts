import type { Annotation } from "@prose-reader/enhancer-annotations"
import { useEffect } from "react"
import { map, withLatestFrom } from "rxjs"
import { useReaderContext } from "../../context/useReaderContext.ts"
import { useReaderWithAnnotations } from "../useReaderWithAnnotations.ts"
import type { BookmarkIdsByItemPage } from "./useBookmarkIdsByItemPage.ts"

const CONTINUE_TAP_GESTURE = true
const BOOKMARK_CORNER_SIZE_PERCENT = 10

const isTopRightCornerPosition = ({
  position,
  containerSize,
  sizePercent,
}: {
  position: {
    x: number
    y: number
  }
  containerSize: {
    width: number
    height: number
  }
  sizePercent: number
}) => {
  const actualSize =
    Math.min(containerSize.width, containerSize.height) * (sizePercent / 100)

  return (
    position.x > containerSize.width - actualSize && position.y < actualSize
  )
}

/**
 * The bookmarks of a page among the annotations the app gives now. The
 * located bookmarks can be behind: a bookmark the app removed keeps its page,
 * and one it added has none, until the next location. Only a bookmark with no
 * page yet is matched by its cfi. Two pages can have the same cfi, so a
 * located one is matched by its page.
 */
const getBookmarkIdsOfPage = ({
  annotations,
  bookmarkIdsByPageOfItem,
  pageIndex,
  pageCfi,
}: {
  annotations: readonly Annotation[]
  bookmarkIdsByPageOfItem: ReadonlyMap<number, readonly string[]> | undefined
  pageIndex: number
  pageCfi: string | undefined
}) => {
  const idsLocatedOnPage = bookmarkIdsByPageOfItem?.get(pageIndex) ?? []
  const idsLocatedInItem = Array.from(
    bookmarkIdsByPageOfItem?.values() ?? [],
  ).flat()

  return annotations
    .filter(
      ({ id, cfi }) =>
        idsLocatedOnPage.includes(id) ||
        (cfi === pageCfi && !idsLocatedInItem.includes(id)),
    )
    .map(({ id }) => id)
}

/**
 * A tap on the top right corner of a page removes every bookmark of the page,
 * or bookmarks the page when it has none.
 */
export const useBookmarkOnCornerTap = (
  bookmarkIdsByItemPage: BookmarkIdsByItemPage | undefined,
) => {
  const reader = useReaderWithAnnotations()
  const readerContext = useReaderContext()

  useEffect(() => {
    if (!reader) return

    const unSub = reader.gestures.hooks.register(
      "beforeTapGesture",
      ({ event$ }) =>
        event$.pipe(
          withLatestFrom(reader.annotations.candidates$),
          map(([context, candidates]) => {
            if (!context.page) return CONTINUE_TAP_GESTURE

            const {
              spineItem,
              spineItemPageIndex,
              spineItemPagePosition,
              pageSize,
            } = context.page

            const hasTapOnTopRightCorner = isTopRightCornerPosition({
              position: spineItemPagePosition,
              containerSize: pageSize,
              sizePercent: BOOKMARK_CORNER_SIZE_PERCENT,
            })

            // Until the bookmarks are located, a tap cannot tell whether the
            // page has one.
            if (!hasTapOnTopRightCorner || !bookmarkIdsByItemPage) {
              return CONTINUE_TAP_GESTURE
            }

            const pageEntry = reader.spine.pages.fromSpineItemPageIndex(
              spineItem,
              spineItemPageIndex,
            )
            const canBookmarkPage =
              !!pageEntry && candidates[pageEntry.absolutePageIndex]
            const newBookmark = canBookmarkPage
              ? reader.annotations.createAnnotation({
                  absolutePageIndex: pageEntry.absolutePageIndex,
                })
              : undefined

            const bookmarkIds = getBookmarkIdsOfPage({
              annotations: readerContext.value.annotations ?? [],
              bookmarkIdsByPageOfItem: bookmarkIdsByItemPage.get(
                spineItem.index,
              ),
              pageIndex: spineItemPageIndex,
              pageCfi: newBookmark?.cfi,
            })

            if (bookmarkIds.length > 0) {
              for (const bookmarkId of bookmarkIds) {
                readerContext.value.onAnnotationDelete?.(bookmarkId)
              }

              return !CONTINUE_TAP_GESTURE
            }

            if (!newBookmark) return CONTINUE_TAP_GESTURE

            readerContext.value.onAnnotationCreate?.(newBookmark)

            return !CONTINUE_TAP_GESTURE
          }),
        ),
    )

    return unSub
  }, [reader, bookmarkIdsByItemPage, readerContext])
}
