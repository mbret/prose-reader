import type {
  PaginationInfo,
  Reader,
  ResourceHandler,
} from "@prose-reader/core"
import type { Manifest } from "@prose-reader/shared"
import type { Observable } from "rxjs"

/** What an audio controller reads of the book it plays. */
export type AudioControllerBook = {
  manifest: Manifest
  spineItemsManager: {
    get: (
      index: number,
    ) => { resourcesHandler: Pick<ResourceHandler, "getResource"> } | undefined
  }
}

/** What the reader's audio reads of the reader. */
export type AudioReader = {
  book$: Observable<AudioControllerBook>
  pagination: {
    state$: Observable<PaginationInfo>
  }
  navigation: Pick<
    Reader["navigation"],
    "navigate" | "goToRightOrBottomSpineItem"
  >
}

/**
 * What an audio controller reads: the book it plays, and the reader's
 * pagination and navigation.
 */
export type AudioControllerReader = Omit<AudioReader, "book$"> & {
  book: AudioControllerBook
}
