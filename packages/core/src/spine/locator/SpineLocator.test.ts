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
 * A viewport of 100 by 100, without spreads, so a page is 100 by 100. Each
 * item keeps the size it is given, as one laid out already: the spine places
 * it from that size, which its pages divide.
 */
const createSpineLocatorOverLaidOutItems = async ({
  itemSizes,
  readingDirection = "ltr",
  settings = {},
}: {
  itemSizes: { width: number; height: number }[]
  readingDirection?: "ltr" | "rtl"
  settings?: ConstructorParameters<typeof ReaderSettingsManager>[0]
}) => {
  const context = new Context(
    createTestManifest({
      readingDirection,
      spineItems: createTestManifestSpineItems(itemSizes.length),
    }),
  )
  const readerSettings = new ReaderSettingsManager(settings, context)
  const hookManager = new HookManager()
  const viewport = new Viewport(context, readerSettings)
  const spineItemsManager = new SpineItemsManager(
    context,
    readerSettings,
    hookManager,
    viewport,
  )
  const spineLayout = new SpineLayout(
    spineItemsManager,
    new SpineItemsObserver(spineItemsManager),
    context,
    readerSettings,
    viewport,
  )

  vi.spyOn(viewport.value.element, "clientWidth", "get").mockReturnValue(100)
  vi.spyOn(viewport.value.element, "clientHeight", "get").mockReturnValue(100)

  viewport.layout()

  spineItemsManager.items.forEach((spineItem, index) => {
    vi.spyOn(spineItem, "layoutInfo", "get").mockReturnValue(
      itemSizes[index] ?? { width: 0, height: 0 },
    )
    vi.spyOn(spineItem, "isLaidOutWith").mockReturnValue(true)
  })

  const laidOut = firstValueFrom(spineLayout.layout$)

  spineLayout.layout()

  await laidOut

  const spineLocator = createSpineLocator({
    spineItemsManager,
    spineLayout,
    viewport,
  })

  /** The edges at a position given from the first item's top-left corner. */
  const getEdgesFromFirstSpineItem = (x: number, y: number) => {
    const { left, top } = spineLayout.getSpineItemSpineLayoutInfo(0)
    const { begin, end } =
      spineLocator.getVisiblePageEdgesFromPosition(
        new SpinePosition({ x: left + x, y: top + y }),
      ) ?? {}

    return {
      begin: {
        spineItemIndex: begin?.spineItem.index,
        pageIndex: begin?.pageIndex,
      },
      end: { spineItemIndex: end?.spineItem.index, pageIndex: end?.pageIndex },
    }
  }

  /** Both edges on pages of the first item. */
  const onPagesOfFirstSpineItem = (
    beginPageIndex: number,
    endPageIndex: number,
  ) => ({
    begin: { spineItemIndex: 0, pageIndex: beginPageIndex },
    end: { spineItemIndex: 0, pageIndex: endPageIndex },
  })

  return { getEdgesFromFirstSpineItem, onPagesOfFirstSpineItem }
}

describe("getVisiblePageEdgesFromPosition", () => {
  it("begins and ends on the page a position shows", async () => {
    const { getEdgesFromFirstSpineItem, onPagesOfFirstSpineItem } =
      await createSpineLocatorOverLaidOutItems({
        itemSizes: [
          { width: 300, height: 100 },
          { width: 100, height: 100 },
        ],
      })

    expect(getEdgesFromFirstSpineItem(100, 0)).toEqual(
      onPagesOfFirstSpineItem(1, 1),
    )
  })

  /** The pages of a right-to-left book go from the item's right edge. */
  it.each([
    { readingDirection: "ltr" as const, evenSplitX: 150 },
    { readingDirection: "rtl" as const, evenSplitX: 50 },
  ])(
    "begins and ends on the two pages that split the viewport evenly in a $readingDirection book",
    async ({ readingDirection, evenSplitX }) => {
      const { getEdgesFromFirstSpineItem, onPagesOfFirstSpineItem } =
        await createSpineLocatorOverLaidOutItems({
          itemSizes: [{ width: 300, height: 100 }],
          readingDirection,
        })

      expect(getEdgesFromFirstSpineItem(evenSplitX, 0)).toEqual(
        onPagesOfFirstSpineItem(1, 2),
      )
    },
  )

  it("begins and ends on the later page when the position is less than a pixel past an even split", async () => {
    const { getEdgesFromFirstSpineItem, onPagesOfFirstSpineItem } =
      await createSpineLocatorOverLaidOutItems({
        itemSizes: [{ width: 300, height: 100 }],
      })

    expect(getEdgesFromFirstSpineItem(150.5, 0)).toEqual(
      onPagesOfFirstSpineItem(2, 2),
    )
  })

  /**
   * A page is as tall as the viewport, so the page of the second item shows
   * 40 of its 100, though the whole item is in view.
   */
  it("ends on the page of a short item in view at the bottom of a book that scrolls", async () => {
    const { getEdgesFromFirstSpineItem } =
      await createSpineLocatorOverLaidOutItems({
        itemSizes: [
          { width: 100, height: 60 },
          { width: 100, height: 40 },
        ],
        settings: { pageTurnMode: "scrollable" },
      })

    expect(getEdgesFromFirstSpineItem(0, 0)).toEqual({
      begin: { spineItemIndex: 0, pageIndex: 0 },
      end: { spineItemIndex: 1, pageIndex: 0 },
    })
  })

  it("is on the last page where most of the viewport is past the end of the book", async () => {
    const { getEdgesFromFirstSpineItem, onPagesOfFirstSpineItem } =
      await createSpineLocatorOverLaidOutItems({
        itemSizes: [{ width: 300, height: 100 }],
      })

    expect(getEdgesFromFirstSpineItem(260, 0)).toEqual(
      onPagesOfFirstSpineItem(2, 2),
    )
  })

  it("is on the page a position shows a viewport down an item of a book that scrolls", async () => {
    const { getEdgesFromFirstSpineItem, onPagesOfFirstSpineItem } =
      await createSpineLocatorOverLaidOutItems({
        itemSizes: [
          { width: 100, height: 260 },
          { width: 100, height: 100 },
        ],
        settings: { pageTurnMode: "scrollable" },
      })

    expect(getEdgesFromFirstSpineItem(0, 100)).toEqual(
      onPagesOfFirstSpineItem(1, 1),
    )
  })

  /**
   * The item is two pages and a half long: its last page starts at 150 and
   * overlaps the page before it.
   */
  it("is on the last page at the end of an item of a book that scrolls, past its last whole page", async () => {
    const { getEdgesFromFirstSpineItem, onPagesOfFirstSpineItem } =
      await createSpineLocatorOverLaidOutItems({
        itemSizes: [
          { width: 100, height: 250 },
          { width: 100, height: 100 },
        ],
        settings: { pageTurnMode: "scrollable" },
      })

    expect(getEdgesFromFirstSpineItem(0, 160)).toEqual(
      onPagesOfFirstSpineItem(2, 2),
    )
  })
})
