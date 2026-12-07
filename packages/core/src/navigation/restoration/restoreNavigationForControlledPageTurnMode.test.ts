import { firstValueFrom, lastValueFrom, of } from "rxjs"
import { describe, expect, it, vi } from "vitest"
import { CfiManager } from "../../cfi/index.ts"
import { parseCfi } from "../../cfi/parse.ts"
import { Context } from "../../context/Context.ts"
import { HookManager } from "../../hooks/HookManager.ts"
import { ReaderSettingsManager } from "../../settings/ReaderSettingsManager.ts"
import { Spine } from "../../spine/Spine.ts"
import { SpineItemsManager } from "../../spine/SpineItemsManager.ts"
import { SpinePosition } from "../../spine/types.ts"
import { SpineItemPosition } from "../../spineItem/types.ts"
import {
  createTestManifest,
  createTestManifestSpineItems,
} from "../../tests/utils.ts"
import { Viewport } from "../../viewport/Viewport.ts"
import { createNavigationResolver } from "../resolvers/NavigationResolver.ts"
import { mockSpineItemsLayout } from "../tests/utils.ts"
import type {
  InternalNavigationAnchor,
  InternalNavigationEntry,
  NavigationConsolidation,
} from "../types.ts"
import { restoreNavigationForControlledPageTurnMode } from "./restoreNavigationForControlledPageTurnMode.ts"

/**
 * Two items of two pages each, in a viewport 50 wide and 100 high: an item is
 * 100 by 100, laid out side by side. No document loads, so whether the first
 * item's document is ready is set.
 */
const createLaidOutTwoPageItems = async ({
  isFirstItemReady = false,
}: {
  isFirstItemReady?: boolean
} = {}) => {
  const context = new Context(
    createTestManifest({
      spineItems: createTestManifestSpineItems(2),
    }),
  )
  const settings = new ReaderSettingsManager({}, context)
  const hooksManager = new HookManager()
  const viewport = new Viewport(context, settings)
  const spineItemsManager = new SpineItemsManager(
    context,
    settings,
    hooksManager,
    viewport,
  )
  const cfiManager = new CfiManager(hooksManager, spineItemsManager)
  const spine = new Spine(context, spineItemsManager, settings, viewport)
  const navigationResolver = createNavigationResolver({
    cfi: cfiManager,
    context,
    locator: spine.locator,
    settings,
    spineItemsManager,
    spine,
    viewport,
  })

  vi.spyOn(viewport.value.element, "clientWidth", "get").mockReturnValue(50)
  vi.spyOn(viewport.value.element, "clientHeight", "get").mockReturnValue(100)
  viewport.layout()

  mockSpineItemsLayout(100, spine, spineItemsManager)

  spine.layout()

  await firstValueFrom(spine.layout$)

  const firstItem = spineItemsManager.get(0)

  if (!firstItem) throw new Error("the manifest has no first item")

  Object.defineProperty(firstItem, "isReady$", { value: of(isFirstItemReady) })

  const restore = (
    navigation: InternalNavigationEntry & NavigationConsolidation,
  ) =>
    lastValueFrom(
      restoreNavigationForControlledPageTurnMode({
        navigation,
        navigationResolver,
        spineItemsManager,
        spineLocator: spine.locator,
        spine,
      }),
    )

  return { hooksManager, navigationResolver, restore }
}

describe(`Given a backward navigation to a new item`, () => {
  describe(`when item was unloaded`, () => {
    describe(`and item is bigger once loaded`, () => {
      it(`should restore position at the last page`, async () => {
        const { restore } = await createLaidOutTwoPageItems()

        const position = await restore({
          target: {
            type: "position",
            value: new SpinePosition({ x: 0, y: 0 }),
          },
          position: new SpinePosition({
            x: 0,
            y: 0,
          }),
          requestedPosition: new SpinePosition({ x: 0, y: 0 }),
          spineItem: 0,
          spineItemWidth: 50,
          directionFromLastNavigation: "backward",
          spineItemHeight: 100,
          spineItemLeft: 0,
          spineItemTop: 0,
          spineItemIsReady: true,
          meta: {
            triggeredBy: `user`,
          },
          type: `api`,
          id: Symbol(),
        })

        expect(position).toMatchObject(new SpinePosition({ x: 50, y: 0 }))
      })
    })
  })
})

/**
 * The item's text moved without changing its size, as after a smaller font
 * that keeps the item's page count: the anchor was on the second page when the
 * navigation was made, and is on the first now.
 */
describe(`Given a navigation on the second page of an item whose size did not change`, () => {
  type AnchorOnSecondPage = Pick<
    InternalNavigationAnchor,
    "cfi" | "isPageElement" | "place"
  >

  /** An anchor at a place of the item's document, which it holds the read of. */
  const createAnchorAtPlace = (
    cfi: string,
    { isPageElement = false } = {},
  ): AnchorOnSecondPage => ({ cfi, isPageElement, place: parseCfi(cfi) })

  const createNavigationOnSecondPage = (
    anchor: AnchorOnSecondPage,
    { spineItemWidthAtNavigation = 100 } = {},
  ): InternalNavigationEntry & NavigationConsolidation => ({
    target: { type: "cfi", value: anchor.cfi },
    position: new SpinePosition({ x: 50, y: 0 }),
    requestedPosition: new SpinePosition({ x: 50, y: 0 }),
    positionInSpineItem: new SpineItemPosition({ x: 50, y: 0 }),
    spineItem: 0,
    spineItemWidth: spineItemWidthAtNavigation,
    spineItemHeight: 100,
    spineItemLeft: 0,
    spineItemTop: 0,
    spineItemIsReady: true,
    directionFromLastNavigation: "forward",
    anchor: { ...anchor, percentageEstimateOfBook: 0, state: "final" },
    meta: { triggeredBy: `user` },
    type: `api`,
    id: Symbol(),
  })

  const restoreWithAnchorNowOnFirstPage = async (
    anchor: AnchorOnSecondPage,
    {
      isItemReady = true,
      spineItemWidthAtNavigation = 100,
    }: {
      isItemReady?: boolean
      spineItemWidthAtNavigation?: number
    } = {},
  ) => {
    const { navigationResolver, restore } = await createLaidOutTwoPageItems({
      isFirstItemReady: isItemReady,
    })

    vi.spyOn(navigationResolver, "getNavigationForCfi").mockReturnValue(
      new SpinePosition({ x: 0, y: 0 }),
    )

    return restore(
      createNavigationOnSecondPage(anchor, { spineItemWidthAtNavigation }),
    )
  }

  it.each([
    { anchor: "a character", cfi: "epubcfi(/6/2!/4/2/1:12)" },
    { anchor: "the element a target names", cfi: "epubcfi(/6/2!/4/2)" },
  ])(`restores to the page holding $anchor now`, async ({ cfi }) => {
    expect(
      await restoreWithAnchorNowOnFirstPage(createAnchorAtPlace(cfi)),
    ).toMatchObject(new SpinePosition({ x: 0, y: 0 }))
  })

  it(`keeps its page when its anchor is an element of the page, which can start on the page before`, async () => {
    expect(
      await restoreWithAnchorNowOnFirstPage(
        createAnchorAtPlace("epubcfi(/6/2!/4/2)", { isPageElement: true }),
      ),
    ).toMatchObject(new SpinePosition({ x: 50, y: 0 }))
  })

  it(`restores an anchor that is an element of the page once the item resized`, async () => {
    expect(
      await restoreWithAnchorNowOnFirstPage(
        createAnchorAtPlace("epubcfi(/6/2!/4/2)", { isPageElement: true }),
        { spineItemWidthAtNavigation: 150 },
      ),
    ).toMatchObject(new SpinePosition({ x: 0, y: 0 }))
  })

  it(`keeps its page while the item's document is not ready, which holds no anchor to find`, async () => {
    expect(
      await restoreWithAnchorNowOnFirstPage(
        createAnchorAtPlace("epubcfi(/6/2!/4/2/1:12)"),
        { isItemReady: false },
      ),
    ).toMatchObject(new SpinePosition({ x: 50, y: 0 }))
  })

  it(`keeps its page when its anchor names only its item, which is no place to return to`, async () => {
    expect(
      await restoreWithAnchorNowOnFirstPage({
        cfi: "epubcfi(/6/2!)",
        isPageElement: false,
        place: undefined,
      }),
    ).toMatchObject(new SpinePosition({ x: 50, y: 0 }))
  })

  /**
   * The restoration runs after every layout. Each read of a cfi runs the
   * `cfi.beforeResolve` hooks, so the calls of a hook count the reads.
   */
  it(`restores to the place its anchor holds the read of, and reads no cfi`, async () => {
    const anchor = createAnchorAtPlace("epubcfi(/6/2!/4/2/1:12)")
    const { hooksManager, navigationResolver, restore } =
      await createLaidOutTwoPageItems({ isFirstItemReady: true })
    const getNavigationForCfi = vi
      .spyOn(navigationResolver, "getNavigationForCfi")
      .mockReturnValue(new SpinePosition({ x: 0, y: 0 }))
    const cfisRead: string[] = []

    hooksManager.register("cfi.beforeResolve", ({ cfi }) => {
      cfisRead.push(cfi)

      return undefined
    })

    await restore(createNavigationOnSecondPage(anchor))

    expect(cfisRead).toEqual([])
    expect(getNavigationForCfi).toHaveBeenCalledTimes(1)
    expect(getNavigationForCfi.mock.calls[0]?.[0]).toBe(anchor.place)
  })
})
