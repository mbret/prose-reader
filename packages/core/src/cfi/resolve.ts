import { collapse, resolve } from "@prose-reader/cfi"
import type { NodePosition } from "../navigation/types.ts"
import { Report } from "../report.ts"
import type { SpineItemsManager } from "../spine/SpineItemsManager.ts"
import type { SpineItem } from "../spineItem/SpineItem.ts"
import type { ProseParsedCfi } from "./parse.ts"

/**
 * Returns the node and offset a cfi points to, in the document of its spine
 * item, and the place in it when it is an image or a video.
 *
 * A CFI can only resolve if the item is loaded.
 *
 * @important
 * This is up to you to resolve CFI at the right time. Trying to resolve a CFI to an invalid
 * document will raise a warning but not crash.
 */
export const resolveCfi = ({
  cfi,
  spineItemsManager,
}: {
  cfi: ProseParsedCfi
  spineItemsManager: SpineItemsManager
}): {
  offset?: number | undefined
  spatial?: NodePosition["spatial"]
  node: Node | null
  range?: Range | null
  spineItem?: SpineItem
} => {
  const spineItem = spineItemsManager.get(cfi.itemIndex)

  if (!spineItem) return { node: null }

  const doc = spineItem.loadedDocument

  if (doc) {
    try {
      const resolved = resolve(cfi.parsed, doc, {
        throwOnError: true,
      })

      return {
        node: resolved.isRange
          ? (resolved.node?.startContainer ?? null)
          : (resolved.node ?? null),
        range: resolved.isRange ? resolved.node : undefined,
        offset: resolved.offset,
        spatial: resolved.isRange
          ? undefined
          : collapse(cfi.parsed).offset?.spatial,
        spineItem,
      }
    } catch (e) {
      Report.warn(`Error resolving a cfi of spine item ${spineItem.index}.`)
      Report.warn(e)

      return { spineItem, node: null }
    }
  }

  return { spineItem, node: null }
}
