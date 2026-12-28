import { memo } from "react"
import { BookmarkPageMarkers } from "./BookmarkPageMarkers.tsx"
import { useBookmarkIdsByItemPage } from "./useBookmarkIdsByItemPage.ts"
import { useBookmarkOnCornerTap } from "./useBookmarkOnCornerTap.ts"

/**
 * The markers and the corner tap read the same located bookmarks. The tap also
 * reads the latest annotations, so it follows a change that the markers do not
 * show yet.
 */
export const PageBookmarks = memo(() => {
  const { data: bookmarkIdsByItemPage } = useBookmarkIdsByItemPage()

  useBookmarkOnCornerTap(bookmarkIdsByItemPage)

  return <BookmarkPageMarkers bookmarkIdsByItemPage={bookmarkIdsByItemPage} />
})
