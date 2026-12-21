import {
  BehaviorSubject,
  distinctUntilChanged,
  filter,
  map,
  merge,
  type Observable,
  of,
  ReplaySubject,
  Subject,
  skip,
  switchMap,
  takeUntil,
  tap,
} from "rxjs"
import { type Book, BookContext } from "./book/BookContext.ts"
import {
  type BookSession,
  createBookSession,
  type ReaderBook,
} from "./book/createBookSession.ts"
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
import { createReaderPagination } from "./pagination/createReaderPagination.ts"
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
   * The document the reader creates all of its DOM in. Defaults to the ambient
   * `globalThis.document`. Provide a foreign document (eg: an iframe's
   * `contentDocument`) to render the reader inside it; the container passed to
   * `mount` must belong to this document.
   */
  ownerDocument?: Document
}

export type CreateReaderParameters = CreateReaderOptions

export type ReaderLoadOptions = {
  /**
   * Where the reader opens the book, its start when omitted. The reader goes
   * there once its items are first laid out, so its reading position never
   * passes through the start of the book on the way. A target naming nothing
   * in the book, such as a saved position gone stale or corrupted, opens it
   * at its start too.
   */
  target?: NavigationTarget
}

export type ContextSettings = Partial<CoreInputSettings>

export type ReaderInternal = ReturnType<typeof createReader>

type ReaderLayoutOptions = {
  immediate?: boolean
}

export const createReader = ({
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
  const bookContext$ = new BehaviorSubject<BookContext | undefined>(undefined)
  const settingsManager = new ReaderSettingsManager(inputSettings, bookContext$)
  const features = new Features(bookContext$, settingsManager)
  const viewport = new Viewport(context)
  const session$ = new BehaviorSubject<BookSession | undefined>(undefined)
  /** The book of each session, as soon as you subscribe, then each new one. */
  const book$: Observable<ReaderBook> = session$.pipe(
    filter(isDefined),
    map(({ book }) => book),
  )
  const navigation = createReaderNavigation(session$)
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
   * Shows a book. The reader builds what it needs to show it, and lays it out
   * at once when it is mounted. A book shown before is replaced: the reader
   * destroys what it built for it, and never fetches its resources again once
   * this returns. The reader never closes a book: whoever opened it closes it.
   */
  const load = (book: Book, { target }: ReaderLoadOptions = {}) => {
    const previousSession = session$.value
    const previousBookContext = bookContext$.value

    // The previous book stays the one shown while its parts are destroyed, so
    // that the hooks its items run as they unload still find them.
    previousSession?.destroy()
    // Shows no book until the next one is built: a layout that the settings
    // of the next book start has nothing to lay out.
    if (previousSession) session$.next(undefined)

    const bookContext = new BookContext(book)

    // The parts that outlive the book compute their values for it before the
    // parts of the book are built and read them.
    bookContext$.next(bookContext)
    previousBookContext?.destroy()
    session$.next(
      createBookSession({
        context,
        bookContext,
        settings: settingsManager,
        hookManager,
        viewport,
        target,
      }),
    )
    layout({ immediate: true })
  }

  /**
   * Attach the reader to the DOM. It renders the book once one is loaded,
   * before or after the mount.
   *
   * This is a one-shot operation, a reader renders into a single container.
   * Calling it a second time throws. If you need to move to another
   * container, destroy the reader and create a new one.
   */
  const mount = (containerElement: HTMLElement) => {
    if (context.value.rootElement) {
      throw new Error(
        `This reader is already mounted. A reader renders into a single container, destroy it and create a new reader instead.`,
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

      session$.value?.book.spine.layout(options)
    }),
    takeUntil(destroy$),
  )

  const subs = merge(layout$, layoutOnSettingsChange$).subscribe()

  /**
   * Free up resources, and dispose the whole reader.
   * You should call this method if you leave the reader.
   *
   * It is not possible to use any of the reader features once it
   * has been destroyed.
   */
  const destroy = () => {
    const containerElement = context.value.rootElement
    const bookContext = bookContext$.value

    // The stylesheet is only injected at mount, so only remove it if mounted.
    if (containerElement) {
      removeCSS(context.document, stylesId)
      unwrapContainer(containerElement)
    }

    subs.unsubscribe()
    session$.value?.destroy()
    session$.complete()
    settingsManager.destroy()
    bookContext$.complete()
    bookContext?.destroy()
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
    pagination: createReaderPagination(session$),
    settings: settingsManager as SettingsInterface<
      NonNullable<(typeof settingsManager)["inputSettings"]>,
      NonNullable<(typeof settingsManager)["outputSettings"]>
    >,
    renderHeadless: (spineItem: SpineItemReference) => {
      return (
        session$.value?.book.spineItemsManager
          .get(spineItem)
          ?.renderer.renderHeadless() ?? of(undefined)
      )
    },
    keepSpineItemLoaded: (spineItem: SpineItemReference) =>
      session$.value?.spineItemsLoader.keepLoaded(spineItem) ?? (() => {}),
    /**
     * The book the reader shows: its manifest, what follows from it, its
     * spine and its items, its navigator and the cfis of its content.
     * Undefined until `load()`.
     */
    get book(): ReaderBook | undefined {
      return session$.value?.book
    },
    /**
     * The book the reader shows, as soon as you subscribe once there is one,
     * then each new one. Completes when the reader is destroyed.
     */
    book$,
    load,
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
