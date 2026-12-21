import type { Manifest } from "@prose-reader/shared"
import type { Observable, ObservableInput } from "rxjs"
import { isFullyPrePaginated } from "../manifest/isFullyPrePaginated.ts"
import { isSpreadAllowedByBook } from "../manifest/isSpreadAllowedByBook.ts"
import { ReactiveEntity } from "../utils/ReactiveEntity.ts"
import { BridgeEvent } from "./BridgeEvent.ts"

/**
 * Gives the resource of a manifest item: a `Response`, a `URL` to fetch, or
 * nothing for the item's own href. The reader takes the last value of the
 * Promise or Observable it returns.
 */
export type GetResource = (
  item: Manifest["items"][number],
) => ObservableInput<URL | Response | undefined> | undefined

export type BookContextState = {
  /**
   * Whether the document the reader loaded last is written vertically.
   * Undefined until a document loads.
   */
  hasVerticalWriting?: boolean
}

/**
 * What the parts of a reader that belong to its book share about it: its
 * manifest, how its resources are fetched, the facts that follow from the
 * manifest, whether its documents are written vertically, and the
 * navigator's viewport state.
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

  public readonly manifest: Manifest

  /**
   * Gives the resource of a manifest item. Undefined when the book is served
   * by the hrefs of its manifest.
   */
  public readonly getResource: GetResource | undefined

  constructor({
    manifest,
    getResource,
  }: {
    manifest: Manifest
    getResource?: GetResource
  }) {
    super({})

    this.manifest = manifest
    this.getResource = getResource

    this.isRTL = manifest.readingDirection === `rtl`
    this.isFullyPrePaginated = isFullyPrePaginated(manifest)
    this.isSpreadAllowed = isSpreadAllowedByBook(manifest)
  }

  public update(newState: Partial<BookContextState>) {
    this.mergeCompare(newState)
  }
}

/**
 * The book context of the book the reader shows, undefined while it shows
 * none. It emits the current one as soon as you subscribe, then each new one.
 * The parts of the reader that outlive a book, such as its settings and its
 * viewport, read the book through it.
 */
export type CurrentBookContext = Observable<BookContext | undefined> & {
  readonly value: BookContext | undefined
}
