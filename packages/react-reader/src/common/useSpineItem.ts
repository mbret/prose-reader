import { useObserve } from "reactjrx"
import { EMPTY, map, of } from "rxjs"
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

    if (itemIndex !== undefined)
      return of(reader.book.spine.spineItemsManager.get(itemIndex))

    if (absolutePageIndex !== undefined) {
      return reader.book.spine.pages
        .observeFromAbsolutePageIndex(absolutePageIndex)
        .pipe(
          map((page) =>
            reader.book.spine.spineItemsManager.get(page?.itemIndex),
          ),
        )
    }

    return EMPTY
  }, [itemIndex, absolutePageIndex, reader])
}
