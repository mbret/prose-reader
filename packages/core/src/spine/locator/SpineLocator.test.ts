import { firstValueFrom } from "rxjs"
import { describe, expect, it, vi } from "vitest"
import { Context } from "../../context/Context.ts"
import { HookManager } from "../../hooks/HookManager.ts"
import { ReaderSettingsManager } from "../../settings/ReaderSettingsManager.ts"
import {
  createTestManifest,
  createTestManifestSpineItems,
} from "../../tests/utils.ts"
import { Viewport } from "../../viewport/Viewport.ts"
import { SpineItemsManager } from "../SpineItemsManager.ts"
import { SpineItemsObserver } from "../SpineItemsObserver.ts"
import { SpineLayout } from "../SpineLayout.ts"
import { SpinePosition } from "../types.ts"
import { createSpineLocator } from "./SpineLocator.ts"

/**
 * A viewport of 100 by 100, without spreads, so a page is 100 wide. The first
 * item has three pages, the second one.
 */
const itemWidths = [300, 100]

const createSpineLocatorOverLaidOutItems = async () => {
  const context = new Context(
    createTestManifest({
      spineItems: createTestManifestSpineItems(itemWidths.length),
    }),
  )
  const settings = new ReaderSettingsManager({}, context)
  const hookManager = new HookManager()
  const viewport = new Viewport(context, settings)
  const spineItemsManager = new SpineItemsManager(
    context,
    settings,
    hookManager,
    viewport,
  )
  const spineLayout = new SpineLayout(
    spineItemsManager,
    new SpineItemsObserver(spineItemsManager),
    context,
    settings,
    viewport,
  )

  vi.spyOn(viewport.value.element, "clientWidth", "get").mockReturnValue(100)
  vi.spyOn(viewport.value.element, "clientHeight", "get").mockReturnValue(100)

  viewport.layout()

  /**
   * Each item keeps the size it is given, as one laid out already: the spine
   * places it from that size, which its pages divide.
   */
  spineItemsManager.items.forEach((spineItem, index) => {
    vi.spyOn(spineItem, "layoutInfo", "get").mockReturnValue({
      width: itemWidths[index] ?? 0,
      height: 100,
    })
    vi.spyOn(spineItem, "isLaidOutWith").mockReturnValue(true)
  })

  const laidOut = firstValueFrom(spineLayout.layout$)

  spineLayout.layout()

  await laidOut

  return {
    spineLocator: createSpineLocator({
      spineItemsManager,
      spineLayout,
      viewport,
    }),
    spineItemsManager,
  }
}

describe("getVisiblePageEdgesFromPosition", () => {
  it("begins and ends on the page a position shows", async () => {
    const { spineLocator, spineItemsManager } =
      await createSpineLocatorOverLaidOutItems()

    expect(
      spineLocator.getVisiblePageEdgesFromPosition(
        new SpinePosition({ x: 100, y: 0 }),
      ),
    ).toEqual({
      begin: { spineItem: spineItemsManager.get(0), pageIndex: 1 },
      end: { spineItem: spineItemsManager.get(0), pageIndex: 1 },
    })
  })

  it("is on the page holding the position where no page of its item shows enough to count", async () => {
    /**
     * The viewport shows a pixel less than its width, so at 150.5 it shows
     * 49.5 of the second page and 49.5 of the third.
     */
    const { spineLocator, spineItemsManager } =
      await createSpineLocatorOverLaidOutItems()

    expect(
      spineLocator.getVisiblePageEdgesFromPosition(
        new SpinePosition({ x: 150.5, y: 0 }),
      ),
    ).toEqual({
      begin: { spineItem: spineItemsManager.get(0), pageIndex: 1 },
      end: { spineItem: spineItemsManager.get(0), pageIndex: 1 },
    })
  })
})
