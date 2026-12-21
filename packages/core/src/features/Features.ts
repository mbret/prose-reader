import { isShallowEqual } from "@prose-reader/shared"
import {
  combineLatest,
  distinctUntilChanged,
  map,
  of,
  switchMap,
  takeUntil,
} from "rxjs"
import type { CurrentBookContext } from "../book/BookContext.ts"
import type { ReaderSettingsManager } from "../settings/ReaderSettingsManager.ts"
import type { CoreInputSettings } from "../settings/types.ts"
import { ReactiveEntity } from "../utils/ReactiveEntity.ts"

export type ContextSettings = Partial<CoreInputSettings>

type State = {
  supportedPageTurnAnimation: NonNullable<
    ContextSettings[`pageTurnAnimation`]
  >[]
  supportedPageTurnMode: NonNullable<ContextSettings[`pageTurnMode`]>[]
  supportedPageTurnDirection: NonNullable<
    ContextSettings[`pageTurnDirection`]
  >[]
  supportedComputedPageTurnDirection: NonNullable<
    ContextSettings[`pageTurnDirection`]
  >[]
}

export class Features extends ReactiveEntity<State> {
  constructor(
    bookContext$: CurrentBookContext,
    settingsManager: ReaderSettingsManager,
  ) {
    super({
      supportedPageTurnAnimation: [`fade`, `none`, `slide`],
      supportedPageTurnMode: [`controlled`, `scrollable`],
      supportedPageTurnDirection: [`horizontal`, `vertical`],
      supportedComputedPageTurnDirection: [`horizontal`, `vertical`],
    })

    /** What the features depend on in the book. Nothing while there is none. */
    const bookFacts$ = bookContext$.pipe(
      switchMap((bookContext) =>
        bookContext
          ? bookContext.watch("hasVerticalWriting").pipe(
              map((hasVerticalWriting) => ({
                hasVerticalWriting,
                renditionFlow: bookContext.manifest.renditionFlow,
                renditionLayout: bookContext.manifest.renditionLayout,
              })),
            )
          : of({
              hasVerticalWriting: undefined,
              renditionFlow: undefined,
              renditionLayout: undefined,
            }),
      ),
    )

    combineLatest([bookFacts$, settingsManager.watch([`computedPageTurnMode`])])
      .pipe(
        map(([bookFacts, { computedPageTurnMode }]) => ({
          ...bookFacts,
          computedPageTurnMode,
        })),
        distinctUntilChanged(isShallowEqual),
        map(
          ({
            hasVerticalWriting,
            renditionFlow,
            renditionLayout,
            computedPageTurnMode,
          }) => {
            return {
              ...this.value,
              supportedPageTurnMode:
                renditionFlow === `scrolled-continuous`
                  ? [`scrollable`]
                  : [`controlled`, `scrollable`],
              supportedPageTurnAnimation:
                renditionFlow === `scrolled-continuous` ||
                computedPageTurnMode === `scrollable`
                  ? [`none`]
                  : hasVerticalWriting
                    ? [`fade`, `none`]
                    : [`fade`, `none`, `slide`],
              supportedPageTurnDirection:
                computedPageTurnMode === `scrollable`
                  ? [`vertical`]
                  : renditionLayout === `reflowable`
                    ? [`horizontal`]
                    : [`horizontal`, `vertical`],
            } satisfies State
          },
        ),
        takeUntil(this.destroy$),
      )
      .subscribe(this.next.bind(this))
  }
}
