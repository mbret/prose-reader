import { first, map, type Observable, of, switchMap } from "rxjs"
import type { Spine } from "../../spine/Spine.ts"
import type {
  InternalNavigationEntry,
  InternalNavigationInput,
} from "../types.ts"

type Navigation = {
  navigation: InternalNavigationInput | InternalNavigationEntry
}

export const withSpineItemLayoutInfo =
  ({ spine }: { spine: Spine }) =>
  <N extends Navigation>(stream: Observable<N>): Observable<N> => {
    return stream.pipe(
      switchMap(({ navigation, ...rest }) => {
        const spineItemDimensions = spine.getSpineItemSpineLayoutInfo(
          navigation.spineItem,
        )
        const spineItem = spine.spineItemsManager.get(navigation.spineItem)

        return (spineItem?.isReady$ ?? of(false)).pipe(
          first(),
          map(
            (isReady) =>
              ({
                navigation: {
                  ...navigation,
                  layoutInputs: spine.layoutInputs,
                  spineItemHeight: spineItemDimensions?.height,
                  spineItemWidth: spineItemDimensions?.width,
                  spineItemLeft: spineItemDimensions.left,
                  spineItemTop: spineItemDimensions.top,
                  spineItemIsUsingVerticalWriting:
                    spineItem?.isUsingVerticalWriting(),
                  spineItemIsReady: isReady,
                },
                ...rest,
              }) as N,
          ),
        )
      }),
    )
  }
