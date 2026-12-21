import { useEffect } from "react"
import { useLiveRef } from "reactjrx"
import { skip } from "rxjs"
import { observeAnnotationsOfBook } from "./annotations/observeAnnotationsOfBook.ts"
import type { ReaderContextType } from "./context/context.ts"
import { hasAnnotationsEnhancer } from "./context/useReader.ts"
import {
  useReaderContext,
  useReaderContextValue,
} from "./context/useReaderContext.ts"
import type { ReactReaderProviderProps } from "./ReactReaderProvider.tsx"
import { getManagedSettingValuesInEffect } from "./settings/settingValues.ts"
import { useScreenSettingsScopeReference } from "./settings/useScreenSettingsScopeReference.ts"

export function ReaderLifecycle({
  createReader,
  target,
}: Pick<ReactReaderProviderProps, "createReader" | "target">) {
  const context = useReaderContext()
  const { readerElement, reader, book } = useReaderContextValue([
    "readerElement",
    "reader",
    "book",
  ])
  const screen = useScreenSettingsScopeReference()
  const screenRef = useLiveRef(screen)
  const targetRef = useLiveRef(target)

  useEffect(
    function createReaderInTheViewElement() {
      // The view takes its element back in the commit that removes it, before
      // this render's `readerElement` follows.
      const readerElementStillLent =
        context.value.readerElement === readerElement
          ? readerElement
          : undefined

      if (!createReader || !readerElementStillLent) return

      const reader = createReader()

      reader.settings.update(
        getManagedSettingValuesInEffect(
          { ...context.value, reader },
          screenRef.current,
        ),
      )
      reader.mount(readerElementStillLent)
      context.update((old) => ({ ...old, reader }))

      // The next book takes none of the values of the previous one, from its
      // first layout: the book$ subscribers run before load() lays it out.
      const dropValuesOfPreviousBook = reader.book$
        .pipe(skip(1))
        .subscribe(function dropValuesOfPreviousBook() {
          context.update(withoutValuesOfBook)
          reader.settings.update(
            getManagedSettingValuesInEffect(
              { ...context.value, reader },
              screenRef.current,
            ),
          )
        })

      return function destroyReader() {
        dropValuesOfPreviousBook.unsubscribe()
        reader.destroy()
        context.update((old) => ({
          ...withoutValuesOfBook(old),
          reader: undefined,
        }))
      }
    },
    [createReader, readerElement, context, screenRef],
  )

  useEffect(
    function loadBookIntoReader() {
      /**
       * A reader the provider has replaced since this render is destroyed:
       * the render the new one starts loads the book into it. A reader that
       * shows this manifest already shows the book: loading it again, as a
       * second run of this effect would, would open it anew.
       */
      if (
        !reader ||
        !book ||
        reader !== context.value.reader ||
        reader.book?.manifest === book.manifest
      ) {
        return
      }

      const target = targetRef.current

      if (hasAnnotationsEnhancer(reader)) {
        return reader.load(book, {
          target,
          annotations$: observeAnnotationsOfBook(context, book.manifest),
        })
      }

      reader.load(book, { target })
    },
    [reader, book, context, targetRef],
  )

  return null
}

/** The context without the values react-reader keeps for the book shown. */
const withoutValuesOfBook = (value: ReaderContextType): ReaderContextType => ({
  ...value,
  selectedHighlight: undefined,
  uncontrolledSettingsByScope: {
    ...value.uncontrolledSettingsByScope,
    book: undefined,
  },
})
