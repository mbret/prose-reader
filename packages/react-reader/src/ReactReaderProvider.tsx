import { memo, type ReactNode } from "react"
import { useSyncAnnotationsWithReader } from "./annotations/useSyncAnnotationsWithReader.ts"
import type {
  ProviderContextType,
  ReactReaderReader,
} from "./context/context.ts"
import { ReaderContextProvider } from "./context/ReaderContextProvider.tsx"
import { ReaderLifecycle } from "./ReaderLifecycle.tsx"
import { SyncReaderWithManagedSettings } from "./settings/SyncReaderWithManagedSettings.tsx"
import { useZoomSettings } from "./zoom/useZoomSettings.ts"

const ReaderEffects = memo(function ReaderEffects() {
  useZoomSettings()
  useSyncAnnotationsWithReader()

  return <SyncReaderWithManagedSettings />
})

type ReactReaderLoadParameters = Parameters<ReactReaderReader["load"]>

export type ReactReaderProviderProps = ProviderContextType & {
  /**
   * Creates the reader, without a book: the provider loads `book` into it.
   * The provider writes the settings it manages into the reader and mounts
   * it in the element of its `ReactReader`. It destroys the reader when the
   * provider unmounts, when `createReader` changes, or when the
   * `ReactReader` unmounts. Memoize it: a new function creates a new reader.
   * Return a new reader on each call: the provider calls it again for the
   * next `ReactReader`. Pass `undefined` until you can create the reader.
   */
  createReader: (() => ReactReaderReader) | undefined
  /**
   * The book the reader shows, as the reader's `load()` takes it. The
   * provider loads it into each reader it creates, and loads a book with
   * another manifest into the reader as `book` changes. Pass `undefined`
   * until you have the book.
   */
  book?: ReactReaderLoadParameters[0]
  /**
   * Where the reader opens `book`, as the reader's `load()` takes it: the
   * start of the book when omitted. The provider reads it each time it loads
   * the book, so a new value moves nothing in a book already shown.
   */
  target?: NonNullable<ReactReaderLoadParameters[1]>["target"]
  children?: ReactNode
}

/**
 * Holds the reader and the settings react-reader manages, and renders nothing
 * itself. Render it above `ReactReader`, the view, and above whatever hides
 * the view. Hiding the provider, in an `<Activity>` for example, destroys the
 * reader. Hiding `ReactReader` keeps it.
 */
export function ReactReaderProvider({
  createReader,
  book,
  target,
  children,
  ...props
}: ReactReaderProviderProps) {
  return (
    <ReaderContextProvider {...props}>
      <ReaderLifecycle
        createReader={createReader}
        book={book}
        target={target}
      />
      <ReaderEffects />
      {children}
    </ReaderContextProvider>
  )
}
