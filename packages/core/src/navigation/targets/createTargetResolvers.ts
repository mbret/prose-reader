import type { Manifest } from "@prose-reader/shared"
import type { BookContext } from "../../book/BookContext.ts"
import type { CfiManager } from "../../cfi/index.ts"
import { getSpineItemProgression } from "../../pagination/progression.ts"
import { Report } from "../../report.ts"
import type { ReaderSettingsManager } from "../../settings/ReaderSettingsManager.ts"
import type { SpineLocator } from "../../spine/locator/SpineLocator.ts"
import type { SpineItemsManager } from "../../spine/SpineItemsManager.ts"
import type { NavigationResolver } from "../resolvers/NavigationResolver.ts"
import type { NavigationTargetValues, NavigationVisibleArea } from "../types.ts"
import { guessDirection } from "./guessDirection.ts"
import type { NavigationTargetResolvers } from "./types.ts"

const report = Report.namespace(`navigation/targets`)

/**
 * The cfi of the place a selector finds. A selector is the enhancer's or the
 * app's code: one bug must not stop navigation, so a selector that throws, or
 * that finds a place no cfi names, finds nothing.
 */
const tryFindCfi = ({
  find,
  document,
  spineItem,
  cfi,
}: {
  find: NavigationTargetValues["selector"]["find"]
  document: Document
  spineItem: Manifest["spineItems"][number]
  cfi: CfiManager
}) => {
  try {
    const found = find(document)

    return (
      found && cfi.generateCfiForSpineItemPage({ spineItem, pageNode: found })
    )
  } catch (error) {
    report.error(
      `A selector threw, or found a place no cfi names, and finds nothing`,
      error,
    )

    return undefined
  }
}

export const createTargetResolvers = ({
  navigationResolver,
  cfi,
  settings,
  spineItemsManager,
  spineLocator,
  bookContext,
  getNavigationVisibleArea,
}: {
  navigationResolver: NavigationResolver
  cfi: CfiManager
  settings: ReaderSettingsManager
  spineItemsManager: SpineItemsManager
  spineLocator: SpineLocator
  bookContext: BookContext
  getNavigationVisibleArea: () => NavigationVisibleArea
}): NavigationTargetResolvers => {
  const resolvers: NavigationTargetResolvers = {
    position: (requestedPosition, { previousNavigation }) => {
      const requestedVisibleArea = getNavigationVisibleArea()
      // Clamp the full viewport rectangle, not just the top-left point:
      // a point-only clamp lets the viewport spill past the end by
      // `~viewportSize` and the stored position diverges from where the
      // DOM scroll actually lands in scrollable mode.
      const position = navigationResolver.clampPositionInSpine(
        requestedPosition,
        requestedVisibleArea,
      )

      return {
        position,
        requestedPosition,
        requestedVisibleArea,
        directionFromLastNavigation: guessDirection({
          position,
          previousNavigation,
          settings,
          spineItemsManager,
          spineLocator,
        }),
        snapToPage: true,
        awaitsDocument: false,
      }
    },

    spineItem: (spineItem) => ({
      spineItem,
      directionFromLastNavigation: "forward",
      snapToPage: true,
      awaitsDocument: false,
    }),

    cfi: (value, context) => {
      const parsedCfi = cfi.parseCfi(value)
      const { node, offset, spatial, spineItem } = cfi.resolveCfi(parsedCfi)

      // Never reached: a navigation to a cfi naming nothing in the book is
      // ignored before it is resolved.
      if (!parsedCfi || !spineItem)
        return resolvers.position(context.previousNavigation.position, context)

      const namesOnlyItsItem = parsedCfi.isRootCfi

      return {
        spineItem: spineItem.index,
        position: navigationResolver.getNavigationForNode({
          spineItem,
          node,
          offset,
          spatial,
        }),
        /**
         * The place the cfi names, once the item's document shows it there,
         * as for any target naming a place in a document, at the item's start
         * until its page is laid out. A cfi naming only its item names no
         * place, and resolves to no node, nor does one whose path leads to
         * nothing in the document, or into an item without one: they are
         * anchored at the page they land on. Until the item is loaded the
         * navigation's anchor stands in, and restorations resolve the cfi
         * again.
         */
        anchor: node
          ? {
              cfi: value,
              percentageEstimateOfBook: getSpineItemProgression(
                bookContext.manifest,
                spineItem.index,
              ).start,
              state: "targetPlace",
              place: {
                parsedCfi,
                isPageElement: false,
                scrollDistancePastPlace: 0,
              },
            }
          : undefined,
        directionFromLastNavigation: "forward",
        snapToPage: false,
        awaitsDocument:
          !namesOnlyItsItem && spineItem.value.loadStatus !== "loaded",
      }
    },

    selector: ({ spineItem, find }, context) => {
      const item = spineItemsManager.get(spineItem)

      // Never reached: a navigation to a selector of an item the book does not
      // have is ignored before it is resolved.
      if (!item)
        return resolvers.position(context.previousNavigation.position, context)

      const loadedDocument = item.loadedDocument
      const foundCfi = loadedDocument
        ? tryFindCfi({
            find,
            document: loadedDocument,
            spineItem: item.item,
            cfi,
          })
        : undefined

      /**
       * Found, it is the cfi of what was found. Otherwise it is the item
       * start, which names no text. It awaits the item's document only while
       * the item loads: an item rendered without a document, such as audio,
       * never gets one, and its navigation is anchored at the page it lands
       * on instead of waiting for good.
       */
      return {
        ...resolvers.cfi(foundCfi ?? cfi.generateRootCfi(item.item), context),
        awaitsDocument: item.value.loadStatus !== "loaded",
      }
    },
  }

  return resolvers
}
