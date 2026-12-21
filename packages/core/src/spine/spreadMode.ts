import type { Manifest } from "@prose-reader/shared"
import { isFullyPrePaginated } from "../manifest/isFullyPrePaginated.ts"
import { isSpreadAllowedByBook } from "../manifest/isSpreadAllowedByBook.ts"
import type {
  ComputedCoreSettings,
  CoreInputSettings,
} from "../settings/types.ts"

type ViewportDimensions = {
  height: number
  width: number
}

const isSpreadEnabledInLandscape = (
  renditionSpread: Manifest["renditionSpread"],
) => {
  return (
    renditionSpread === undefined ||
    renditionSpread === `auto` ||
    renditionSpread === `landscape` ||
    renditionSpread === `both`
  )
}

/**
 * Whether a viewport of this size shows two pages side by side, for the given
 * `spreadMode` setting. The setting only decides within what the book allows.
 * A layout of the reader decides it from the size it measures, so the two
 * never disagree.
 *
 * @see http://idpf.org/epub/fxl/#property-spread
 */
export const shouldUseSpreadModeForViewport = ({
  spreadMode,
  pageTurnMode,
  manifest,
  viewport,
}: {
  spreadMode: CoreInputSettings["spreadMode"]
  pageTurnMode: ComputedCoreSettings["computedPageTurnMode"]
  manifest: Manifest
  viewport: ViewportDimensions
}) => {
  if (!isSpreadAllowedByBook(manifest)) return false

  /**
   * The two pages of a spread have the same height. A reflowable document that
   * scrolls is as tall as its content, so nothing pairs with it.
   */
  if (pageTurnMode === `scrollable` && !isFullyPrePaginated(manifest)) {
    return false
  }

  if (spreadMode !== `auto`) return spreadMode === `always`

  const isLandscape = viewport.width > viewport.height

  if (!isLandscape) return manifest.renditionSpread === `portrait`

  return isSpreadEnabledInLandscape(manifest.renditionSpread)
}
