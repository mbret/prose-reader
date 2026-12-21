import type { Manifest } from "@prose-reader/shared"
import {
  BehaviorSubject,
  distinctUntilChanged,
  filter,
  map,
  merge,
  type Observable,
  type ObservedValueOf,
  of,
  ReplaySubject,
  Subject,
  skip,
  switchMap,
  takeUntil,
  tap,
} from "rxjs"
import { BookContext, type GetResource } from "./book/BookContext.ts"
import { createReaderBook, type ReaderBook } from "./book/createReaderBook.ts"
import {
  HTML_ATTRIBUTE_DATA_READER_ID,
  HTML_PREFIX,
  HTML_STYLE_PREFIX,
} from "./constants.ts"
import { Context } from "./context/Context.ts"
import { Features } from "./features/Features.ts"
import { HookManager } from "./hooks/HookManager.ts"
import styles from "./index.scss?inline"
import { createReaderNavigation } from "./navigation/createReaderNavigation.ts"
import type { NavigationTarget } from "./navigation/types.ts"
import { assertReaderNotSpread, markReader } from "./readerMark.ts"
import { Report } from "./report.ts"
import { ReaderSettingsManager } from "./settings/ReaderSettingsManager.ts"
import type { SettingsInterface } from "./settings/SettingsInterface.ts"
import type { CoreInputSettings } from "./settings/types.ts"
import type { SpineItemReference } from "./spineItem/SpineItem.ts"
import { injectCSS, removeCSS, setAttributeIfChanged } from "./utils/dom.ts"
import { isDefined } from "./utils/isDefined.ts"
import { Viewport } from "./viewport/Viewport.ts"

export type CreateReaderOptions = Partial<CoreInputSettings> & {
  /**
   * The manifest of the book to read. A reader is tied to a single book,
   * create a new reader if you need to open another book.
   */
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
  /**
   * Where the reader opens, the start of the book when omitted. The reader
   * goes there once its items are first laid out, so its reading position
   * never passes through the start of the book on the way. A target naming
   * nothing in the book, such as a saved position gone stale or corrupted,
   * opens it at its start too.
   */
  target?: NavigationTarget
  /**
   * The document the reader creates all of its DOM in. Defaults to the ambient
   * `globalThis.document`. Provide a foreign document (eg: an iframe's
   * `contentDocument`) to render the reader inside it; the container passed to
   * `mount` must belong to this document.
   */
  ownerDocument?: Document
}

export type CreateReaderParameters = CreateReaderOptions

export type ContextSettings = Partial<CoreInputSettings>

export type ReaderInternal = ReturnType<typeof createReader>

type ReaderLayoutOptions = {
  immediate?: boolean
}

export const createReader = ({
  manifest,
  getResource,
  target,
  ownerDocument = globalThis.document,
  ...inputSettings
}: CreateReaderOptions) => {
  const id = crypto.randomUUID()
  // Keyed per-reader so mount/destroy are symmetric: each reader injects and
  // removes its own <style>. The stylesheet content is global (keyed on shared
  // classes/attributes) so coexisting readers get identical duplicates rather
  // than fighting over a single shared element.
  const stylesId = `${HTML_STYLE_PREFIX}-core-${id}`
  const layoutSubject = new Subject<ReaderLayoutOptions>()
  const destroy$ = new ReplaySubject<void>(1)
  const hookManager = new HookManager()
  const context = new Context(ownerDocument)
  const bookContext = new BookContext({ manifest, getResource })
  const bookContext$ = new BehaviorSubject<BookContext | undefined>(bookContext)
  const settingsManager = new ReaderSettingsManager(inputSettings, bookContext$)
  const features = new Features(bookContext$, settingsManager)
  const viewport = new Viewport(context, bookContext$, settingsManager)
  const book = createReaderBook({
    context,
    bookContext,
    settings: settingsManager,
    hookManager,
    viewport,
    target,
  })
  const book$ = new BehaviorSubject<ReaderBook | undefined>(book)
  const { spineItemsManager, cfi, pagination, spine, navigator } = book
  const navigation = createReaderNavigation(book$)
  /** The viewport state of the navigator of the book shown, `free` without one. */
  const viewportState$ = bookContext$.pipe(
    switchMap(
      (currentBookContext) =>
        currentBookContext?.bridgeEvent.viewportState$ ?? of(`free` as const),
    ),
  )

  const layout = (options: ReaderLayoutOptions = {}) => {
    layoutSubject.next(options)
  }

  /**
   * Attach the reader to the DOM and start rendering the book.
   *
   * This is a one-shot operation, a reader renders a single book into a
   * single container. Calling it a second time throws. If you need to open
   * another book or move to another container, destroy the reader and
   * create a new one.
   */
  const mount = (containerElement: HTMLElement) => {
    if (context.value.rootElement) {
      throw new Error(
        `This reader is already mounted. A reader renders a single book, destroy it and create a new reader instead.`,
      )
    }

    if (containerElement.ownerDocument !== context.document) {
      throw new Error(
        `The container element must belong to the reader's document. Pass \`ownerDocument\` to \`createReader\` when mounting into a foreign document (eg: an iframe's contentDocument).`,
      )
    }

    Report.log(`mount`, { containerElement })

    injectCSS(context.document, stylesId, styles)

    const element = wrapContainer(containerElement, id)

    context.update({
      rootElement: element,
    })

    layout({ immediate: true })
  }

  /**
   * The settings that change where the items go or how they are sized. One
   * update that changes several of them lays out once.
   */
  const layoutOnSettingsChange$ = settingsManager
    .watch([`spreadMode`, `computedPageTurnDirection`, `computedPageTurnMode`])
    .pipe(
      skip(1),
      tap(() => layout()),
    )

  const layout$ = layoutSubject.pipe(
    tap((options) => {
      // rootElement is only set at mount; skip layout until then.
      if (!context.value.rootElement) return

      spine.layout(options)
    }),
    takeUntil(destroy$),
  )

  const subs = merge(layout$, layoutOnSettingsChange$).subscribe()

  /**
   * Free up resources, and dispose the whole reader.
   * You should call this method if you leave the reader.
   *
   * It is not possible to use any of the reader features once it
   * has been destroyed. If you need to open a new book, create a new
   * reader.
   */
  const destroy = () => {
    const containerElement = context.value.rootElement

    // The stylesheet is only injected at mount, so only remove it if mounted.
    if (containerElement) {
      removeCSS(context.document, stylesId)
      unwrapContainer(containerElement)
    }

    subs.unsubscribe()
    book.destroy()
    book$.complete()
    settingsManager.destroy()
    bookContext$.complete()
    bookContext.destroy()
    context.destroy()
    features.destroy()
    destroy$.next()
    destroy$.complete()
    viewport.destroy()
  }

  return markReader({
    id,
    context,
    hookManager,
    navigation,
    layout,
    /**
     * Renders the reader into `containerElement`. Throws when an enhancer
     * built the reader it is called on with a spread: see `extendReader`.
     */
    mount(this: unknown, containerElement: HTMLElement) {
      // Called on the reader the app holds, which the last enhancer built.
      if (typeof this === `object` && this !== null) assertReaderNotSpread(this)

      mount(containerElement)
    },
    destroy,
    pagination: {
      get state() {
        return pagination.value
      },
      get state$(): Observable<ObservedValueOf<typeof pagination>> {
        return pagination
      },
    },
    settings: settingsManager as SettingsInterface<
      NonNullable<(typeof settingsManager)["inputSettings"]>,
      NonNullable<(typeof settingsManager)["outputSettings"]>
    >,
    renderHeadless: (spineItem: SpineItemReference) => {
      return (
        spineItemsManager.get(spineItem)?.renderer.renderHeadless() ??
        of(undefined)
      )
    },
    keepSpineItemLoaded: (spineItem: SpineItemReference) =>
      book.spineItemsLoader.keepLoaded(spineItem),
    /**
     * The book the reader shows: its manifest, what follows from it, its
     * spine and its items, and the cfis of its content.
     */
    book: {
      manifest: bookContext.manifest,
      /** The spine items of the book, one for each item of the manifest's spine. */
      spineItemsManager,
      /** The spine of the book: the layout of its items, one after the other. */
      spine,
      /**
       * The navigator of the book: its navigation modes and its resolver.
       * Navigate with `reader.navigation`, which follows the book shown.
       */
      navigator,
      /**
       * Parses, generates and resolves the cfis of the book. The `cfi.*`
       * hooks transform them.
       */
      cfi,
      /**
       * Whether the manifest's `readingDirection` is right to left. It only
       * matters when the pages go horizontally.
       */
      isRTL: bookContext.isRTL,
      /** Whether every spine item of the book is pre-paginated. */
      isFullyPrePaginated: bookContext.isFullyPrePaginated,
      /**
       * Whether the book can be shown in a spread at all. It cannot when its
       * `rendition:spread` is `none` or its `rendition:flow` is
       * `scrolled-continuous`, and the `spreadMode` setting then changes
       * nothing. Whether a spread is shown is the viewport's `isSpread`.
       */
      isSpreadAllowed: bookContext.isSpreadAllowed,
      /**
       * Whether the document the reader loaded last is written vertically.
       * Emits undefined until a document loads, then on each change.
       */
      hasVerticalWriting$: bookContext.watch("hasVerticalWriting"),
    },
    viewport,
    viewportState$,
    viewportFree$: viewportState$.pipe(filter((state) => state === `free`)),
    /**
     * Emits false until the reader is mounted, then true.
     *
     * Once mounted the reader is rendering the book. Using navigation API
     * and getting information about current content will have an effect.
     * It can typically be used to hide a loading indicator.
     */
    mounted$: context
      .watch(`rootElement`)
      .pipe(map(isDefined), distinctUntilChanged()),
    features,
    $: {
      /**
       * Emits once the reader is destroyed, then completes. A subscriber that
       * comes after the destroy receives that emission at once.
       */
      destroy$: destroy$.asObservable(),
    },
  })
}

const CONTAINER_CLASS = `${HTML_PREFIX}-reader`
const CONTAINER_ATTRIBUTE = `data-prose-reader-container`

// The container's base styles live in the injected stylesheet keyed on
// CONTAINER_CLASS rather than as inline styles, so unwrapContainer undoes
// everything wrapContainer writes. Anything else that writes on the container,
// an attribute, a style, an element or a listener, has to undo it on destroy
// too, or a reused container keeps it across mounts.
const wrapContainer = (containerElement: HTMLElement, id: string) => {
  containerElement.classList.add(CONTAINER_CLASS)
  setAttributeIfChanged(containerElement, HTML_ATTRIBUTE_DATA_READER_ID, id)
  setAttributeIfChanged(containerElement, CONTAINER_ATTRIBUTE, id)

  return containerElement
}

const unwrapContainer = (containerElement: HTMLElement) => {
  containerElement.classList.remove(CONTAINER_CLASS)
  containerElement.removeAttribute(HTML_ATTRIBUTE_DATA_READER_ID)
  containerElement.removeAttribute(CONTAINER_ATTRIBUTE)
}

type Reader = ReturnType<typeof createReader>

export type { Reader }
