import { useEffect } from "react"
import { useLiveRef } from "reactjrx"
import { skip } from "rxjs"
import type { ReactReaderReader, ReaderContextType } from "./context/context.ts"
import {
  useReaderContext,
  useReaderContextValue,
} from "./context/useReaderContext.ts"
import { getManagedSettingValuesInEffect } from "./settings/settingValues.ts"
import { useScreenSettingsScopeReference } from "./settings/useScreenSettingsScopeReference.ts"

export function ReaderLifecycle({
  createReader,
}: {
  createReader: (() => ReactReaderReader) | undefined
}) {
  const context = useReaderContext()
  const { readerElement } = useReaderContextValue(["readerElement"])
  const screen = useScreenSettingsScopeReference()
  const screenRef = useLiveRef(screen)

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
