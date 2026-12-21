import type { Manifest } from "@prose-reader/shared"
import type {
  DocumentRenderer,
  DocumentRendererParams,
} from "../spineItem/renderer/DocumentRenderer.ts"

export type CoreInputSettings = {
  /**
   * Whether two pages share the viewport.
   * - `auto`: when the viewport's orientation and the book's `rendition:spread`
   *   call for it.
   * - `always`: in every orientation.
   * - `never`: one page at a time.
   *
   * Each layout of the reader resolves it for the viewport size it measures,
   * within what the book allows: a book whose `rendition:spread` is `none`, or
   * whose `rendition:flow` is `scrolled-continuous`, is never shown in a
   * spread. Neither is a book with a reflowable document while the user
   * scrolls through it. What the reader shows is
   * `reader.book.spine.layoutInputs.isSpread`.
   */
  spreadMode: `auto` | `always` | `never`
  pageTurnAnimation: `none` | `fade` | `slide`
  pageTurnAnimationDuration: undefined | number
  pageTurnDirection: `vertical` | `horizontal`
  pageTurnMode: `controlled` | `scrollable`
  snapAnimationDuration: number
  navigationSnapThreshold:
    | { type: "percentage"; value: number }
    | { type: "pixels"; value: number }
  /**
   * Specify how many spine items you want to preload.
   * Useful for pre-paginated where you want the user to have a smooth transition between items.
   *
   * @important
   * Be careful when using this option with reflowable books since it can potentially add some
   * heavy work on the CPU. One reflowable book with several big chapter may slow down your app
   * significantly.
   */
  numberOfAdjacentSpineItemToPreLoad: number
  getRenderer?: (
    item: Manifest["spineItems"][number],
  ) => undefined | ((props: DocumentRendererParams) => DocumentRenderer)
}

/**
 * Represent the settings that are derived from user settings.
 * Because some of the user settings can sometime be invalid based on some
 * context we need to use the computed one internally.
 * For example if the user decide to use horizontal page turn direction with scrolled content
 * we will overwrite it and force it to vertical (granted we only support vertical).
 */
export type ComputedCoreSettings = {
  /**
   * controlled: viewport will move in a controlled way, moving from one page to another with calculated coordinate
   * scrollable: viewport will use a simple css overflow mecanism and let the user scroll through content
   */
  computedPageTurnMode: CoreInputSettings[`pageTurnMode`]
  computedPageTurnDirection: CoreInputSettings[`pageTurnDirection`]
  computedPageTurnAnimation: CoreInputSettings[`pageTurnAnimation`]
  computedPageTurnAnimationDuration: number
}

export type CoreOutputSettings = CoreInputSettings & ComputedCoreSettings
