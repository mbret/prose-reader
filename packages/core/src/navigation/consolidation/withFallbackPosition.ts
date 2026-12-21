import { map, type Observable } from "rxjs"
import type { ReaderSettingsManager } from "../../settings/ReaderSettingsManager.ts"
import type { Spine } from "../../spine/Spine.ts"
import { UnboundSpinePosition } from "../../spine/types.ts"
import type { NavigationResolver } from "../resolvers/NavigationResolver.ts"
import type {
  InternalNavigationEntry,
  InternalNavigationInput,
  NavigationVisibleArea,
} from "../types.ts"

export const withFallbackPosition =
  ({
    navigationResolver,
    settings,
    spine,
    getNavigationVisibleArea,
  }: {
    navigationResolver: NavigationResolver
    settings: ReaderSettingsManager
    spine: Spine
    getNavigationVisibleArea: () => NavigationVisibleArea
  }) =>
  <
    Navigation extends {
      navigation: InternalNavigationInput
      previousNavigation: InternalNavigationEntry
    },
  >(
    stream: Observable<Navigation>,
  ): Observable<
    Omit<Navigation, "navigation"> & {
      navigation: InternalNavigationEntry
    }
  > => {
    return stream.pipe(
      map(({ navigation, ...rest }) => {
        const spineItem = spine.spineItemsManager.get(navigation.spineItem)

        if (navigation.position) {
          /**
           * A book that scrolls ends its scroll with its last line at the
           * bottom of what a zoom leaves in view: the position is where the
           * scroll can take it.
           */
          if (settings.values.computedPageTurnMode === "scrollable") {
            return {
              navigation: {
                ...navigation,
                position: navigationResolver.clampPositionInSpine(
                  navigation.position,
                  getNavigationVisibleArea(),
                ),
              },
              ...rest,
            }
          }

          /**
           * We have been given position, we just make sure to prevent navigation
           * in outer edges. Controlled mode clamps against the viewport the
           * items were laid out for, page-aligned and without zoom: pages are
           * atomic and navigation targets must stay reachable independently of
           * zoom.
           */
          return {
            navigation: {
              ...navigation,
              position: navigationResolver.clampPositionInSpine(
                navigation.position,
                spine.layoutInputs.viewportSize,
              ),
            },
            ...rest,
          }
        }

        if (!spineItem)
          return {
            navigation: {
              ...navigation,
              position: rest.previousNavigation.position,
            },
            ...rest,
          }

        /**
         * Fallback.
         *
         * We get the most appropriate navigation for spine item.
         */
        const position =
          navigationResolver.getNavigationForSpineIndexOrId(spineItem)

        /**
         * We try to maintain x axis for scrollable mode.
         */
        const adjustedPosition =
          settings.values.computedPageTurnMode === "scrollable"
            ? new UnboundSpinePosition({
                x: position.x + rest.previousNavigation.position.x,
                y: position.y,
              })
            : navigationResolver.clampPositionInSpine(
                position,
                spine.layoutInputs.viewportSize,
              )

        return {
          navigation: {
            ...navigation,
            position: adjustedPosition,
          },
          ...rest,
        }
      }),
    )
  }
