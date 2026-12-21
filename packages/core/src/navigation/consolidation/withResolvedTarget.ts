import { map, type Observable } from "rxjs"
import type {
  NavigationTargetResolvers,
  TargetResolverContext,
} from "../targets/types.ts"
import type {
  InternalNavigationEntry,
  InternalNavigationInput,
  NavigationTarget,
  NavigationTargetType,
} from "../types.ts"

type Navigation = {
  navigation: InternalNavigationInput
  previousNavigation: InternalNavigationEntry
}

const resolveTarget = <Type extends NavigationTargetType>(
  resolvers: NavigationTargetResolvers,
  target: NavigationTarget<Type>,
  context: TargetResolverContext,
) => resolvers[target.type](target.value, context)

/**
 * What the navigation's target tells of where it goes. With
 * `withAnchorFromTarget`,
 * the only steps that read the target.
 */
export const withResolvedTarget =
  ({ resolvers }: { resolvers: NavigationTargetResolvers }) =>
  <N extends Navigation>(stream: Observable<N>) =>
    stream.pipe(
      map((params) => {
        const { snapToPage, awaitsDocument, ...resolution } = resolveTarget(
          resolvers,
          params.navigation.target,
          { previousNavigation: params.previousNavigation },
        )

        return {
          ...params,
          navigation: { ...params.navigation, ...resolution },
          snapToPage,
          awaitsDocument,
        }
      }),
    )

/**
 * A navigation whose anchor only stands in resolves its target again for a
 * place: a target naming a place in an item that had not loaded finds it once
 * the item has, or finds it is nowhere, and the navigation is anchored at the
 * page it lands on instead. While `lock()` is held, the anchor is not of this
 * target.
 */
export const withAnchorFromTarget =
  ({ resolvers }: { resolvers: NavigationTargetResolvers }) =>
  <N extends { navigation: InternalNavigationEntry }>(stream: Observable<N>) =>
    stream.pipe(
      map((params) => {
        const { anchor: currentAnchor, awaitsLockRelease } = params.navigation
        const isAnchorOfTargetToFind =
          !awaitsLockRelease &&
          (currentAnchor === undefined || currentAnchor.state === "standIn")

        if (!isAnchorOfTargetToFind) return { ...params, awaitsDocument: false }

        const { anchor: targetPlace, awaitsDocument } = resolveTarget(
          resolvers,
          params.navigation.target,
          { previousNavigation: params.navigation },
        )

        return {
          ...params,
          navigation: {
            ...params.navigation,
            anchor: targetPlace ?? currentAnchor,
          },
          awaitsDocument,
        }
      }),
    )
