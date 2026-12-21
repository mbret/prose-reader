import { memo, type ReactNode } from "react"
import type {
  ProviderContextType,
  ReactReaderLoadOptions,
  ReactReaderReader,
} from "./context/context.ts"
import { ReaderContextProvider } from "./context/ReaderContextProvider.tsx"
import { ReaderLifecycle } from "./ReaderLifecycle.tsx"
import { SyncReaderWithManagedSettings } from "./settings/SyncReaderWithManagedSettings.tsx"
import { useZoomSettings } from "./zoom/useZoomSettings.ts"

const ReaderEffects = memo(function ReaderEffects() {
  useZoomSettings()

  return <SyncReaderWithManagedSettings />
})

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
   * Where the reader opens `book`, as the reader's `load()` takes it: the
   * start of the book when omitted. The provider reads it each time it loads
   * the book, so a new value moves nothing in a book already shown.
   */
  target?: ReactReaderLoadOptions["target"]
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
  target,
  children,
  ...props
}: ReactReaderProviderProps) {
  return (
    <ReaderContextProvider {...props}>
      <ReaderLifecycle createReader={createReader} target={target} />
      <ReaderEffects />
      {children}
    </ReaderContextProvider>
  )
}
