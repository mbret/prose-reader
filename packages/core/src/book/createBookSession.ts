import type { Observable } from "rxjs"
import { CfiManager } from "../cfi/index.ts"
import type { Context } from "../context/Context.ts"
import type { HookManager } from "../hooks/HookManager.ts"
import { createNavigator } from "../navigation/Navigator.ts"
import type { NavigationTarget } from "../navigation/types.ts"
import { Pagination } from "../pagination/Pagination.ts"
import { PaginationController } from "../pagination/PaginationController.ts"
import type { ReaderSettingsManager } from "../settings/ReaderSettingsManager.ts"
import { SpineItemsLoader } from "../spine/loader/SpineItemsLoader.ts"
import { Spine } from "../spine/Spine.ts"
import { SpineItemsManager } from "../spine/SpineItemsManager.ts"
import type { Viewport } from "../viewport/Viewport.ts"
import type { BookContext } from "./BookContext.ts"

/**
 * Builds the parts of a reader that belong to the book it shows: its spine
 * items, their layout and loading, the navigation through them, the
 * pagination and the cfis that address them. The reader builds them for its
 * book and `destroy()` destroys them all. The parts the reader keeps whatever
 * the book, such as its settings, its viewport, its hooks and the book
 * context they read, are given to it.
 */
export const createBookSession = ({
  context,
  bookContext,
  settings,
  hookManager,
  viewport,
  target,
}: {
  context: Context
  bookContext: BookContext
  settings: ReaderSettingsManager
  hookManager: HookManager
  viewport: Viewport
  /** Where the reader opens the book, its start when omitted. */
  target?: NavigationTarget
}) => {
  const spineItemsManager = new SpineItemsManager(
    context,
    bookContext,
    settings,
    hookManager,
    viewport,
  )
  const cfi = new CfiManager(hookManager, spineItemsManager)
  const pagination = new Pagination()
  const spine = new Spine(
    context,
    bookContext,
    spineItemsManager,
    settings,
    viewport,
  )
  const navigator = createNavigator({
    cfi,
    context,
    bookContext,
    spineItemsManager,
    hookManager,
    spine,
    settings,
    viewport,
    target,
  })
  const spineItemsLoader = new SpineItemsLoader(
    context,
    bookContext,
    spineItemsManager,
    spine,
    settings,
    viewport,
    navigator.navigationAgainstCurrentLayout$,
  )
  const paginationController = new PaginationController(
    bookContext,
    pagination,
    spine,
    navigator.navigationAgainstCurrentLayout$,
    navigator.isLocked$,
    cfi,
  )

  // The spine and its items, built before the navigator, wait on it.
  const viewportActivityRelay = navigator.viewportActivity$.subscribe(
    bookContext.bridgeEvent.viewportActivitySubject,
  )

  const destroy = () => {
    viewportActivityRelay.unsubscribe()
    spineItemsLoader.destroy()
    spineItemsManager.destroy()
    paginationController.destroy()
    pagination.destroy()
    navigator.destroy()
    spine.destroy()
  }

  return {
    /** What `reader.book` shows of the book. */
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
    pagination,
    spineItemsLoader,
    destroy,
  }
}

export type BookSession = ReturnType<typeof createBookSession>

/**
 * The book the reader shows, with its manifest, its spine and its items, its
 * navigator and its cfis.
 */
export type ReaderBook = BookSession["book"]

/**
 * The session of the book the reader shows, undefined while it shows none. It
 * emits the current one as soon as you subscribe, then each new one, and
 * completes when the reader is destroyed.
 */
export type CurrentBookSession = Observable<BookSession | undefined> & {
  readonly value: BookSession | undefined
}
