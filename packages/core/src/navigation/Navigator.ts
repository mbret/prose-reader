import { isShallowEqual } from "@prose-reader/shared"
import {
  combineLatest,
  distinctUntilChanged,
  map,
  Subject,
  share,
  shareReplay,
  tap,
} from "rxjs"
import type { BookContext } from "../book/BookContext.ts"
import type { CfiManager } from "../cfi/index.ts"
import type { Context } from "../context/Context.ts"
import type { HookManager } from "../hooks/HookManager.ts"
import { Report } from "../report.ts"
import type { ReaderSettingsManager } from "../settings/ReaderSettingsManager.ts"
import type { Spine } from "../spine/Spine.ts"
import type { SpineItemsManager } from "../spine/SpineItemsManager.ts"
import type { Viewport } from "../viewport/Viewport.ts"
import { ControlledNavigationController } from "./controllers/ControlledNavigationController.ts"
import { ScrollNavigationController } from "./controllers/ScrollNavigationController.ts"
import { InternalNavigator } from "./InternalNavigator.ts"
import { Locker } from "./Locker.ts"
import { createNavigationResolver } from "./resolvers/NavigationResolver.ts"
import type {
  NavigationModeController,
  NavigationTarget,
  UserNavigationEntry,
  ViewportActivity,
} from "./types.ts"

export const createNavigator = ({
  spineItemsManager,
  context,
  bookContext,
  hookManager,
  spine,
  settings,
  viewport,
  cfi,
  target,
}: {
  cfi: CfiManager
  spineItemsManager: SpineItemsManager
  context: Context
  bookContext: BookContext
  hookManager: HookManager
  spine: Spine
  settings: ReaderSettingsManager
  viewport: Viewport
  /** Where the reader opens, the start of the book when omitted. */
  target?: NavigationTarget
}) => {
  const userExplicitNavigationSubject = new Subject<UserNavigationEntry>()
  const userNavigation$ = userExplicitNavigationSubject.asObservable()
  const navigationLock = new Locker()
  const cfiManager = cfi
  const navigationResolver = createNavigationResolver({
    cfi: cfiManager,
    bookContext,
    settings,
    spineItemsManager,
    locator: spine.locator,
    spine,
  })

  const controlledNavigationController = new ControlledNavigationController(
    settings,
    hookManager,
    context,
    spine,
    viewport,
  )

  const scrollNavigationController = new ScrollNavigationController(
    viewport,
    settings,
    hookManager,
    spine,
    context,
  )

  const navigationModeControllers: NavigationModeController[] = [
    scrollNavigationController,
    controlledNavigationController,
  ]

  const getActiveNavigationModeController = () =>
    navigationModeControllers.find((controller) => controller.isActive()) ??
    controlledNavigationController

  /**
   * Emits once the rendering layer of the active controller has its box and
   * the other one has none. Both switch in the same task, ahead of the
   * emission: when the page turn mode changes, and when an element is created
   * or set up at mount.
   */
  const navigationModeRenderingLayerSwitch$ = combineLatest([
    settings.watch([`computedPageTurnMode`]),
    scrollNavigationController.watch(`element`),
    controlledNavigationController.element$,
  ]).pipe(
    tap(() => {
      navigationModeControllers.forEach((controller) => {
        controller.syncRenderingLayerDisplay()
      })
    }),
    share(),
  )

  // The layers switch whether or not anything listens.
  const navigationModeRenderingLayerSwitchSubscription =
    navigationModeRenderingLayerSwitch$.subscribe()

  const internalNavigator = new InternalNavigator(
    settings,
    bookContext,
    userNavigation$,
    getActiveNavigationModeController,
    navigationModeRenderingLayerSwitch$,
    navigationResolver,
    spine,
    viewport,
    cfiManager,
    navigationLock.isLocked$,
    target,
  )

  const navigationState$ = combineLatest([
    // The only controller that takes time to navigate: a scroll is instant.
    controlledNavigationController.isNavigating$,
    navigationLock.isLocked$,
    internalNavigator.locker.isLocked$,
  ]).pipe(
    map((states) => (states.some((isLocked) => isLocked) ? `busy` : `free`)),
    distinctUntilChanged(),
    shareReplay(1),
  )

  /**
   * The user's scrolling holds the lock, as a pan or the app does. The latest
   * navigation tells it apart: the scroll makes one at each move.
   */
  const viewportActivity$ = combineLatest([
    navigationState$,
    internalNavigator.navigationSubject,
  ]).pipe(
    map(([navigationState, navigation]): ViewportActivity => {
      if (navigationState === `free`) return { type: `none` }

      const isScrolledByUser =
        navigation.type === `scroll` && navigation.awaitsLockRelease
      const spineItemAtTopOfScreen = isScrolledByUser
        ? spineItemsManager.get(navigation.spineItem)
        : undefined

      if (!spineItemAtTopOfScreen) return { type: `other` }

      const isReadFromItsEnd =
        navigation.directionFromLastNavigation === `backward`

      return {
        type: `userScroll`,
        firstSpineItemFreeToResize: isReadFromItsEnd
          ? spineItemAtTopOfScreen.index + 1
          : spineItemAtTopOfScreen.index,
      }
    }),
    distinctUntilChanged(isShallowEqual),
  )

  /**
   * Resolved viewport position, deduped on shallow equality. Re-emits only
   * when the position effectively changes — collapses the
   * per-`navigate(...)` re-emissions that `navigation$` produces.
   */
  const position$ = internalNavigator.navigation$.pipe(
    map(({ position }) => position),
    distinctUntilChanged(isShallowEqual),
    shareReplay(1),
  )

  const navigate = (to: UserNavigationEntry) => {
    Report.info("User navigation", to)

    userExplicitNavigationSubject.next(to)
  }

  const destroy = () => {
    navigationModeRenderingLayerSwitchSubscription.unsubscribe()
    navigationModeControllers.forEach((controller) => {
      controller.destroy()
    })
    internalNavigator.destroy()
  }

  return {
    destroy,
    getNavigation: () => internalNavigator.navigation,
    internalNavigator,
    scrollNavigationController,
    controlledNavigationController,
    navigationState$,
    viewportActivity$,
    navigate,
    /** Holds the navigation for a pan, and returns its release. */
    lock: () => navigationLock.lock(),
    /** Whether a `lock()` is held. */
    isLocked$: navigationLock.isLocked$,
    navigationResolver: navigationResolver,
    /** Every navigation as it happens, restorations included. */
    navigation$: internalNavigator.navigation$,
    /**
     * Each request made through `navigate()` whose target names a place in
     * the book, once the reader has handled it. Completes when the reader is
     * destroyed.
     */
    navigationRequest$: internalNavigator.navigationRequest$,
    /**
     * The latest navigation, and whether it holds on the current layout:
     * whether its position and the pages agree. Completes when the reader is
     * destroyed.
     */
    navigationAgainstCurrentLayout$:
      internalNavigator.navigationAgainstCurrentLayout$,
    position$,
    /** Where the reader is in the book: the cfi to save and reopen at. */
    readingPosition$: internalNavigator.readingPosition$,
  }
}

export type Navigator = ReturnType<typeof createNavigator>
