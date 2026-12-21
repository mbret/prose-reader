import { vi } from "vitest"
import type { ReaderSettingsManager } from "../../settings/ReaderSettingsManager.ts"
import type { LayoutInputs } from "../../spine/LayoutInputs.ts"
import type { Spine } from "../../spine/Spine.ts"
import type { SpineItemsManager } from "../../spine/SpineItemsManager.ts"
import { SpineBoundingBox, SpineItemSpineLayout } from "../../spine/types.ts"
import type { Viewport } from "../../viewport/Viewport.ts"

/**
 * Mock the inputs of the last completed layout, of the spine and of each of
 * its items, with the size the viewport has, as a layout of the reader gives
 * them.
 */
export const mockLayoutInputsOfViewport = (
  spine: Spine,
  viewport: Viewport,
  settings: ReaderSettingsManager,
) => {
  const viewportSize = viewport.measure()
  const isSpread = spine.wouldSpreadAt(viewportSize)
  const layoutInputs: LayoutInputs = {
    viewportSize,
    isSpread,
    pageSize: {
      width: isSpread ? viewportSize.width / 2 : viewportSize.width,
      height: viewportSize.height,
    },
    settings: settings.values,
  }

  vi.spyOn(spine, "layoutInputs", "get").mockReturnValue(layoutInputs)
  spine.spineItemsManager.items.forEach((spineItem) => {
    vi.spyOn(spineItem, "layoutInputs", "get").mockReturnValue(layoutInputs)
  })

  return layoutInputs
}

/**
 * Mock the place of each spine item in the spine, by index, and the box of
 * the spine that holds them all, as a completed layout gives them.
 */
export const mockSpineLayout = (
  spine: Spine,
  spineItemsManager: SpineItemsManager,
  itemLayouts: readonly SpineItemSpineLayout[],
) => {
  vi.spyOn(spine, "getSpineItemSpineLayoutInfo").mockImplementation((item) => {
    const itemIndex = spineItemsManager.getSpineItemIndex(item) ?? 0

    // biome-ignore lint/style/noNonNullAssertion: index in range
    return itemLayouts[itemIndex]!
  })

  vi.spyOn(spine, "boundingBox", "get").mockReturnValue(
    SpineBoundingBox.fromSpineItemLayouts(itemLayouts),
  )
}

/**
 * Mock a horizontal LTR layout where every spine item is a `size` × `size`
 * square laid out side by side. Operates on the items built by the manager
 * from the manifest.
 */
export const mockSpineItemsLayout = (
  size: number,
  spine: Spine,
  spineItemsManager: SpineItemsManager,
) => {
  spineItemsManager.items.forEach((spineItem) => {
    vi.spyOn(spineItem, "layoutInfo", "get").mockReturnValue({
      width: size,
      height: size,
    })
  })

  mockSpineLayout(
    spine,
    spineItemsManager,
    spineItemsManager.items.map(
      (_, index) =>
        new SpineItemSpineLayout({
          left: index * size,
          top: 0,
          right: (index + 1) * size,
          bottom: size,
          width: size,
          height: size,
          x: index * size,
          y: 0,
        }),
    ),
  )

  return spineItemsManager.items
}
