import type { ReactReaderReader } from "../context/context.ts"
import {
  hasAnnotationsEnhancer,
  type ReactReaderAnnotationsEnhancerAPI,
  useReader,
} from "../context/useReader.ts"

type ReaderWithAnnotations = ReactReaderReader &
  ReactReaderAnnotationsEnhancerAPI

export const useReaderWithAnnotations = ():
  | ReaderWithAnnotations
  | undefined => {
  const reader = useReader()
  const readerWithBookmarks = hasAnnotationsEnhancer(reader)
    ? reader
    : undefined

  return readerWithBookmarks
}
