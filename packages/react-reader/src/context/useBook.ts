import type { ReaderBook } from "@prose-reader/core"
import { useObserve } from "reactjrx"
import { useReader } from "./useReader.ts"

/**
 * The book that the reader of the `ReactReaderProvider` above shows. It is
 * `undefined` while there is no reader. A component that reads it renders
 * again when the reader shows another book.
 */
export const useBook = (): ReaderBook | undefined => {
  const reader = useReader()

  return useObserve(() => reader?.book$, { defaultValue: reader?.book }, [
    reader,
  ]).data
}
