import { distinctUntilChanged, map, switchMap, withLatestFrom } from "rxjs"
import type { Reader } from "../../reader.ts"
import { isShallowEqual } from "../../utils/objects.ts"

export type State = ReturnType<typeof observeState>

/**
 * Which spine-item navigations have somewhere to go from what is visible.
 *
 * Reading direction is resolved with `reader.book.isRTL`, the same value the
 * spine-item navigators use, so the two agree on which way left and right go
 * (a manifest without a direction reads as ltr for both).
 */
export const observeState = (reader: Reader) =>
  reader.book$.pipe(
    switchMap(({ manifest, isRTL }) =>
      reader.pagination.state$.pipe(
        withLatestFrom(reader.settings.values$),
        map(([{ begin, end }, { computedPageTurnDirection }]) => {
          const lastSpineItemIndex = Math.max(manifest.spineItems.length - 1, 0)
          const hasPreviousSpineItem = begin.spineItemIndex !== 0
          const hasNextSpineItem = end.spineItemIndex !== lastSpineItemIndex
          const isVertical = computedPageTurnDirection === "vertical"

          return {
            canGoTopSpineItem: isVertical && hasPreviousSpineItem,
            canGoBottomSpineItem: isVertical && hasNextSpineItem,
            canGoLeftSpineItem:
              !isVertical && (isRTL ? hasNextSpineItem : hasPreviousSpineItem),
            canGoRightSpineItem:
              !isVertical && (isRTL ? hasPreviousSpineItem : hasNextSpineItem),
          }
        }),
      ),
    ),
    distinctUntilChanged(isShallowEqual),
  )
