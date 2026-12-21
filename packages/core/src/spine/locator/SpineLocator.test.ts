import { BehaviorSubject, firstValueFrom } from "rxjs"
import { describe, expect, it, vi } from "vitest"
import { BookContext } from "../../book/BookContext.ts"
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
  const context = new Context()
  const bookContext = new BookContext({
    manifest: createTestManifest({
      readingDirection,
      spineItems: createTestManifestSpineItems(itemSizes.length),
    }),
  })
  const bookContext$ = new BehaviorSubject(bookContext)
  const readerSettings = new ReaderSettingsManager(settings, bookContext$)
  const hookManager = new HookManager()
  const viewport = new Viewport(context)
  const spineItemsManager = new SpineItemsManager(
    context,
    bookContext,
    readerSettings,
    hookManager,
    viewport,
  )
  const spineLayout = new SpineLayout(
    spineItemsManager,
    new SpineItemsObserver(spineItemsManager),
    bookContext,
    readerSettings,
    viewport,
  )

  vi.spyOn(viewport.value.element, "clientWidth", "get").mockReturnValue(100)
  vi.spyOn(viewport.value.element, "clientHeight", "get").mockReturnValue(100)

  spineItemsManager.items.forEach((spineItem, index) => {
    vi.spyOn(spineItem, "layoutInfo", "get").mockReturnValue(
      itemSizes[index] ?? { width: 0, height: 0 },
    )
    vi.spyOn(spineItem, "isLaidOutWith").mockReturnValue(true)
    vi.spyOn(spineItem, "layoutInputs", "get").mockImplementation(
      () => spineLayout.layoutInputs,
    )
  })

  const laidOut = firstValueFrom(spineLayout.layout$)

  spineLayout.layout()

  await laidOut

  const spineLocator = createSpineLocator({
    spineItemsManager,
    spineLayout,
  })
  const firstSpineItem = spineItemsManager.get(0)

  if (!firstSpineItem) throw new Error("the spine has no item")

  /** The edges at a position in the first item, from the item's top-left. */
  const getEdgesInFirstSpineItem = (x: number, y: number) => {
    const { left, top } =
      spineLayout.getSpineItemSpineLayoutInfo(firstSpineItem)

    return spineLocator.getVisiblePageEdgesFromPosition(
      new SpinePosition({ x: left + x, y: top + y }),
    )
  }

  /** Both edges on pages of the first item. */
  const onPagesOfFirstSpineItem = (
    beginPageIndex: number,
    endPageIndex: number,
  ) => ({
    begin: { spineItem: firstSpineItem, pageIndex: beginPageIndex },
    end: { spineItem: firstSpineItem, pageIndex: endPageIndex },
  })

  return { getEdgesInFirstSpineItem, onPagesOfFirstSpineItem }
}

describe("getVisiblePageEdgesFromPosition", () => {
  it("begins and ends on the page a position shows", async () => {
    const { getEdgesInFirstSpineItem, onPagesOfFirstSpineItem } =
      await createSpineLocatorOverLaidOutItems({
        itemSizes: [
          { width: 300, height: 100 },
          { width: 100, height: 100 },
        ],
      })

    expect(getEdgesInFirstSpineItem(100, 0)).toEqual(
      onPagesOfFirstSpineItem(1, 1),
    )
  })

  /**
   * The viewport ends a pixel before its width, so 50.5 into a page it shows
   * 49.5 of that page and 49.5 of the next.
   */
  it("begins and ends on the pages under the viewport's first and last pixels where no page shows enough to count", async () => {
    const { getEdgesInFirstSpineItem, onPagesOfFirstSpineItem } =
      await createSpineLocatorOverLaidOutItems({
        itemSizes: [
          { width: 300, height: 100 },
          { width: 100, height: 100 },
        ],
      })

    expect(getEdgesInFirstSpineItem(150.5, 0)).toEqual(
      onPagesOfFirstSpineItem(1, 2),
    )
  })

  it("begins on the page on the right where no page shows enough to count in a right-to-left book", async () => {
    const { getEdgesInFirstSpineItem, onPagesOfFirstSpineItem } =
      await createSpineLocatorOverLaidOutItems({
        itemSizes: [{ width: 300, height: 100 }],
        readingDirection: "rtl",
      })

    expect(getEdgesInFirstSpineItem(50.5, 0)).toEqual(
      onPagesOfFirstSpineItem(1, 2),
    )
  })

  it("is on the page a position shows a viewport down an item of a book that scrolls", async () => {
    const { getEdgesInFirstSpineItem, onPagesOfFirstSpineItem } =
      await createSpineLocatorOverLaidOutItems({
        itemSizes: [
          { width: 100, height: 250 },
          { width: 100, height: 100 },
        ],
        settings: { pageTurnMode: "scrollable" },
      })

    expect(getEdgesInFirstSpineItem(0, 100)).toEqual(
      onPagesOfFirstSpineItem(1, 1),
    )
  })

  /**
   * The item is two pages and a half long: its last page starts at 150 and
   * overlaps the page before it.
   */
  it("is on the last page at the end of an item of a book that scrolls, past its last whole page", async () => {
    const { getEdgesInFirstSpineItem, onPagesOfFirstSpineItem } =
      await createSpineLocatorOverLaidOutItems({
        itemSizes: [
          { width: 100, height: 250 },
          { width: 100, height: 100 },
        ],
        settings: { pageTurnMode: "scrollable" },
      })

    expect(getEdgesInFirstSpineItem(0, 160)).toEqual(
      onPagesOfFirstSpineItem(2, 2),
    )
  })
})
