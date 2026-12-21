import type { Reader } from "@prose-reader/core"
import { useObserve } from "reactjrx"
import { map, NEVER, switchMap } from "rxjs"
import { useReader } from "../context/useReader.ts"

export const usePagination = ():
  | (Reader["pagination"]["state"] & { hasChapters: boolean })
  | undefined => {
  const reader = useReader()

  return useObserve(
    () =>
      !reader
        ? NEVER
        : reader.book$.pipe(
            switchMap((book) => {
              const isOnlyImages = book.manifest.spineItems.every((item) =>
                item.mediaType?.startsWith("image/"),
              )
              const hasChapters = !book.isFullyPrePaginated && !isOnlyImages

              return reader.pagination.state$.pipe(
                map((state) => ({ ...state, hasChapters })),
              )
            }),
          ),
    [reader],
  ).data
}
