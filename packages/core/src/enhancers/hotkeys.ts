import { EMPTY, fromEvent, map, merge, switchMap, takeUntil } from "rxjs"
import type { NavigationEnhancerOutput } from "./navigation/types.ts"
import type { EnhancerOutput, RootEnhancer } from "./types/enhancer.ts"

export const hotkeysEnhancer =
  <
    InheritOptions,
    InheritOutput extends EnhancerOutput<RootEnhancer> &
      NavigationEnhancerOutput,
  >(
    next: (options: InheritOptions) => InheritOutput,
  ) =>
  (options: InheritOptions): InheritOutput => {
    const reader = next(options)

    const navigateOnKey = (document: Document) =>
      fromEvent<KeyboardEvent>(document, "keyup").pipe(
        map((e) => {
          const { pageTurnDirection, computedPageTurnMode } =
            reader.settings.values

          if (computedPageTurnMode === "scrollable") {
            return e
          }

          if (pageTurnDirection === "horizontal") {
            if (e.key === `ArrowRight`) {
              return reader.navigation.turnRight()
            }

            if (e.key === `ArrowLeft`) {
              return reader.navigation.turnLeft()
            }
          }

          if (pageTurnDirection === "vertical") {
            if (e.key === `ArrowDown`) {
              return reader.navigation.turnRight()
            }

            if (e.key === `ArrowUp`) {
              return reader.navigation.turnLeft()
            }
          }

          return e
        }),
      )

    navigateOnKey(reader.context.document)
      .pipe(takeUntil(reader.$.destroy$))
      .subscribe()

    reader.book$
      .pipe(
        switchMap((book) =>
          merge(
            ...book.spineItemsManager.items.map((item) =>
              item.watch("loadStatus").pipe(
                switchMap(() => {
                  const loadedDocument = item.loadedDocument

                  return loadedDocument ? navigateOnKey(loadedDocument) : EMPTY
                }),
              ),
            ),
          ),
        ),
        takeUntil(reader.$.destroy$),
      )
      .subscribe()

    return reader
  }
