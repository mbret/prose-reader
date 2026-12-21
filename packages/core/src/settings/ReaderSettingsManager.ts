import { of, switchMap, takeUntil, tap } from "rxjs"
import type { CurrentBookContext } from "../book/BookContext.ts"
import { Report } from "../report.ts"
import type { SettingsInterface } from "./SettingsInterface.ts"
import { SettingsManager } from "./SettingsManager.ts"
import type {
  ComputedCoreSettings,
  CoreInputSettings,
  CoreOutputSettings,
} from "./types.ts"

/**
 * @important If a settings needs to be derived from a sub component, it needs to live next to the said
 * component or pushed back into the context.
 */
export class ReaderSettingsManager
  extends SettingsManager<CoreInputSettings, ComputedCoreSettings>
  implements SettingsInterface<CoreInputSettings, CoreOutputSettings>
{
  constructor(
    initialSettings: Partial<CoreInputSettings>,
    protected bookContext$: CurrentBookContext,
  ) {
    super(initialSettings)

    bookContext$
      .pipe(
        switchMap(
          (bookContext) =>
            bookContext?.watch("hasVerticalWriting") ?? of(undefined),
        ),
        tap(() => this.recompute()),
        takeUntil(this.destroy$),
      )
      .subscribe()
  }

  protected getComputedSettings(
    settings: CoreInputSettings,
  ): ComputedCoreSettings {
    const bookContext = this.bookContext$.value
    const hasVerticalWriting = bookContext?.value.hasVerticalWriting ?? false
    const computedSettings: ComputedCoreSettings = {
      computedPageTurnDirection: settings.pageTurnDirection,
      computedPageTurnAnimation: settings.pageTurnAnimation,
      computedPageTurnMode: settings.pageTurnMode,
      computedPageTurnAnimationDuration: 0,
    }

    // We force scroll mode for some books
    if (bookContext?.manifest.renditionFlow === `scrolled-continuous`) {
      computedSettings.computedPageTurnMode = `scrollable`
    }

    if (computedSettings.computedPageTurnMode === "scrollable") {
      computedSettings.computedPageTurnDirection = `vertical`
    }

    // some settings are not available for vertical writing
    if (
      hasVerticalWriting &&
      computedSettings.computedPageTurnAnimation === `slide`
    ) {
      Report.warn(
        `pageTurnAnimation ${computedSettings.computedPageTurnAnimation} incompatible with current book, switching back to default`,
      )
      computedSettings.computedPageTurnAnimation = `none`
    }

    // for now we only support animation none for scrollable
    if (computedSettings.computedPageTurnMode === `scrollable`) {
      computedSettings.computedPageTurnAnimationDuration = 0
      computedSettings.computedPageTurnAnimation = `none`
    } else {
      computedSettings.computedPageTurnAnimationDuration =
        settings.pageTurnAnimationDuration !== undefined
          ? settings.pageTurnAnimationDuration
          : 300
    }

    return computedSettings
  }

  protected getDefaultSettings() {
    return {
      spreadMode: `auto` as const,
      pageTurnAnimation: `slide`,
      pageTurnDirection: `horizontal` as const,
      pageTurnAnimationDuration: undefined,
      pageTurnMode: `controlled` as const,
      snapAnimationDuration: 300,
      navigationSnapThreshold: { type: "pixels", value: 40 },
      numberOfAdjacentSpineItemToPreLoad: 3,
      getRenderer: undefined,
    } satisfies CoreInputSettings
  }
}
