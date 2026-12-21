import { switchMap, tap } from "rxjs"
import type { Reader } from "../../reader.ts"

export const flagSpineItems = (reader: Reader) => {
  return reader.book$.pipe(
    switchMap((book) => book.spine.spineItemsObserver.itemStateChange$),
    tap(({ item, isReady, isDirty }) => {
      // biome-ignore lint/complexity/useLiteralKeys: TS needs it
      item.containerElement.dataset["isDirty"] = isDirty.toString()
      // biome-ignore lint/complexity/useLiteralKeys: TS needs it
      item.containerElement.dataset["isReady"] = isReady.toString()
    }),
  )
}
