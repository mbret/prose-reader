import { resolve } from "@prose-reader/cfi"
import { Report } from "../report.ts"
import type { SpineItemsManager } from "../spine/SpineItemsManager.ts"
import type { SpineItem } from "../spineItem/SpineItem.ts"
import { parseCfi } from "./parse.ts"

/**
 * Returns the node and offset for the given cfi.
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
  cfi: string
  spineItemsManager: SpineItemsManager
}): {
  offset?: number | undefined
  node: Node | null
  range?: Range | null
  spineItem?: SpineItem
} => {
  const parsedCfi = parseCfi(cfi)

  if (!parsedCfi) {
    Report.warn(`Cannot read cfi: ${cfi}.`)

    return { node: null }
  }

  const spineItem = spineItemsManager.get(parsedCfi.itemIndex)

  if (!spineItem) return { node: null }

  const doc = spineItem.loadedDocument

  if (doc) {
    try {
      const resolved = resolve(cfi, doc, {
        throwOnError: true,
      })

      return {
        node: resolved.isRange
          ? (resolved.node?.startContainer ?? null)
          : (resolved.node ?? null),
        range: resolved.isRange ? resolved.node : undefined,
        offset: resolved.offset,
        spineItem,
      }
    } catch (e) {
      Report.warn(`Error resolving cfi: ${cfi}.`)
      Report.warn(e)

      return { spineItem, node: null }
    }
  }

  return { spineItem, node: null }
}
