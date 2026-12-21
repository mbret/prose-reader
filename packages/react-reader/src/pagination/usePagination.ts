import type { Reader } from "@prose-reader/core"
import { useObserve } from "reactjrx"
import { map, NEVER } from "rxjs"
import { useReader } from "../context/useReader.ts"

export const usePagination = ():
  | (Reader["pagination"]["state"] & { hasChapters: boolean })
  | undefined => {
  const reader = useReader()

  return useObserve(
    () =>
      !reader
        ? NEVER
        : reader.pagination.state$.pipe(
            map((state) => {
              const isOnlyImages = reader.book.manifest.spineItems.every(
                (item) => item.mediaType?.startsWith("image/"),
              )

              return {
                ...state,
                hasChapters: !reader.book.isFullyPrePaginated && !isOnlyImages,
              }
            }),
          ),
    [reader],
  ).data
}
