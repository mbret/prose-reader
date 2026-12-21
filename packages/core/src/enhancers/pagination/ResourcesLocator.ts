import {
  asapScheduler,
  combineLatest,
  debounceTime,
  defaultIfEmpty,
  defer,
  distinctUntilChanged,
  filter,
  finalize,
  map,
  merge,
  type Observable,
  ReplaySubject,
  scan,
  share,
  switchMap,
  take,
  takeUntil,
  timer,
} from "rxjs"
import type { ReaderBook } from "../../book/createBookSession.ts"
import type { ProseParsedCfi } from "../../cfi/index.ts"
import type { NodePosition } from "../../navigation/types.ts"
import type { Reader } from "../../reader.ts"
import type { PagesState } from "../../spine/Pages.ts"
import { isFixedPageThatFitsOnScreen } from "../../spineItem/nodeLocation.ts"
import type { SpineItem } from "../../spineItem/SpineItem.ts"
import { idle } from "../../utils/rxjs.ts"

type CfiLocatableResource = {
  cfi: string
}

export type LocatableResource = SpineItem | CfiLocatableResource

/**
 * A located resource whose cfi can be read. A cfi of a spine item the book
 * does not have is located nowhere.
 */
type LocatedCfiResource = CfiLocatableResource &
  Pick<ProseParsedCfi, "itemIndex" | "isCfiRange"> & {
    /** The node the cfi points to, while its item is loaded. */
    node: Node | null
    /** The offset in `node` the cfi points to, while its item is loaded. */
    startOffset?: number
    /** The range the cfi resolves to, while its item is loaded. */
    range?: Range | null
    /**
     * The page of its spine item the resource is on, once it is known: at
     * once for a pre-paginated item and for a cfi that names only its item.
     * Any other cfi has one when it is located while its item is loaded and
     * laid out, the published pages describe the item as its latest layout
     * lays it out, and the cfi resolves in it. It keeps that page while a
     * layout that can change the item is pending, until the next pages are
     * published. It is `undefined` otherwise.
     */
    itemPageIndex?: number
    /**
     * The page of the book the resource is on, as the published pages give
     * it, known with `itemPageIndex` once pages are published.
     */
    absolutePageIndex?: number
  }

/**
 * A resource whose cfi cannot be read, such as a stored string that is not a
 * cfi. It is located nowhere.
 */
type UnreadableCfiResource = CfiLocatableResource & {
  node: null
  itemIndex?: undefined
  isCfiRange?: undefined
  startOffset?: undefined
  range?: undefined
  itemPageIndex?: undefined
  absolutePageIndex?: undefined
}

export type ConsolidatedResource = LocatedCfiResource | UnreadableCfiResource

/** A spine item is located at its start. */
const getLocatableResourceCfi = (
  book: ReaderBook,
  resource: LocatableResource,
) => {
  if ("cfi" in resource) return resource.cfi

  const item = book.spineItemsManager.get(resource)

  if (!item) {
    throw new Error(`Spine item not found`)
  }

  return book.cfi.generateRootCfi(item.item)
}

type CfiToLocate = {
  cfi: string
  parsedCfi: ProseParsedCfi | undefined
  spineItem: SpineItem | undefined
}

/**
 * A page of fixed layout that fits on screen is the only page of its item, and
 * a cfi naming only its item is at the item's start. Any other cfi is on the
 * page of its node, measured in the item's document. A pending layout that can
 * change the item may lay that document out again, so the node has a page only
 * while the published pages describe the item as its latest layout lays it out.
 */
const getItemPageIndex = ({
  book,
  spineItem,
  isRootCfi,
  node,
  offset,
  spatial,
}: {
  book: ReaderBook
  spineItem: SpineItem
  isRootCfi: boolean
  node: Node | null
} & Omit<NodePosition, "node">) => {
  if (isRootCfi || isFixedPageThatFitsOnScreen(spineItem)) return 0

  if (!node || !book.spine.isLayoutCurrentFor(spineItem)) return undefined

  return book.spine.locator.getSpineItemPageIndexFromNode(
    { node, offset, spatial },
    spineItem,
  )
}

const readCfi = (
  { cfi, parsedCfi, spineItem }: CfiToLocate,
  book: ReaderBook,
): ConsolidatedResource => {
  if (!parsedCfi) return { cfi, node: null }

  const { itemIndex, isCfiRange } = parsedCfi

  if (!spineItem) return { cfi, itemIndex, isCfiRange, node: null }

  const {
    node = null,
    offset,
    spatial,
    range,
  } = spineItem.value.isReady ? book.cfi.resolveCfi(parsedCfi) : {}
  const itemPageIndex = getItemPageIndex({
    book,
    spineItem,
    isRootCfi: parsedCfi.isRootCfi,
    node,
    offset,
    spatial,
  })

  return {
    cfi,
    itemIndex,
    isCfiRange,
    node,
    startOffset: offset,
    range,
    itemPageIndex,
    absolutePageIndex:
      itemPageIndex === undefined
        ? undefined
        : book.spine.pages.fromSpineItemPageIndex(spineItem, itemPageIndex)
            ?.absolutePageIndex,
  }
}

/**
 * A located cfi, with what it was read on: the published pages, and the
 * document of its item while the item was ready. While both stay the same,
 * reading the cfi again gives the same values.
 */
type CfiReading = {
  meta: ConsolidatedResource
  publishedPages: PagesState
  document: Document | undefined
}

/** The document a cfi of the item resolves in: only a ready item gives one. */
const getReadableDocument = (spineItem: SpineItem | undefined) =>
  spineItem?.value.isReady ? spineItem.loadedDocument : undefined

type Options = {
  /**
   * does not load document if shallow
   */
  mode?: "shallow" | "load"
}

export class ResourcesLocator {
  /**
   * One consolidation per cfi of a book, shared by every resource located at
   * that cfi. It outlives its last subscriber until the next microtask: a list
   * located again synchronously, as a `switchMap` does when the list changes,
   * keeps the consolidations of the cfis it still holds. Two books can have
   * the same cfi, so each book has its own.
   */
  private consolidationsByBook = new WeakMap<
    ReaderBook,
    Map<string, Observable<ConsolidatedResource>>
  >()

  /**
   * The idle callback a consolidation first reads on, shared by every
   * consolidation that starts before it fires. One that starts while it fires,
   * from a subscriber of another one's first reading, gets it too.
   */
  private readonly nextIdle$ = idle().pipe(
    share({ connector: () => new ReplaySubject(1) }),
  )

  /**
   * Emits on an idle callback after anything that can move a located
   * resource: published pages, or a loaded item that starts to unload. A cfi
   * of an item that unloads loses its page without waiting for the pages its
   * unload leads to. An item becomes ready only as a layout lays it out, and
   * the pages of that layout are published after. Every consolidation runs on
   * this one callback, which lets a list emit once for it.
   */
  private readonly relocation$: Observable<unknown>

  constructor(private reader: Reader) {
    this.relocation$ = reader.book$.pipe(
      switchMap(({ spine }) =>
        merge(
          spine.layout$,
          spine.spineItemsObserver.itemLoadStatusChange$.pipe(
            filter(({ previousLoadStatus }) => previousLoadStatus === "loaded"),
          ),
        ),
      ),
      debounceTime(10),
      switchMap(() => idle()),
      share(),
    )
  }

  private getConsolidationsOf(book: ReaderBook) {
    const existingConsolidations = this.consolidationsByBook.get(book)

    if (existingConsolidations) return existingConsolidations

    const consolidations = new Map<string, Observable<ConsolidatedResource>>()

    this.consolidationsByBook.set(book, consolidations)

    return consolidations
  }

  private getOrCreateConsolidation = (
    cfiToLocate: CfiToLocate,
    book: ReaderBook,
  ) => {
    const { cfi, spineItem } = cfiToLocate
    const consolidationsByCfi = this.getConsolidationsOf(book)
    const existingConsolidation$ = consolidationsByCfi.get(cfi)

    if (existingConsolidation$) return existingConsolidation$

    /**
     * A reading stays while its pages and its item's document do. While a
     * pending layout can change the item, a cfi read on the published pages
     * keeps their values until the next ones are published.
     */
    const consolidation$ = merge(this.nextIdle$, this.relocation$).pipe(
      scan<unknown, CfiReading, undefined>((previous) => {
        const publishedPages = book.spine.pages.value
        const document = getReadableDocument(spineItem)

        if (
          previous?.publishedPages === publishedPages &&
          previous.document === document
        ) {
          return previous
        }

        return {
          meta: readCfi(cfiToLocate, book),
          publishedPages,
          document,
        }
      }, undefined),
      map(({ meta }) => meta),
      // A reading that stays emits nothing.
      distinctUntilChanged(),
      finalize(() => consolidationsByCfi.delete(cfi)),
      share({
        connector: () => new ReplaySubject(1),
        resetOnRefCountZero: () => timer(0, asapScheduler),
      }),
    )

    consolidationsByCfi.set(cfi, consolidation$)

    return consolidation$
  }

  /**
   * Locates a resource in the book the reader shows, once it shows one, and
   * completes when the reader shows another book: a resource belongs to one
   * book.
   */
  private locate = <T extends LocatableResource>(
    resource: T,
    options: Options,
  ): Observable<{ resource: T; meta: ConsolidatedResource }> =>
    this.reader.book$.pipe(
      take(1),
      switchMap((book) =>
        this.locateInBook(book, resource, options).pipe(
          takeUntil(
            this.reader.book$.pipe(filter((nextBook) => nextBook !== book)),
          ),
        ),
      ),
      takeUntil(this.reader.$.destroy$),
    )

  private locateInBook = <T extends LocatableResource>(
    book: ReaderBook,
    resource: T,
    options: Options,
  ): Observable<{ resource: T; meta: ConsolidatedResource }> => {
    const cfi = getLocatableResourceCfi(book, resource)
    const parsedCfi = book.cfi.parseCfi(cfi)
    const item = book.spineItemsManager.get(parsedCfi?.itemIndex)
    const cfiToLocate: CfiToLocate = { cfi, parsedCfi, spineItem: item }

    return defer(() => {
      const isReflowable = item?.renditionLayout === `reflowable`

      /**
       * Only a reflowable item is kept loaded: a pre-paginated item gives its
       * page indexes without being loaded.
       */
      const release =
        options.mode === "shallow" || !isReflowable || !item
          ? () => {}
          : this.reader.keepSpineItemLoaded(item)

      return this.getOrCreateConsolidation(cfiToLocate, book).pipe(
        map((meta) => ({ resource, meta })),
        finalize(() => {
          /**
           * Make sure we wait a bit so if the user re-locate right after
           * we don't have a flicker of unload/load. It helps stabilize
           * resubscribing.
           */
          setTimeout(() => {
            release()
          }, 1000)
        }),
      )
    })
  }

  locateResource<T extends LocatableResource>(
    resource: T,
    options?: Options,
  ): Observable<{ resource: T; meta: ConsolidatedResource }>
  locateResource<T extends LocatableResource>(
    resource: T[],
    options?: Options,
  ): Observable<{ resource: T; meta: ConsolidatedResource }[]>
  locateResource<T extends LocatableResource>(
    resource: T | T[],
    options?: Options,
  ):
    | Observable<{ resource: T; meta: ConsolidatedResource }>
    | Observable<{ resource: T; meta: ConsolidatedResource }[]> {
    if (Array.isArray(resource)) {
      return combineLatest(
        resource.map((item) => this.locate(item, options ?? {})),
      ).pipe(
        /**
         * `combineLatest` emits once for each consolidation that reads, and
         * they read on the same callback: this makes one emission of them.
         */
        debounceTime(0, asapScheduler),
        defaultIfEmpty([]),
        takeUntil(this.reader.$.destroy$),
      )
    }

    return this.locate(resource, options ?? {})
  }
}
