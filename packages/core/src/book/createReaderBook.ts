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
 * pagination and the cfis that address them. The reader builds them once for
 * its book and destroys them with `destroy()`. The parts the reader keeps
 * whatever the book, such as its settings, its viewport and its hooks, are
 * given to it.
 */
export const createReaderBook = ({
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

  // The spine items, built before the navigator, wait on its viewport state.
  const viewportStateRelay = navigator.navigationState$.subscribe(
    bookContext.bridgeEvent.viewportStateSubject,
  )

  const destroy = () => {
    viewportStateRelay.unsubscribe()
    spineItemsLoader.destroy()
    spineItemsManager.destroy()
    paginationController.destroy()
    pagination.destroy()
    navigator.destroy()
    spine.destroy()
  }

  return {
    spineItemsManager,
    cfi,
    pagination,
    spine,
    navigator,
    spineItemsLoader,
    destroy,
  }
}

export type ReaderBook = ReturnType<typeof createReaderBook>

/**
 * The book the reader shows, undefined while it shows none. It emits the
 * current one as soon as you subscribe, then each new one, and completes when
 * the reader is destroyed.
 */
export type CurrentReaderBook = Observable<ReaderBook | undefined> & {
  readonly value: ReaderBook | undefined
}
