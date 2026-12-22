import { memo } from "react"
import { useObserve } from "reactjrx"
import { useReader } from "../../context/useReader.ts"
import { BookmarkPageMarker } from "./BookmarkPageMarker.tsx"
import type { BookmarkIdsByItemPage } from "./useBookmarkIdsByItemPage.ts"

export const BookmarkPageMarkers = memo(
  ({
    bookmarkIdsByItemPage,
  }: {
    bookmarkIdsByItemPage: BookmarkIdsByItemPage | undefined
  }) => {
    const reader = useReader()
    const { data: pages } = useObserve(() => reader?.layoutInfo$, [reader])

    return (
      <>
        {pages?.pages.map(
          ({
            absoluteLayout: { left, top, width },
            absolutePageIndex,
            itemIndex,
            pageIndex,
          }) => (
            <BookmarkPageMarker
              key={absolutePageIndex}
              absolutePageIndex={absolutePageIndex}
              isBookmarked={
                !!bookmarkIdsByItemPage?.get(itemIndex)?.has(pageIndex)
              }
              left={left}
              top={top}
              width={width}
            />
          ),
        )}
      </>
    )
  },
)
