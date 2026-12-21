import { fromEvent, merge, NEVER, share, switchMap, tap } from "rxjs"
import type { Reader } from "../../reader.ts"

export const handleLinks = (reader: Reader) => {
  return reader.book$.pipe(
    switchMap((book) =>
      merge(
        ...book.spineItemsManager.items.map((item) => {
          return item.watch("loadStatus").pipe(
            switchMap(() => {
              const loadedDocument = item.loadedDocument

              if (!loadedDocument) return NEVER

              const anchorElements = Array.from(
                loadedDocument.querySelectorAll(`a`),
              )

              const events$ = anchorElements.map((element) =>
                fromEvent<MouseEvent>(element, `click`),
              )

              return merge(...events$)
            }),
          )
        }),
      ),
    ),
    tap((event) => {
      event.preventDefault()
    }),
    share(),
  )
}
