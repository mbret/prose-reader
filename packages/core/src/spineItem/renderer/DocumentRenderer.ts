import type { Manifest } from "@prose-reader/shared"
import {
  catchError,
  concat,
  defer,
  distinctUntilChanged,
  EMPTY,
  endWith,
  finalize,
  first,
  ignoreElements,
  map,
  mergeMap,
  type Observable,
  of,
  Subject,
  switchMap,
  takeUntil,
} from "rxjs"
import type { BookContext } from "../../book/BookContext.ts"
import type { Context } from "../../context/Context.ts"
import type { HookManager } from "../../hooks/HookManager.ts"
import { Report, reportRecoveredError } from "../../report.ts"
import type { ReaderSettingsManager } from "../../settings/ReaderSettingsManager.ts"
import type { LayoutInputs } from "../../spine/LayoutInputs.ts"
import { getFrameViewportInfo } from "../../utils/frames.ts"
import { ReactiveEntity } from "../../utils/ReactiveEntity.ts"
import { waitForSwitch } from "../../utils/rxjs.ts"
import type { Viewport } from "../../viewport/Viewport.ts"
import type { ResourceHandler } from "../resources/ResourceHandler.ts"

export type DocumentRendererParams = {
  context: Context
  bookContext: BookContext
  settings: ReaderSettingsManager
  hookManager: HookManager
  item: Manifest[`spineItems`][number]
  containerElement: HTMLElement
  resourcesHandler: ResourceHandler
  viewport: Viewport
}

/** What `onLayout` gets. */
export type DocumentRendererLayoutParams = {
  /**
   * What the layout lays the book out for, such as the page size and the
   * settings. Lay the document out for these, not for the values the
   * viewport or the settings have when `onLayout` runs.
   */
  layoutInputs: LayoutInputs
  /** The number of pages the item takes at least. */
  minPageSpread: number
  /** Where the layout puts a blank page next to the item, in a spread. */
  blankPagePosition: `before` | `after` | `none`
  /** The side of the spread the item starts on, or `none` without spreads. */
  spreadPosition: `none` | `left` | `right`
  /** The width the layout gives the item at least, in pixels. */
  minimumWidth: number
}

/**
 * Where the load of a document stands:
 *
 * - `idle`: nothing loaded, as at first and once released.
 * - `loading`: `load()` started a load.
 * - `loaded`: the document is there.
 * - `unloading`: `unload()` is releasing it; it is gone once `idle`.
 * - `error`: the load failed, with what it created released. `load()` does
 *   not retry it: it stays failed until `unload()`, which makes it `idle`.
 */
export type DocumentLoadStatus =
  `idle` | `loading` | `loaded` | `unloading` | `error`

/**
 * The load of a document: where it stands, and why it failed when it did.
 * A `loadError` goes only with `error`, whose status holds it.
 */
export type DocumentLoad =
  | { loadStatus: `error`; loadError: unknown }
  | { loadStatus: Exclude<DocumentLoadStatus, `error`>; loadError: undefined }

type DocumentRendererState = DocumentLoad & {
  documentContainer: HTMLElement | undefined
}

export abstract class DocumentRenderer extends ReactiveEntity<DocumentRendererState> {
  static readonly DOCUMENT_CONTAINER_CLASS_NAME =
    `prose-reader-document-container`
  /**
   * Every `load()` and `unload()`, in the order they are asked for, until
   * `destroy()` ends them.
   */
  private documentRequestSubject = new Subject<`load` | `unload`>()

  protected viewport: Viewport
  protected context: Context
  protected bookContext: BookContext
  protected settings: ReaderSettingsManager
  protected hookManager: HookManager
  protected item: Manifest[`spineItems`][number]
  protected containerElement: HTMLElement
  protected resourcesHandler: ResourceHandler

  constructor(params: DocumentRendererParams) {
    super({
      loadStatus: `idle`,
      loadError: undefined,
      documentContainer: undefined,
    })

    this.context = params.context
    this.bookContext = params.bookContext
    this.settings = params.settings
    this.hookManager = params.hookManager
    this.item = params.item
    this.containerElement = params.containerElement
    this.resourcesHandler = params.resourcesHandler
    this.viewport = params.viewport

    const createAndLoadDocument$ = defer(() => {
      this.setLoad({ loadStatus: `loading`, loadError: undefined })

      return this.onCreateDocument()
    }).pipe(
      first(),
      mergeMap((documentContainer) => {
        documentContainer.classList.add(
          DocumentRenderer.DOCUMENT_CONTAINER_CLASS_NAME,
        )
        this.mergeCompare({ documentContainer })

        this.hookManager.execute(`item.onDocumentCreated`, {
          itemId: this.item.id,
          documentContainer,
        })

        const loadDocument$ = this.onLoadDocument().pipe(endWith(null), first())

        return loadDocument$.pipe(
          /**
           * Once loaded, the item is laid out at the size of its document. So
           * the load ends once that moves nothing the user reads.
           */
          waitForSwitch(
            this.bookContext.bridgeEvent.isFreeToResize$(this.item.index),
          ),
          switchMap(() =>
            this.hookManager.fromExecuteAsync(
              `item.onDocumentLoad`,
              this.item.id,
              {
                itemId: this.item.id,
                documentContainer,
              },
            ),
          ),
        )
      }),
      map(() => {
        this.setLoad({ loadStatus: `loaded`, loadError: undefined })
      }),
      /**
       * A load that fails leaves the renderer in `error`, with what it
       * created released, and the lifecycle going on: an error ending it
       * would keep the renderer from ever loading again.
       */
      catchError((error) => {
        Report.error(`Error loading document`, error)
        this.releaseDocument()
        this.setLoad({ loadStatus: `error`, loadError: error })

        return EMPTY
      }),
    )

    /**
     * Releases the document once that does not compete with a page turn or a
     * pan. Without a document there is nothing to release: none was loaded, or
     * its failed load released it.
     */
    const unload$ = defer(() => {
      if (!this.holdsDocument) {
        this.setLoad({ loadStatus: `idle`, loadError: undefined })

        return EMPTY
      }

      this.setLoad({ loadStatus: `unloading`, loadError: undefined })

      return this.bookContext.bridgeEvent.isFreeToLoad$.pipe(
        first((isFreeToLoad) => isFreeToLoad),
        map(() => {
          this.releaseDocument()
          this.setLoad({ loadStatus: `idle`, loadError: undefined })
        }),
      )
    })

    /**
     * A renderer holds one document at a time: a load unloads what is held
     * first, so a load asked for while the document waits for its release
     * waits for that release, then creates a new one.
     */
    const load$ = concat(unload$, createAndLoadDocument$)

    /** Emits once `destroy()` has ended the requests. */
    const endOfRequests$ = this.documentRequestSubject.pipe(
      ignoreElements(),
      endWith(null),
    )

    const documentLifecycle$ = this.documentRequestSubject.pipe(
      /**
       * A request says whether the document should be there, so asking again
       * for what the latest request asked for changes nothing: a load while
       * the document is loading, loaded or failed to load, an unload while it
       * is released or waits to be.
       */
      distinctUntilChanged(),
      /**
       * A request replaces the one before it, which stops first: an unload
       * cancels a load in progress before its document is released.
       */
      switchMap((request) => (request === `load` ? load$ : unload$)),
      /**
       * Once the requests end, what runs for the last one stops as well: a
       * load in progress, or a release that waits.
       */
      takeUntil(endOfRequests$),
    )

    documentLifecycle$.subscribe()
  }

  /**
   * Whether what a load creates is held: from the start of the load until it
   * is released. A load that fails releases it at once.
   */
  private get holdsDocument() {
    const { loadStatus } = this.value

    return (
      loadStatus === `loading` ||
      loadStatus === `loaded` ||
      loadStatus === `unloading`
    )
  }

  /**
   * Every write of the load goes through here, the status with its error, so
   * one can never be left standing over the other.
   */
  private setLoad(load: DocumentLoad) {
    this.mergeCompare(load)
  }

  /**
   * Runs the unload hooks on the document container, when there is one, then
   * `onUnload`, then removes the document container from the dom and lets go
   * of it. Synchronous, so `destroy` can release a document before its caller
   * detaches the item. A step that throws is reported, and does not keep the
   * next one from running.
   */
  private releaseDocument() {
    const { documentContainer } = this.value

    if (documentContainer) {
      try {
        this.hookManager.execute(`item.onDocumentUnload`, {
          itemId: this.item.id,
          documentContainer,
        })
      } catch (error) {
        Report.error(`Error unloading document`, error)
      }
    }

    try {
      this.onUnload()
    } catch (error) {
      Report.error(`Error unloading document`, error)
    }

    documentContainer?.remove()
    this.mergeCompare({ documentContainer: undefined })
  }

  protected attach() {
    if (this.documentContainer) {
      this.containerElement.appendChild(this.documentContainer)
    }
  }

  /**
   * Asks for the document to be loaded. It is not loaded again while it is
   * loaded, loading, or its load failed: a failed load stays failed until
   * `unload()`. While the document waits for its release, the load waits for
   * that release, then loads a new document.
   */
  public load() {
    this.documentRequestSubject.next(`load`)
  }

  /**
   * Asks for the document to be released, once no page turns and no lock is
   * held, except by the user's scrolling. A load in progress is cancelled
   * first. A `load()` that comes before the release
   * does not keep the document: it loads a new one after the release. After
   * a failed load there is nothing left to release, and the renderer only
   * becomes idle.
   */
  public unload() {
    this.documentRequestSubject.next(`unload`)
  }

  /**
   * Automatically release on complete or error.
   */
  public renderHeadless(): Observable<
    { doc: Document; release: () => void } | undefined
  > {
    const releaseSubject = new Subject<void>()

    return defer(() => this.onRenderHeadless({ release: releaseSubject })).pipe(
      endWith(undefined),
      first(),
      map((doc) => {
        if (!doc) return undefined

        return {
          doc,
          release: () => {
            releaseSubject.next(undefined)
          },
        }
      }),
      finalize(() => {
        releaseSubject.complete()
      }),
      catchError((e) => {
        Report.error(e)

        return of(undefined)
      }),
    )
  }

  /**
   * Gives one size, or `undefined` when the renderer gives none. A renderer
   * that fails gives `undefined` too, and its error is reported: an item that
   * its renderer cannot lay out must not stop the layout of the spine.
   */
  public layout(params: DocumentRendererLayoutParams) {
    return defer(() => this.onLayout(params)).pipe(
      endWith(undefined),
      first(),
      catchError((error) => {
        reportRecoveredError(error)

        return of(undefined)
      }),
    )
  }

  public destroy() {
    if (this.isDestroyed) return

    /**
     * Ends the requests first: a load in progress, or a release waiting for
     * the viewport, stops, and a request made from here on changes nothing.
     */
    this.documentRequestSubject.complete()

    /**
     * Then releases what is held at once, rather than once the viewport is
     * free, so resources (eg: blob urls) are released deterministically: the
     * caller detaches the item right after, and the unload hooks still
     * observe the live document. The state has not completed yet, so what
     * observes it sees the document go. The spine is not laid out for it.
     */
    if (this.holdsDocument) this.releaseDocument()

    super.destroy()
  }

  abstract onRenderHeadless(params: {
    release: Observable<void>
  }): Observable<Document | undefined>

  /**
   * Release the resources of the document. Called once for each load, to
   * release what it created: when the document is unloaded, when its load
   * fails, or on `destroy`. A load still in progress is cancelled first, and
   * one cancelled before its document was created is released too, with
   * nothing to release.
   *
   * The document container is still the `documentContainer`, and still
   * attached if it was, while this runs. It is removed from the dom right
   * after, and on `destroy` the item as well, so this must be synchronous:
   * any deferred work would run against a torn-down document.
   */
  abstract onUnload(): void

  /**
   * This lifecycle lets you fetch your resource and create the document.
   * You can fill the layers with your document(s). You can also preload or
   * load any resources that you need as well.
   *
   * The element emitted holds the document: it is the `documentContainer`
   * until the document is released. A renderer holds one document at a time:
   * this is only called once the previous document, if any, has been
   * released.
   *
   * @important Do not attach anything to the dom yet.
   */
  abstract onCreateDocument(): Observable<HTMLElement>

  /**
   * This lifecycle lets you load whatever you need once the document is attached to
   * the dom. Some operations can only be done at this stage (eg: loading iframe).
   *
   * @important By the end of your stream, the layers should be attached to the dom,
   * with `attach()`.
   */
  abstract onLoadDocument(): Observable<unknown>

  abstract onLayout(
    params: DocumentRendererLayoutParams,
  ): Observable<{ width: number; height: number } | undefined>

  /**
   * Return the main document iframe.
   */
  abstract getDocumentFrame(): HTMLIFrameElement | undefined

  /**
   * The element holding the document, as `onCreateDocument` emitted it, from
   * its creation until it is released.
   */
  get documentContainer() {
    return this.value.documentContainer
  }

  /**
   * Whether what the renderer displays for the item may contain text. The
   * renderer knows it from the item, without a load. `false` says that there
   * is no text to read, as in an image or an audio track: a feature that
   * only reads the text of the book, such as a narration, then does not load
   * the item.
   */
  get mayContainText(): boolean {
    return true
  }

  /**
   * Whether a layout with these inputs flows the document down one column, as
   * wide as the page and as tall as its content, for the user to scroll
   * through. Otherwise the document is laid out in pages of the page size.
   */
  isLaidOutAsOneColumn(_layoutInputs: LayoutInputs): boolean {
    return false
  }

  get writingMode(): `vertical-rl` | `horizontal-tb` | undefined {
    return undefined
  }

  get readingDirection(): `rtl` | `ltr` | undefined {
    return undefined
  }

  get renditionLayout() {
    const itemRenditionLayout = this.item.renditionLayout

    if (itemRenditionLayout) return itemRenditionLayout

    const iframe = this.getDocumentFrame()

    if (iframe) {
      const { hasViewport } = getFrameViewportInfo(iframe)

      if (hasViewport) return "pre-paginated"
    }

    return this.bookContext.manifest.renditionLayout ?? "reflowable"
  }
}
