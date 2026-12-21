import type { CbzEnhancerAPI } from "@prose-reader/cbz"
import type { Reader } from "@prose-reader/core"
import type { AnnotationsEnhancerAPI } from "@prose-reader/enhancer-annotations"
import type { AudioEnhancerAPI } from "@prose-reader/enhancer-audio"
import type { GalleryEnhancerAPI } from "@prose-reader/enhancer-gallery"
import type { NarrationEnhancerAPI } from "@prose-reader/enhancer-narration"
import type { RefitEnhancerAPI } from "@prose-reader/enhancer-refit"
import type { SearchEnhancerAPI } from "@prose-reader/enhancer-search"
import type {
  ReactReaderBook,
  ReactReaderLoadOptions,
  ReactReaderReader,
} from "./context.ts"
import { useReaderContextValue } from "./useReaderContext.ts"

/**
 * The reader of the `ReactReaderProvider` above. It is `undefined` before the
 * provider mounts it and after the provider destroys it. It throws outside a
 * provider. `Register` declares its type.
 */
export const useReader = (): ReactReaderReader | undefined => {
  const { reader } = useReaderContextValue(["reader"])

  return reader
}

type EnhancerGuard<EnhancerAPI> = (
  reader?: Reader,
) => reader is Reader & EnhancerAPI

/**
 * A guard that tells whether a reader has an enhancer, by the marker the
 * enhancer puts on its reader. The marker is a key of the API of the
 * enhancer, which the type of the guard names: a marker that the API does
 * not have is a type error.
 */
const createEnhancerGuard =
  <EnhancerAPI>(
    marker: NoInfer<keyof EnhancerAPI & `__PROSE_READER_ENHANCER_${string}`>,
  ): EnhancerGuard<EnhancerAPI> =>
  (reader): reader is Reader & EnhancerAPI =>
    !!reader && marker in reader

export const hasSearchEnhancer: EnhancerGuard<SearchEnhancerAPI> =
  createEnhancerGuard("__PROSE_READER_ENHANCER_SEARCH")

export const hasAudioEnhancer: EnhancerGuard<AudioEnhancerAPI> =
  createEnhancerGuard("__PROSE_READER_ENHANCER_AUDIO")

/**
 * The API of the annotations enhancer on the reader of the provider: its
 * `load()` takes the book and the options of the reader, and `annotations$`.
 * Every enhancer passes on the options of `load()` it does not read, so the
 * annotations enhancer gets `annotations$` wherever it is among them.
 */
export type ReactReaderAnnotationsEnhancerAPI = AnnotationsEnhancerAPI<
  ReactReaderBook,
  ReactReaderLoadOptions
>

export const hasAnnotationsEnhancer: EnhancerGuard<ReactReaderAnnotationsEnhancerAPI> =
  createEnhancerGuard("__PROSE_READER_ENHANCER_ANNOTATIONS")

export const hasGalleryEnhancer: EnhancerGuard<GalleryEnhancerAPI> =
  createEnhancerGuard("__PROSE_READER_ENHANCER_GALLERY")

export const hasNarrationEnhancer: EnhancerGuard<NarrationEnhancerAPI> =
  createEnhancerGuard("__PROSE_READER_ENHANCER_NARRATION")

export const hasRefitEnhancer: EnhancerGuard<RefitEnhancerAPI> =
  createEnhancerGuard("__PROSE_READER_ENHANCER_REFIT")

export const hasCbzEnhancer: EnhancerGuard<CbzEnhancerAPI> =
  createEnhancerGuard("__PROSE_READER_ENHANCER_CBZ")
