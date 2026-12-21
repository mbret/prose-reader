import type { Manifest } from "@prose-reader/shared"
import { isFullyPrePaginated } from "../manifest/isFullyPrePaginated.ts"
import { isSpreadAllowedByBook } from "../manifest/isSpreadAllowedByBook.ts"
import { ReactiveEntity } from "../utils/ReactiveEntity.ts"
import { BridgeEvent } from "./BridgeEvent.ts"

export type BookContextState = {
  /**
   * Whether the document the reader loaded last is written vertically.
   * Undefined until a document loads.
   */
  hasVerticalWriting?: boolean
}

/**
 * What the parts of a reader that belong to its book share about it: its
 * manifest, the facts that follow from the manifest, whether its documents
 * are written vertically, and the navigator's viewport state.
 */
export class BookContext extends ReactiveEntity<BookContextState> {
  public readonly bridgeEvent = new BridgeEvent()

  /**
   * Whether the manifest's `readingDirection` is right to left. It only
   * matters when the pages go horizontally.
   */
  public readonly isRTL: boolean

  /** Whether every spine item of the book is pre-paginated. */
  public readonly isFullyPrePaginated: boolean

  /**
   * Whether the book can be shown in a spread at all. It cannot when its
   * `rendition:spread` is `none` or its `rendition:flow` is
   * `scrolled-continuous`, and the `spreadMode` setting then changes nothing.
   * Whether a spread is shown is the viewport's `isSpread`.
   */
  public readonly isSpreadAllowed: boolean

  constructor(public readonly manifest: Manifest) {
    super({})

    this.isRTL = manifest.readingDirection === `rtl`
    this.isFullyPrePaginated = isFullyPrePaginated(manifest)
    this.isSpreadAllowed = isSpreadAllowedByBook(manifest)
  }

  public update(newState: Partial<BookContextState>) {
    this.mergeCompare(newState)
  }
}
