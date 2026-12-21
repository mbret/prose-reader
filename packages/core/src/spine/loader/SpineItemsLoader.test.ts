import { BehaviorSubject } from "rxjs"
import { afterEach, describe, expect, it, vi } from "vitest"
import { BookContext } from "../../book/BookContext.ts"
import { Context } from "../../context/Context.ts"
import type {
  Navigation,
  NavigationAgainstCurrentLayout,
} from "../../navigation/types.ts"
import { ReaderSettingsManager } from "../../settings/ReaderSettingsManager.ts"
import { createTestManifest, waitFor } from "../../tests/utils.ts"
import { ViewportSlicePosition } from "../../viewport/types.ts"
import { Viewport } from "../../viewport/Viewport.ts"
import type { Spine, SpineState } from "../Spine.ts"
import type { SpineItemsManager } from "../SpineItemsManager.ts"
import {
  SpinePosition,
  type SpinePosition as SpinePositionType,
  type UnboundSpinePosition,
} from "../types.ts"
import { SpineItemsLoader } from "./SpineItemsLoader.ts"

type VisibleRange = { beginIndex: number; endIndex: number }

/** The loader's debounce, and a little more for it to run. */
const LOADER_DEBOUNCE_MS = 150

let cleanup: (() => void) | undefined

afterEach(() => {
  cleanup?.()
  cleanup = undefined
})

/**
 * A mounted loader over two items, reading the visible range from
 * `getVisibleRange` for the slice the viewport shows, without preloading. The
 * viewport shows its own size at the navigation's position, unless a test
 * gives what it shows with `getVisibleSlice`, as a transform would.
 */
const createHarness = ({
  getVisibleRange,
  getVisibleSlice,
}: {
  getVisibleRange: (slice: ViewportSlicePosition) => VisibleRange
  getVisibleSlice?: (
    position: SpinePositionType | UnboundSpinePosition,
  ) => ViewportSlicePosition
}) => {
  const context = new Context()
  const bookContext = new BookContext({ manifest: createTestManifest() })
  const bookContext$ = new BehaviorSubject(bookContext)

  // the loader only runs once mounted
  context.update({ rootElement: document.createElement("div") })

  const settings = new ReaderSettingsManager(
    { numberOfAdjacentSpineItemToPreLoad: 0 },
    bookContext$,
  )
  const viewport = new Viewport(context)

  vi.spyOn(viewport.value.element, "clientWidth", "get").mockReturnValue(100)
  vi.spyOn(viewport.value.element, "clientHeight", "get").mockReturnValue(100)

  if (getVisibleSlice) {
    vi.spyOn(viewport, "getVisibleSlice").mockImplementation(getVisibleSlice)
  }

  const items = [
    { load: vi.fn(), unload: vi.fn() },
    { load: vi.fn(), unload: vi.fn() },
  ]
  // Cast: the loader only reads `items`, calls `load` / `unload`, and looks up
  // the index of the items it keeps loaded here.
  const spineItemsManager = {
    items,
    getSpineItemIndex: (index: number) => (items[index] ? index : undefined),
  } as unknown as SpineItemsManager

  const getVisibleSpineItemsFromSlice = vi.fn(
    ({ slice }: { slice: ViewportSlicePosition }) => getVisibleRange(slice),
  )
  /** The first item a pending layout can change: none until a test asks. */
  const spineLayoutState = new BehaviorSubject<
    Pick<SpineState, "firstItemIndexAwaitingLayout">
  >({ firstItemIndexAwaitingLayout: undefined })
  // Cast: the loader only reads the locator and watches the layout state.
  const spine = {
    locator: { getVisibleSpineItemsFromSlice },
    watch: () => spineLayoutState,
  } as unknown as Spine

  /**
   * The latest navigation, as the navigator reports it: one made over the
   * current layout holds, and a layout voids it, from its request until the
   * navigation is restored onto it.
   */
  const createNavigationOverCurrentLayout = (
    x: number,
    triggeredBy: Navigation["triggeredBy"] = "user",
  ): NavigationAgainstCurrentLayout => ({
    navigation: {
      id: Symbol(),
      position: new SpinePosition({ x, y: 0 }),
      triggeredBy,
    },
    holdsOnCurrentLayout: true,
  })
  const navigationAgainstCurrentLayout = new BehaviorSubject(
    createNavigationOverCurrentLayout(0),
  )
  const navigateOverCurrentLayout = (
    ...parameters: Parameters<typeof createNavigationOverCurrentLayout>
  ) => {
    navigationAgainstCurrentLayout.next(
      createNavigationOverCurrentLayout(...parameters),
    )
  }
  const voidNavigation = () => {
    navigationAgainstCurrentLayout.next({
      ...navigationAgainstCurrentLayout.value,
      holdsOnCurrentLayout: false,
    })
  }

  const loader = new SpineItemsLoader(
    context,
    bookContext,
    spineItemsManager,
    spine,
    settings,
    viewport,
    navigationAgainstCurrentLayout,
  )

  cleanup = () => {
    loader.destroy()
    context.destroy()
    settings.destroy()
    viewport.destroy()
    navigationAgainstCurrentLayout.complete()
    spineLayoutState.complete()
  }

  return {
    loader,
    items,
    navigateOverCurrentLayout,
    voidNavigation,
    requestLayoutFrom: (spineItemIndex: number) => {
      spineLayoutState.next({ firstItemIndexAwaitingLayout: spineItemIndex })
    },
    publishPages: () => {
      spineLayoutState.next({ firstItemIndexAwaitingLayout: undefined })
    },
    getVisibleSpineItemsFromSlice,
    clearCalls: () => {
      vi.clearAllMocks()
    },
  }
}

describe("SpineItemsLoader", () => {
  describe("Given a viewport that shows the book away from the navigation's position", () => {
    /**
     * Transformed, as by a zoom, the viewport shows another part of the book
     * than its own size at the navigation's position. Here it shows
     * the second item, where the navigation is on the first.
     */
    it("loads the items the viewport shows", async () => {
      const {
        items: [item0, item1],
      } = createHarness({
        getVisibleSlice: (position) =>
          ViewportSlicePosition.from({
            x: position.x + 100,
            y: position.y,
            width: 100,
            height: 100,
          }),
        getVisibleRange: ({ x }) =>
          x < 100
            ? { beginIndex: 0, endIndex: 0 }
            : { beginIndex: 1, endIndex: 1 },
      })

      await waitFor(LOADER_DEBOUNCE_MS)

      expect(item1?.load).toHaveBeenCalled()
      expect(item0?.unload).toHaveBeenCalled()
      expect(item0?.load).not.toHaveBeenCalled()
    })
  })

  describe("Given a layout that changes what the viewport shows without a position change", () => {
    it("reloads visible spine items from what the viewport shows once the navigation is restored onto it", async () => {
      let visibleRange = { beginIndex: 0, endIndex: 0 }
      const {
        items: [item0, item1],
        navigateOverCurrentLayout,
        getVisibleSpineItemsFromSlice,
        clearCalls,
      } = createHarness({ getVisibleRange: () => visibleRange })

      await waitFor(LOADER_DEBOUNCE_MS)

      expect(item0?.load).toHaveBeenCalled()
      expect(item1?.unload).toHaveBeenCalled()

      clearCalls()
      visibleRange = { beginIndex: 1, endIndex: 1 }

      navigateOverCurrentLayout(0, "restoration")

      await waitFor(LOADER_DEBOUNCE_MS)

      expect(getVisibleSpineItemsFromSlice).toHaveBeenCalled()
      expect(item0?.unload).toHaveBeenCalled()
      expect(item1?.load).toHaveBeenCalled()
    })
  })

  describe("Given a layout in progress", () => {
    /**
     * A layout moves the items, then the navigation is restored onto them.
     * Until then the latest navigation does not hold on the current layout:
     * its position and the items' places disagree. Here the position still
     * names the first item while the second has taken its place.
     */
    it("neither loads nor unloads while the latest navigation does not hold on the current layout, then measures from the one that does", async () => {
      const {
        items: [item0, item1],
        navigateOverCurrentLayout,
        voidNavigation,
        clearCalls,
      } = createHarness({
        getVisibleRange: ({ x }) =>
          x === 0
            ? { beginIndex: 0, endIndex: 0 }
            : { beginIndex: 1, endIndex: 1 },
      })

      await waitFor(LOADER_DEBOUNCE_MS)
      clearCalls()

      // A layout is requested, which voids the navigation and asks the loader
      // to measure again, then runs long enough for its debounce to run.
      voidNavigation()
      await waitFor(LOADER_DEBOUNCE_MS)

      for (const item of [item0, item1]) {
        expect(item?.load).not.toHaveBeenCalled()
        expect(item?.unload).not.toHaveBeenCalled()
      }

      // The navigation is restored where the second item now is.
      navigateOverCurrentLayout(100, "restoration")
      await waitFor(LOADER_DEBOUNCE_MS)

      expect(item1?.load).toHaveBeenCalled()
      expect(item0?.unload).toHaveBeenCalled()
      expect(item0?.load).not.toHaveBeenCalled()
    })
  })

  describe("Given a layout of an item in view, the navigation holding", () => {
    /**
     * Zoomed out, the viewport shows more items than the navigation holds
     * over. A layout of one of those leaves the navigation holding, while the
     * place of that item and of the ones after it are unknown. Here the
     * second item comes into view as it is laid out again.
     */
    it("neither loads nor unloads until that layout is done, then measures", async () => {
      let visibleRange = { beginIndex: 0, endIndex: 0 }
      const {
        items: [item0, item1],
        requestLayoutFrom,
        publishPages,
        navigateOverCurrentLayout,
        clearCalls,
      } = createHarness({ getVisibleRange: () => visibleRange })

      await waitFor(LOADER_DEBOUNCE_MS)
      clearCalls()

      visibleRange = { beginIndex: 0, endIndex: 1 }
      requestLayoutFrom(1)
      navigateOverCurrentLayout(0)
      await waitFor(LOADER_DEBOUNCE_MS)

      for (const item of [item0, item1]) {
        expect(item?.load).not.toHaveBeenCalled()
        expect(item?.unload).not.toHaveBeenCalled()
      }

      publishPages()
      await waitFor(LOADER_DEBOUNCE_MS)

      expect(item1?.load).toHaveBeenCalled()
      expect(item0?.unload).not.toHaveBeenCalled()
    })

    it("measures at once when only items after the ones in view await layout", async () => {
      const {
        items: [item0, item1],
        requestLayoutFrom,
        navigateOverCurrentLayout,
        clearCalls,
      } = createHarness({
        getVisibleRange: () => ({ beginIndex: 0, endIndex: 0 }),
      })

      await waitFor(LOADER_DEBOUNCE_MS)
      clearCalls()

      requestLayoutFrom(1)
      navigateOverCurrentLayout(0)
      await waitFor(LOADER_DEBOUNCE_MS)

      expect(item0?.load).toHaveBeenCalled()
      expect(item1?.unload).toHaveBeenCalled()
    })
  })

  describe("Given a spine item held loaded outside the window", () => {
    it("loads it along with the window, and unloads it once released", async () => {
      const {
        loader,
        items: [item0, item1],
        clearCalls,
      } = createHarness({
        getVisibleRange: () => ({ beginIndex: 0, endIndex: 0 }),
      })

      await waitFor(LOADER_DEBOUNCE_MS)
      clearCalls()

      const release = loader.keepLoaded(1)
      await waitFor(LOADER_DEBOUNCE_MS)

      expect(item1?.load).toHaveBeenCalled()
      expect(item1?.unload).not.toHaveBeenCalled()
      expect(item0?.load).toHaveBeenCalled()
      expect(item0?.unload).not.toHaveBeenCalled()

      clearCalls()
      release()
      await waitFor(LOADER_DEBOUNCE_MS)

      expect(item1?.unload).toHaveBeenCalled()
    })

    it("keeps it loaded until every hold is released, a release called twice releasing once", async () => {
      const {
        loader,
        items: [, item1],
        navigateOverCurrentLayout,
        clearCalls,
      } = createHarness({
        getVisibleRange: () => ({ beginIndex: 0, endIndex: 0 }),
      })

      const releaseFirstHold = loader.keepLoaded(1)
      const releaseSecondHold = loader.keepLoaded(1)
      await waitFor(LOADER_DEBOUNCE_MS)
      clearCalls()

      releaseFirstHold()
      releaseFirstHold()
      // The window is measured again, the second hold still standing.
      navigateOverCurrentLayout(0)
      await waitFor(LOADER_DEBOUNCE_MS)

      expect(item1?.unload).not.toHaveBeenCalled()
      expect(item1?.load).toHaveBeenCalled()

      clearCalls()
      releaseSecondHold()
      await waitFor(LOADER_DEBOUNCE_MS)

      expect(item1?.unload).toHaveBeenCalled()
    })
  })
})
