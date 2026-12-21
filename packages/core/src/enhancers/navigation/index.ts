import type { Manifest } from "@prose-reader/shared"
import { merge, takeUntil, tap } from "rxjs"
import type { Book } from "../../book/BookContext.ts"
import type {
  NavigationTarget,
  UserNavigationEntry,
} from "../../navigation/types.ts"
import { extendReader } from "../extendReader.ts"
import type { HtmlEnhancerOutput } from "../html/enhancer.ts"
import type {
  EnhancerOptions,
  EnhancerOutput,
  RootEnhancer,
} from "../types/enhancer.ts"
import { outOfSpineBoundary } from "./boundary.ts"
import { getUrlSelector } from "./getUrlSelector.ts"
import { handleLinksNavigation } from "./links.ts"
import { ManualNavigator } from "./navigators/manualNavigator.ts"
import { PanNavigator } from "./navigators/panNavigator.ts"
import { UserScrollNavigation } from "./navigators/UserScrollNavigation.ts"
import { navigationReport } from "./report.ts"
import { observeState } from "./state.ts"
import { throttleLock } from "./throttleLock.ts"
import type { NavigationEnhancerOutput, UrlNavigationTarget } from "./types.ts"

/** A url is translated into a selector, which finds its element once loaded. */
const toSelector = (
  { value }: UrlNavigationTarget,
  manifest: Manifest,
): NavigationTarget | undefined => {
  const selector = getUrlSelector(value, manifest)

  if (!selector) {
    navigationReport.warn(`Ignore navigation to ${value}, outside the book`)
  }

  return selector
}

export const navigationEnhancer =
  <
    InheritOptions extends EnhancerOptions<RootEnhancer>,
    InheritOutput extends EnhancerOutput<RootEnhancer> & HtmlEnhancerOutput,
  >(
    next: (options: InheritOptions) => InheritOutput,
  ) =>
  (options: InheritOptions): InheritOutput & NavigationEnhancerOutput => {
    const reader = next(options)
    const state$ = observeState(reader)
    const outOfSpineBoundary$ = outOfSpineBoundary(reader)
    const manualNavigator = new ManualNavigator(reader)
    const panNavigator = new PanNavigator(reader)
    const userScrollNavigation = new UserScrollNavigation(reader)

    const navigateOnUserScroll$ = userScrollNavigation.navigation$.pipe(
      tap((navigation) => {
        reader.navigation.navigate(navigation)
      }),
    )

    /**
     * Core's targets, and urls, which it does not know: a url is translated
     * into a selector, which finds its element once its document is
     * loaded.
     */
    const navigate = (
      to: UserNavigationEntry<NavigationTarget | UrlNavigationTarget>,
    ) => {
      const { target } = to

      if (target.type !== "url")
        return reader.navigation.navigate({ ...to, target })

      const { book } = reader
      const selector = book && toSelector(target, book.manifest)

      if (selector) reader.navigation.navigate({ ...to, target: selector })
    }

    const goToUrl = (url: string | URL) =>
      navigate({ target: { type: "url", value: url }, animation: false })

    merge(handleLinksNavigation(reader, goToUrl), navigateOnUserScroll$)
      .pipe(takeUntil(reader.$.destroy$))
      .subscribe()

    const destroy = () => {
      panNavigator.destroy()
      userScrollNavigation.destroy()
      reader.destroy()
    }

    const throttleLockOfReader: NavigationEnhancerOutput["navigation"]["throttleLock"] =
      ({ duration, trigger }) =>
        trigger.pipe(throttleLock({ duration, reader }))

    return extendReader(reader, {
      load: (
        book: Book,
        {
          target,
          ...options
        }: Parameters<NavigationEnhancerOutput["load"]>[1] = {},
      ) =>
        // Passes on the options it does not read.
        reader.load(book, {
          ...options,
          target:
            target?.type === "url" ? toSelector(target, book.manifest) : target,
        }),
      destroy,
      navigation: {
        ...reader.navigation,
        navigate,
        goToUrl,
        state$,
        outOfSpineBoundary$,
        throttleLock: throttleLockOfReader,
        panNavigator,
        turnBottom: manualNavigator.turnBottom.bind(manualNavigator),
        turnTop: manualNavigator.turnTop.bind(manualNavigator),
        turnLeftOrTop: manualNavigator.turnLeftOrTop.bind(manualNavigator),
        turnRightOrBottom:
          manualNavigator.turnRightOrBottom.bind(manualNavigator),
        turnLeft: manualNavigator.turnLeft.bind(manualNavigator),
        turnRight: manualNavigator.turnRight.bind(manualNavigator),
        goToCfi: manualNavigator.goToCfi.bind(manualNavigator),
        goToSpineItem: manualNavigator.goToSpineItem.bind(manualNavigator),
        goToNextSpineItem:
          manualNavigator.goToNextSpineItem.bind(manualNavigator),
        goToPreviousSpineItem:
          manualNavigator.goToPreviousSpineItem.bind(manualNavigator),
        goToLeftOrTopSpineItem:
          manualNavigator.goToLeftOrTopSpineItem.bind(manualNavigator),
        goToRightOrBottomSpineItem:
          manualNavigator.goToRightOrBottomSpineItem.bind(manualNavigator),
        goToTopSpineItem:
          manualNavigator.goToTopSpineItem.bind(manualNavigator),
        goToBottomSpineItem:
          manualNavigator.goToBottomSpineItem.bind(manualNavigator),
        goToLeftSpineItem:
          manualNavigator.goToLeftSpineItem.bind(manualNavigator),
        goToRightSpineItem:
          manualNavigator.goToRightSpineItem.bind(manualNavigator),
        goToPageOfSpineItem:
          manualNavigator.goToPageOfSpineItem.bind(manualNavigator),
        goToAbsolutePageIndex:
          manualNavigator.goToAbsolutePageIndex.bind(manualNavigator),
      },
    })
  }
