import type { BookContext } from "../book/BookContext.ts"
import type { Context } from "../context/Context.ts"
import type { HookManager } from "../hooks/HookManager.ts"
import type { ReaderSettingsManager } from "../settings/ReaderSettingsManager.ts"
import { SpineItem, type SpineItemReference } from "../spineItem/SpineItem.ts"
import { DestroyableClass } from "../utils/DestroyableClass.ts"
import type { Viewport } from "../viewport/Viewport.ts"

export class SpineItemsManager extends DestroyableClass {
  /**
   * A spine items manager belongs to one book, so the spine item list is
   * immutable, derived from the manifest at construction. Items are attached
   * to the DOM later, once the spine element exists (see SpineItem.attach).
   */
  public readonly items: readonly SpineItem[]

  constructor(
    protected context: Context,
    protected bookContext: BookContext,
    protected settings: ReaderSettingsManager,
    protected hookManager: HookManager,
    protected viewport: Viewport,
  ) {
    super()

    this.items = bookContext.manifest.spineItems.map(
      (item, index) =>
        new SpineItem(
          item,
          context,
          bookContext,
          settings,
          hookManager,
          index,
          viewport,
        ),
    )
  }

  get(indexOrId: SpineItemReference | undefined) {
    if (typeof indexOrId === "number") {
      return this.items[indexOrId]
    }

    if (typeof indexOrId === "string") {
      return this.items.find(({ item }) => item.id === indexOrId)
    }

    return indexOrId
  }

  comparePositionOf(toCompare: SpineItem, withItem: SpineItem) {
    const toCompareIndex = this.getSpineItemIndex(toCompare) ?? 0
    const withIndex = this.getSpineItemIndex(withItem) ?? 0

    return toCompareIndex > withIndex
      ? `after`
      : toCompareIndex === withIndex
        ? `same`
        : `before`
  }

  getSpineItemIndex(spineItemOrId: SpineItem | string | number | undefined) {
    const spineItem =
      spineItemOrId instanceof SpineItem
        ? spineItemOrId
        : this.get(spineItemOrId)

    return spineItem?.index
  }

  public destroy() {
    this.items.forEach((item) => {
      item.destroy()
    })

    super.destroy()
  }
}
