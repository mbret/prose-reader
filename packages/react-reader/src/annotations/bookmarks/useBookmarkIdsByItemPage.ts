import { isShallowEqual } from "@prose-reader/shared"
import { useObserve } from "reactjrx"
import { distinctUntilChanged, map } from "rxjs"
import { isBookmark } from "../isBookmark.ts"
import { useReaderWithAnnotations } from "../useReaderWithAnnotations.ts"

/**
 * The ids of the bookmarks of each page that has one, by spine item index,
 * then by page index in the item.
 */
export type BookmarkIdsByItemPage = ReadonlyMap<
  number,
  ReadonlyMap<number, readonly string[]>
>

const isSameBookmarkIdsByItemPage = (
  previous: BookmarkIdsByItemPage,
  next: BookmarkIdsByItemPage,
) =>
  previous.size === next.size &&
  Array.from(next).every(([itemIndex, bookmarkIdsByPage]) => {
    const previousBookmarkIdsByPage = previous.get(itemIndex)

    return (
      previousBookmarkIdsByPage?.size === bookmarkIdsByPage.size &&
      Array.from(bookmarkIdsByPage).every(([pageIndex, bookmarkIds]) =>
        isShallowEqual(previousBookmarkIdsByPage.get(pageIndex), bookmarkIds),
      )
    )
  })

/**
 * The bookmarks of each page, from the annotations of each page that the
 * annotations enhancer gives, which follow the rules of `locateResource()`: a
 * bookmark inside a reflowable chapter that is not loaded has no page, unless
 * its cfi names only its chapter.
 */
export const useBookmarkIdsByItemPage = () => {
  const reader = useReaderWithAnnotations()

  return useObserve(
    () =>
      reader?.annotations.annotationsByItemPage$.pipe(
        map((annotationsByItemPage) => {
          const bookmarkIdsByItemPage = new Map<number, Map<number, string[]>>()

          for (const [itemIndex, annotationsByPage] of annotationsByItemPage) {
            for (const [pageIndex, annotations] of annotationsByPage) {
              const bookmarkIds = annotations
                .filter(isBookmark)
                .map(({ id }) => id)

              if (bookmarkIds.length === 0) continue

              let bookmarkIdsByPage = bookmarkIdsByItemPage.get(itemIndex)

              if (!bookmarkIdsByPage) {
                bookmarkIdsByPage = new Map()
                bookmarkIdsByItemPage.set(itemIndex, bookmarkIdsByPage)
              }

              bookmarkIdsByPage.set(pageIndex, bookmarkIds)
            }
          }

          return bookmarkIdsByItemPage
        }),
        // A change of a highlight, or of a note, moves no marker.
        distinctUntilChanged(isSameBookmarkIdsByItemPage),
      ),
    [reader],
  )
}
