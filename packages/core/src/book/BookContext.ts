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

/** The book a reader shows: its manifest and how its resources are fetched. */
export type Book = {
  /** The manifest of the book. */
  manifest: Manifest
  /**
   * Specify how you want to fetch resources for each spine item.
   * By default the reader will use an HTTP request with the uri provided in the manifest. We encourage
   * you to keep this behavior as it let the browser to optimize requests. Ideally you would serve your
   * content using a service worker or a backend service and the item uri will hit theses endpoints.
   *
   * @example
   * - Web app with back end to serve content
   * - Web app with service worker to serve content via http interceptor
   *
   * If for whatever reason you need a specific behavior for your items you can specify a function.
   * It returns a Promise or an Observable, of which the reader takes the last value.
   * @example
   * - Web app without backend and no service worker
   * - Providing custom font, img, etc with direct import
   *
   * @important
   * A spine item's document reaches its frame by its url only when the item's href is on the page's
   * origin, `getResource` gives a `URL` or nothing for it, and the item is not one the reader wraps
   * in an html page (a JPEG, PNG, WebP or AVIF image, or a plain text file). The frame's `src` is
   * then that url, so the document and the requests it makes go through the network and any service
   * worker. The page counts as loaded once its frame fires `load` and its images, lazy ones included,
   * have loaded or failed, or have reported neither for 5 seconds.
   *
   * Anything else is fetched and built into a page by the reader, which the frame loads from a blob
   * url. A relative reference in such a page reaches neither the network nor a service worker. The
   * reader swaps in the `src` of the page's images, videos and audio, the `href` of its SVG images
   * and `<link>` elements (stylesheets, icons, preloads), and the fonts those stylesheets declare,
   * from the manifest items they name, and only for an item `getResource` gives a `Response` for.
   * The page counts as loaded once its stylesheets and images, lazy ones included, have loaded or
   * failed, or have reported neither for 5 seconds. Any other relative reference, such as a script's
   * `src`, a `<source>` element, a `srcset` candidate or a stylesheet's background image, does not
   * load. So if you return a `Response` for a document, return one for the assets it references
   * too, or leave `getResource` out and serve the whole book by url from the page's origin, through
   * a backend or a service worker.
   */
  getResource?: GetResource
}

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

  /**
   * The book as `load()` was given it, with the fields that the enhancers
   * add to it, such as the pdf enhancer's `getArchiveForItem`.
   */
  public readonly book: Book

  public readonly manifest: Manifest

  /**
   * Gives the resource of a manifest item. Undefined when the book is served
   * by the hrefs of its manifest.
   */
  public readonly getResource: GetResource | undefined

  constructor(book: Book) {
    super({})

    const { manifest, getResource } = book

    this.book = book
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
