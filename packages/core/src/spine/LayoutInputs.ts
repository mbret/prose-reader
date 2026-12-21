import type { CoreOutputSettings } from "../settings/types.ts"

type Size = { readonly width: number; readonly height: number }

/**
 * What a layout of the reader lays the book out for: the viewport as the
 * layout measured it, and the settings as they were when it started. Each
 * layout of the reader creates new inputs. A layout that the load of an item
 * requests reuses the inputs of the last one.
 *
 * Nothing changes inputs once they are created. Two layouts with the same
 * inputs object had the same inputs, and code can attach a value to inputs
 * with a `WeakMap`.
 *
 * `spine.layoutInputs` holds the inputs that the spine items are laid out
 * for now.
 */
export type LayoutInputs = {
  /** The size of the viewport, in pixels. */
  readonly viewportSize: Size
  /** Whether two pages share the viewport. */
  readonly isSpread: boolean
  /** The size of a page: half the width of the viewport in a spread. */
  readonly pageSize: Size
  /**
   * The settings when the layout started. Settings that an enhancer adds are
   * in it too, under their own names.
   */
  readonly settings: CoreOutputSettings
}

/**
 * The inputs before the first layout, which no item was laid out for: a
 * viewport of 1 by 1 without spread, and the settings given.
 */
export const createLayoutInputsBeforeFirstLayout = (
  settings: CoreOutputSettings,
): LayoutInputs => ({
  viewportSize: { width: 1, height: 1 },
  isSpread: false,
  pageSize: { width: 1, height: 1 },
  settings,
})
