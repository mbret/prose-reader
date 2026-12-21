import { useObserve } from "reactjrx"
import { EMPTY, map, of, switchMap } from "rxjs"
import { useReader } from "../context/useReader.ts"

export const useSpineItem = ({
  absolutePageIndex,
  itemIndex,
}: {
  absolutePageIndex?: number
  itemIndex?: number
}) => {
  const reader = useReader()

  return useObserve(() => {
    if (!reader) return EMPTY

    return reader.book$.pipe(
      switchMap(({ spine }) => {
        if (itemIndex !== undefined)
          return of(spine.spineItemsManager.get(itemIndex))

        if (absolutePageIndex !== undefined) {
          return spine.pages
            .observeFromAbsolutePageIndex(absolutePageIndex)
            .pipe(map((page) => spine.spineItemsManager.get(page?.itemIndex)))
        }

        return EMPTY
      }),
    )
  }, [itemIndex, absolutePageIndex, reader])
}
