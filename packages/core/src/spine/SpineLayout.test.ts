import type { Manifest } from "@prose-reader/shared"
import { BehaviorSubject, EMPTY, firstValueFrom, of, Subject } from "rxjs"
import { describe, expect, it, vi } from "vitest"
import { BookContext } from "../book/BookContext.ts"
import { Context } from "../context/Context.ts"
import { HookManager } from "../hooks/HookManager.ts"
import { ReaderSettingsManager } from "../settings/ReaderSettingsManager.ts"
import type { SpineItem } from "../spineItem/SpineItem.ts"
import {
  createTestManifest,
  createTestManifestSpineItems,
  recordUnhandledErrors,
  waitFor,
} from "../tests/utils.ts"
import { Viewport } from "../viewport/Viewport.ts"
import type { LayoutInputs } from "./LayoutInputs.ts"
import { SpineItemsManager } from "./SpineItemsManager.ts"
import { SpineItemsObserver } from "./SpineItemsObserver.ts"
import { SpineLayout } from "./SpineLayout.ts"

/** Gives the element of the viewport a new size, as a resize does. */
const resizeViewport = (
  viewport: Viewport,
  { width, height }: { width: number; height: number },
) => {
  vi.spyOn(viewport.value.element, "clientWidth", "get").mockReturnValue(width)
  vi.spyOn(viewport.value.element, "clientHeight", "get").mockReturnValue(
    height,
  )
}

/**
 * A spine layout of `items`, and what it is built on, in a viewport of
 * `viewportSize`.
 */
const createTestSpineLayout = ({
  items = 1,
  manifest,
  initialSettings = {},
  viewportSize = { height: 100, width: 100 },
}: {
  items?: Parameters<typeof createTestManifestSpineItems>[0]
  manifest?: Partial<Manifest>
  initialSettings?: ConstructorParameters<typeof ReaderSettingsManager>[0]
  viewportSize?: { height: number; width: number }
} = {}) => {
  const context = new Context()
  const bookContext = new BookContext({
    manifest: createTestManifest({
      ...manifest,
      spineItems: createTestManifestSpineItems(items),
    }),
  })
  const bookContext$ = new BehaviorSubject(bookContext)
  const settings = new ReaderSettingsManager(initialSettings, bookContext$)
  const hookManager = new HookManager()
  const viewport = new Viewport(context)
  const spineItemsManager = new SpineItemsManager(
    context,
    bookContext,
    settings,
    hookManager,
    viewport,
  )
  const spineItemsObserver = new SpineItemsObserver(spineItemsManager)
  const spineLayout = new SpineLayout(
    spineItemsManager,
    spineItemsObserver,
    bookContext,
    settings,
    viewport,
  )

  resizeViewport(viewport, viewportSize)

  const destroy = () => {
    spineLayout.destroy()
    spineItemsManager.destroy()
    viewport.destroy()
    settings.destroy()
    bookContext.destroy()
    context.destroy()
  }

  return {
    context,
    bookContext,
    destroy,
    hookManager,
    settings,
    spineItemsManager,
    spineLayout,
    viewport,
  }
}

const createSpreadModeTestEnvironment = ({
  pageHeight,
  pageWidth,
  readingDirection,
  items,
}: {
  pageHeight: number
  pageWidth: number
  readingDirection: Manifest["readingDirection"]
  items: Array<Partial<Manifest["spineItems"][number]> | undefined>
}) => {
  const { destroy, hookManager, spineLayout } = createTestSpineLayout({
    items,
    manifest: {
      filename: "",
      title: "",
      readingDirection,
      renditionLayout: "pre-paginated",
      renditionSpread: "auto",
    },
    initialSettings: { spreadMode: "always" },
    viewportSize: { height: pageHeight, width: pageWidth * 2 },
  })
  const layoutRequests: Array<{
    blankPagePosition: "before" | "after" | "none"
    id: string
    minimumWidth: number
  }> = []

  hookManager.register(
    "item.onBeforeLayout",
    ({ blankPagePosition, spineItem, minimumWidth }) => {
      layoutRequests.push({
        blankPagePosition,
        id: spineItem.item.id,
        minimumWidth,
      })
    },
  )

  return {
    destroy,
    layoutRequests,
    spineLayout,
  }
}

type ItemSize = { height: number; width: number }

/**
 * Every item's renderer layout stays pending until the test completes it, so a
 * pass can be superseded while only part of the spine has been laid out. The
 * rest of the item's layout runs: it sizes the item's container, rounding up
 * to whole pages of 100 by 100, and updates the item's state.
 */
const createDeferredSpineLayout = (numberOfItems: number) => {
  const {
    bookContext,
    destroy,
    hookManager,
    settings,
    spineItemsManager,
    spineLayout,
    viewport,
  } = createTestSpineLayout({
    items: numberOfItems,
  })

  // An item asked to lay out again drops the layout it had pending, so only
  // the newest one per item can complete.
  const pendingLayouts: (Subject<ItemSize> | undefined)[] =
    spineItemsManager.items.map(() => undefined)
  const layoutsStarted = spineItemsManager.items.map(() => 0)
  const layoutInputsOfLastLayouts: (LayoutInputs | undefined)[] =
    spineItemsManager.items.map(() => undefined)

  spineItemsManager.items.forEach((item, itemIndex) => {
    vi.spyOn(item.renderer, "onLayout").mockImplementation(
      ({ layoutInputs }) => {
        const result = new Subject<ItemSize>()

        pendingLayouts[itemIndex] = result
        layoutsStarted[itemIndex] = (layoutsStarted[itemIndex] ?? 0) + 1
        layoutInputsOfLastLayouts[itemIndex] = layoutInputs

        return result
      },
    )
  })

  const takePendingLayout = (itemIndex: number) => {
    const result = pendingLayouts[itemIndex]

    if (!result) throw new Error(`No pending layout for item ${itemIndex}`)

    pendingLayouts[itemIndex] = undefined

    return result
  }

  const completeItemLayout = (itemIndex: number, size: ItemSize) => {
    const result = takePendingLayout(itemIndex)

    result.next(size)
    result.complete()
  }

  const failItemLayout = (itemIndex: number, error: Error) => {
    takePendingLayout(itemIndex).error(error)
  }

  /**
   * Completes, in spine order, the layout of every item that has one pending
   * once the items before it complete theirs.
   */
  const completePendingItemLayouts = (size: ItemSize) => {
    pendingLayouts.forEach((_, itemIndex) => {
      if (pendingLayouts[itemIndex]) completeItemLayout(itemIndex, size)
    })
  }

  const widths = () =>
    spineItemsManager.items.map(
      (_, itemIndex) =>
        spineLayout.getSpineItemSpineLayoutInfo(itemIndex).width,
    )

  const lefts = () =>
    spineItemsManager.items.map(
      (_, itemIndex) => spineLayout.getSpineItemSpineLayoutInfo(itemIndex).left,
    )

  const tops = () =>
    spineItemsManager.items.map(
      (_, itemIndex) => spineLayout.getSpineItemSpineLayoutInfo(itemIndex).top,
    )

  /** The page size the renderer of each item last laid it out for. */
  const pageSizesOfLastLayouts = () =>
    layoutInputsOfLastLayouts.map((layoutInputs) => layoutInputs?.pageSize)

  /** Where each item's container is, which its last layout wrote. */
  const containerLefts = () =>
    spineItemsManager.items.map(({ element }) =>
      Number.parseFloat(element.style.left),
    )

  /** How many times each item has been asked to lay out. */
  const itemLayoutsStarted = () => [...layoutsStarted]

  const dirtyFlags = () =>
    spineItemsManager.items.map((item) => item.value.isDirty)

  /** Lays every item out at the same size, in one completed pass. */
  const layOutSpine = async (size: ItemSize) => {
    const passDone = firstValueFrom(spineLayout.layout$)

    spineLayout.layout({ immediate: true })
    spineItemsManager.items.forEach((_, itemIndex) => {
      completeItemLayout(itemIndex, size)
    })

    await passDone
  }

  return {
    completeItemLayout,
    completePendingItemLayouts,
    containerLefts,
    bookContext,
    destroy,
    dirtyFlags,
    failItemLayout,
    hookManager,
    itemLayoutsStarted,
    items: spineItemsManager.items,
    layOutSpine,
    lefts,
    pageSizesOfLastLayouts,
    settings,
    spineLayout,
    tops,
    viewport,
    widths,
  }
}

/** Requests a layout of the spine, and waits for its pass to complete. */
const layOutAndWait = async (spineLayout: SpineLayout) => {
  const passDone = firstValueFrom(spineLayout.layout$)

  spineLayout.layout({ immediate: true })

  await passDone
}

/** Each stage the layout goes through, and `error` if its state errors. */
const recordLayoutStages = (spineLayout: SpineLayout) => {
  const stages: string[] = []

  spineLayout.lifecycle$.subscribe({
    next: ({ stage }) => {
      stages.push(stage)
    },
    error: () => {
      stages.push("error")
    },
  })

  return stages
}

/** The number of frames on the call stack where it is called. */
const getCallStackDepth = () => {
  const { stackTraceLimit } = Error

  Error.stackTraceLimit = Number.POSITIVE_INFINITY

  const depth = new Error().stack?.split("\n").length ?? 0

  Error.stackTraceLimit = stackTraceLimit

  return depth
}

describe("SpineLayout", () => {
  it("debounces regular external layout requests", async () => {
    vi.useFakeTimers()
    const { destroy, spineLayout } = createTestSpineLayout()

    try {
      const layoutDone = firstValueFrom(spineLayout.layout$)

      spineLayout.layout()

      expect(spineLayout.getSpineItemSpineLayoutInfo(0).width).toBe(0)

      await vi.advanceTimersByTimeAsync(49)

      expect(spineLayout.getSpineItemSpineLayoutInfo(0).width).toBe(0)

      await vi.advanceTimersByTimeAsync(1)
      await layoutDone

      expect(spineLayout.getSpineItemSpineLayoutInfo(0).width).toBe(100)
    } finally {
      destroy()
      vi.useRealTimers()
    }
  })

  it("runs immediate external layout requests without the debounce delay", async () => {
    const { destroy, spineLayout } = createTestSpineLayout()

    try {
      const layoutDone = firstValueFrom(spineLayout.layout$)

      spineLayout.layout({ immediate: true })
      await layoutDone

      expect(spineLayout.getSpineItemSpineLayoutInfo(0).width).toBe(100)
    } finally {
      destroy()
    }
  })

  it("announces that a pass starts once the wait of its request is over, before it asks an item to lay out", async () => {
    vi.useFakeTimers()
    const { completeItemLayout, destroy, itemLayoutsStarted, spineLayout } =
      createDeferredSpineLayout(2)

    try {
      const stages: { stage: string; itemLayoutsStarted: number[] }[] = []

      spineLayout.lifecycle$.subscribe(({ stage }) => {
        stages.push({ stage, itemLayoutsStarted: itemLayoutsStarted() })
      })

      spineLayout.layout()

      expect(stages).toEqual([
        { stage: "requested", itemLayoutsStarted: [0, 0] },
      ])

      await vi.advanceTimersByTimeAsync(50)

      // The first item is asked to lay out right after the announcement.
      expect(stages).toEqual([
        { stage: "requested", itemLayoutsStarted: [0, 0] },
        { stage: "layingOut", itemLayoutsStarted: [0, 0] },
      ])
      expect(itemLayoutsStarted()).toEqual([1, 0])

      completeItemLayout(0, { height: 100, width: 100 })
      completeItemLayout(1, { height: 100, width: 100 })

      expect(stages.map(({ stage }) => stage)).toEqual([
        "requested",
        "layingOut",
        "laidOut",
      ])
    } finally {
      destroy()
      vi.useRealTimers()
    }
  })

  it("does not publish item layouts until the whole pass completes", async () => {
    const { completeItemLayout, destroy, spineLayout, widths } =
      createDeferredSpineLayout(3)

    try {
      spineLayout.layout({ immediate: true })

      completeItemLayout(0, { height: 100, width: 100 })
      completeItemLayout(1, { height: 100, width: 100 })

      // Two of three items are laid out. Nothing is published yet, so readers
      // still see the previous layout rather than a half updated one.
      expect(widths()).toEqual([0, 0, 0])

      const layoutDone = firstValueFrom(spineLayout.layout$)

      completeItemLayout(2, { height: 100, width: 100 })
      await layoutDone

      expect(widths()).toEqual([100, 100, 100])
    } finally {
      destroy()
    }
  })

  it("keeps the last completed layout readable while a new pass is in flight", async () => {
    const { completeItemLayout, destroy, layOutSpine, spineLayout, widths } =
      createDeferredSpineLayout(3)

    try {
      await layOutSpine({ height: 100, width: 100 })

      expect(widths()).toEqual([100, 100, 100])

      // A new pass lays out part of the spine. Until it completes, readers keep
      // seeing the previous layout instead of a mix of the two.
      spineLayout.layout({ immediate: true })
      completeItemLayout(0, { height: 100, width: 200 })
      completeItemLayout(1, { height: 100, width: 200 })

      expect(widths()).toEqual([100, 100, 100])

      // That pass is superseded before completing, so its item layouts are
      // discarded rather than published alongside the next pass's.
      const lastPassDone = firstValueFrom(spineLayout.layout$)

      spineLayout.layout({ immediate: true })
      completeItemLayout(0, { height: 100, width: 300 })
      completeItemLayout(1, { height: 100, width: 300 })
      completeItemLayout(2, { height: 100, width: 300 })
      await lastPassDone

      expect(widths()).toEqual([300, 300, 300])
    } finally {
      destroy()
    }
  })

  it("gives the box of every item as the last completed pass laid them out", async () => {
    const { completeItemLayout, destroy, layOutSpine, spineLayout } =
      createDeferredSpineLayout(3)

    try {
      expect(spineLayout.boundingBox).toBeUndefined()

      const passDone = firstValueFrom(spineLayout.layout$)

      spineLayout.layout({ immediate: true })
      completeItemLayout(0, { height: 100, width: 100 })
      completeItemLayout(1, { height: 300, width: 100 })
      completeItemLayout(2, { height: 100, width: 100 })
      await passDone

      // The item before the last is the tallest.
      expect(spineLayout.boundingBox).toMatchObject({
        left: 0,
        right: 300,
        top: 0,
        bottom: 300,
        width: 300,
        height: 300,
      })

      // A pass in flight leaves the box of the last completed one.
      spineLayout.layout({ immediate: true })
      completeItemLayout(0, { height: 100, width: 100 })
      completeItemLayout(1, { height: 100, width: 100 })

      expect(spineLayout.boundingBox).toMatchObject({ right: 300, bottom: 300 })

      completeItemLayout(2, { height: 100, width: 100 })

      expect(spineLayout.boundingBox).toMatchObject({ right: 300, bottom: 100 })

      await layOutSpine({ height: 100, width: 200 })

      expect(spineLayout.boundingBox).toMatchObject({ right: 600, bottom: 100 })
    } finally {
      destroy()
    }
  })

  it("gives a box that reaches left of the first screen in a right-to-left book", async () => {
    const { destroy, spineLayout } = createTestSpineLayout({
      items: 3,
      manifest: { readingDirection: "rtl" },
    })

    try {
      await layOutAndWait(spineLayout)

      const lefts = [0, 1, 2].map(
        (itemIndex) => spineLayout.getSpineItemSpineLayoutInfo(itemIndex).left,
      )

      expect(lefts).toEqual([0, -100, -200])
      expect(spineLayout.boundingBox).toMatchObject({
        left: -200,
        right: 100,
        top: 0,
        bottom: 100,
        width: 300,
      })
    } finally {
      destroy()
    }
  })

  it("gives the box of a right-to-left spread that scrolls, whose last item is on the right half", async () => {
    const { destroy, spineLayout } = createTestSpineLayout({
      items: [
        { renditionLayout: "pre-paginated" },
        { renditionLayout: "pre-paginated" },
      ],
      manifest: {
        readingDirection: "rtl",
        renditionLayout: "pre-paginated",
        renditionSpread: "auto",
      },
      initialSettings: { spreadMode: "always", pageTurnMode: "scrollable" },
      viewportSize: { height: 100, width: 200 },
    })

    try {
      await layOutAndWait(spineLayout)

      const lefts = [0, 1].map(
        (itemIndex) => spineLayout.getSpineItemSpineLayoutInfo(itemIndex).left,
      )

      // A vertical page turn places the items of a spread from the left.
      expect(lefts).toEqual([0, 100])
      expect(spineLayout.boundingBox).toMatchObject({ left: 0, right: 200 })
    } finally {
      destroy()
    }
  })

  it("lays out an item whose load ended and the items it moves, and keeps the layouts of the items before it", async () => {
    const {
      completeItemLayout,
      destroy,
      dirtyFlags,
      itemLayoutsStarted,
      items,
      layOutSpine,
      lefts,
      spineLayout,
      widths,
    } = createDeferredSpineLayout(3)

    try {
      await layOutSpine({ height: 100, width: 100 })

      items[1]?.load()
      await vi.waitFor(() => expect(itemLayoutsStarted()).toEqual([1, 2, 1]))

      /**
       * The first item is kept, so this pass never marks it dirty. The third
       * one awaits a layout only once the second one moves it.
       */
      expect(dirtyFlags()).toEqual([false, true, false])

      const passDone = firstValueFrom(spineLayout.layout$)

      completeItemLayout(1, { height: 100, width: 200 })
      expect(dirtyFlags()).toEqual([false, false, true])
      completeItemLayout(2, { height: 100, width: 100 })
      await passDone

      // An item's place depends on the items before it only, so the first item
      // is not laid out again, and the next ones start where it ends.
      expect(itemLayoutsStarted()).toEqual([1, 2, 2])
      expect(widths()).toEqual([100, 200, 100])
      expect(lefts()).toEqual([0, 100, 300])
      expect(dirtyFlags()).toEqual([false, false, false])
    } finally {
      destroy()
    }
  })

  it("keeps the layout a cancelled pass gave an item, and lays out the items after it from where it ends", async () => {
    const {
      completeItemLayout,
      destroy,
      itemLayoutsStarted,
      items,
      layOutSpine,
      lefts,
      spineLayout,
      widths,
    } = createDeferredSpineLayout(3)

    try {
      await layOutSpine({ height: 100, width: 100 })

      // A pass for the second item's load lays it out, then waits on the third.
      items[1]?.load()
      await vi.waitFor(() => expect(itemLayoutsStarted()).toEqual([1, 2, 1]))
      completeItemLayout(1, { height: 100, width: 200 })

      /**
       * The third item's load cancels that pass, whose layout of the second
       * item was never published. The second item's container holds that
       * layout all the same, so the next pass keeps it, and lays the third
       * item out from where the second one ends now, not from where it ended
       * before it changed.
       */
      items[2]?.load()
      await vi.waitFor(() => expect(itemLayoutsStarted()).toEqual([1, 2, 3]))

      const passDone = firstValueFrom(spineLayout.layout$)

      completeItemLayout(2, { height: 100, width: 100 })
      await passDone

      expect(itemLayoutsStarted()).toEqual([1, 2, 3])
      expect(widths()).toEqual([100, 200, 100])
      expect(lefts()).toEqual([0, 100, 300])
    } finally {
      destroy()
    }
  })

  it("lays out every item a reader layout changed when an item's load cancels its pass", async () => {
    const {
      completeItemLayout,
      destroy,
      dirtyFlags,
      itemLayoutsStarted,
      items,
      layOutSpine,
      lefts,
      spineLayout,
      widths,
    } = createDeferredSpineLayout(3)

    try {
      await layOutSpine({ height: 100, width: 100 })

      /**
       * The pass of the reader layout lays the first item out, at the size it
       * had, then waits on the second.
       */
      spineLayout.layout({ immediate: true })
      expect(itemLayoutsStarted(), "the layouts of each item").toEqual([
        2, 1, 1,
      ])
      completeItemLayout(0, { height: 100, width: 100 })
      expect(itemLayoutsStarted(), "the layouts of each item").toEqual([
        2, 2, 1,
      ])

      /**
       * The third item's load cancels that pass. The second item is dirty,
       * since its layout did not complete, and so is the third, since its load
       * ended. The pass of the load lays them out, although nothing moves
       * them. The first item keeps the layout the cancelled pass gave it.
       */
      items[2]?.load()
      await vi.waitFor(() => expect(items[2]?.value.loadStatus).toBe("loaded"))
      await vi.waitFor(() =>
        expect(itemLayoutsStarted(), "the layouts of each item").toEqual([
          2, 3, 1,
        ]),
      )
      expect(dirtyFlags(), "the dirty items").toEqual([false, true, true])

      const passDone = firstValueFrom(spineLayout.layout$)

      completeItemLayout(1, { height: 100, width: 100 })
      completeItemLayout(2, { height: 100, width: 100 })
      await passDone

      expect(itemLayoutsStarted(), "the layouts of each item").toEqual([
        2, 3, 2,
      ])
      expect(widths()).toEqual([100, 100, 100])
      expect(lefts()).toEqual([0, 100, 200])
      // The pass of the load lays the items out with the inputs of the pass
      // it cancels, which the first item keeps.
      expect(
        items.map((item) => item.layoutInputs === spineLayout.layoutInputs),
        "the items laid out with the inputs of the completed pass",
      ).toEqual([true, true, true])
    } finally {
      destroy()
    }
  })

  describe("Given a layout that only the load of an item asks for", () => {
    it("starts its pass once the viewport has stayed free for the delay of its request", async () => {
      vi.useFakeTimers()
      const { bookContext, destroy, items, layOutSpine, spineLayout } =
        createDeferredSpineLayout(2)

      try {
        await layOutSpine({ height: 100, width: 100 })

        const stages = recordLayoutStages(spineLayout)

        items[1]?.load()
        await vi.advanceTimersByTimeAsync(0)

        expect(stages, "the stages once the load ended").toEqual(["requested"])

        // The viewport becomes busy during the delay, as when the user scrolls.
        bookContext.bridgeEvent.viewportActivitySubject.next({ type: "other" })
        await vi.advanceTimersByTimeAsync(1000)

        expect(stages, "the stages while the viewport is busy").toEqual([
          "requested",
        ])

        // Free for less than the delay, then busy: the delay starts again.
        bookContext.bridgeEvent.viewportActivitySubject.next({ type: "none" })
        await vi.advanceTimersByTimeAsync(49)
        bookContext.bridgeEvent.viewportActivitySubject.next({ type: "other" })
        await vi.advanceTimersByTimeAsync(1000)

        expect(
          stages,
          "the stages once the viewport is busy a second time",
        ).toEqual(["requested"])

        bookContext.bridgeEvent.viewportActivitySubject.next({ type: "none" })
        await vi.advanceTimersByTimeAsync(49)

        expect(stages, "the stages before the delay is over").toEqual([
          "requested",
        ])

        await vi.advanceTimersByTimeAsync(1)

        expect(stages, "the stages once the delay is over").toEqual([
          "requested",
          "layingOut",
        ])
      } finally {
        destroy()
        vi.useRealTimers()
      }
    })

    it("keeps waiting for a free viewport when the load of another item ends before its pass starts", async () => {
      vi.useFakeTimers()
      const { bookContext, destroy, items, layOutSpine, spineLayout } =
        createDeferredSpineLayout(3)

      try {
        await layOutSpine({ height: 100, width: 100 })

        const stages = recordLayoutStages(spineLayout)

        // Both loads end before the viewport is busy: a renderer holds the
        // end of a load until the viewport is free.
        items[1]?.load()
        await vi.advanceTimersByTimeAsync(10)
        items[2]?.load()
        await vi.advanceTimersByTimeAsync(0)
        bookContext.bridgeEvent.viewportActivitySubject.next({ type: "other" })
        await vi.advanceTimersByTimeAsync(1000)

        expect(stages, "the stages while the viewport is busy").toEqual([
          "requested",
          "requested",
        ])

        bookContext.bridgeEvent.viewportActivitySubject.next({ type: "none" })
        await vi.advanceTimersByTimeAsync(50)

        expect(stages, "the stages once the delay is over").toEqual([
          "requested",
          "requested",
          "layingOut",
        ])
      } finally {
        destroy()
        vi.useRealTimers()
      }
    })
  })

  describe("Given a book that the user scrolls, with its second item at the top of the screen", () => {
    const layOutThenScroll = async () => {
      vi.useFakeTimers()

      const spine = createDeferredSpineLayout(3)
      const { bookContext, items, layOutSpine, spineLayout } = spine

      items[0]?.load()
      await vi.advanceTimersByTimeAsync(0)
      await layOutSpine({ height: 100, width: 100 })
      bookContext.bridgeEvent.viewportActivitySubject.next({
        type: "userScroll",
        firstSpineItemFreeToResize: 1,
      })

      return {
        ...spine,
        stages: recordLayoutStages(spineLayout),
        endScroll: () => {
          bookContext.bridgeEvent.viewportActivitySubject.next({ type: "none" })
        },
      }
    }

    it("starts the pass that an item after it asks for during the scroll", async () => {
      const { destroy, items, stages } = await layOutThenScroll()

      try {
        items[2]?.load()
        await vi.advanceTimersByTimeAsync(50)

        expect(stages).toEqual(["requested", "layingOut"])
      } finally {
        destroy()
        vi.useRealTimers()
      }
    })

    it("starts the pass that only an item before it asks for once the scroll is over", async () => {
      const { destroy, endScroll, items, stages } = await layOutThenScroll()

      try {
        items[0]?.unload()
        await vi.advanceTimersByTimeAsync(1000)

        expect(stages, "the stages during the scroll").toEqual(["requested"])

        endScroll()
        await vi.advanceTimersByTimeAsync(50)

        expect(stages, "the stages after the scroll").toEqual([
          "requested",
          "layingOut",
        ])
      } finally {
        destroy()
        vi.useRealTimers()
      }
    })

    it.each([
      {
        order: "an item after it, then an item before it",
        askInOrder: [
          (items: readonly SpineItem[]) => items[2]?.load(),
          (items: readonly SpineItem[]) => items[0]?.unload(),
        ],
      },
      {
        order: "an item before it, then an item after it",
        askInOrder: [
          (items: readonly SpineItem[]) => items[0]?.unload(),
          (items: readonly SpineItem[]) => items[2]?.load(),
        ],
      },
    ])(
      "starts the pass that $order ask for during the scroll",
      async ({ askInOrder }) => {
        const { destroy, items, stages } = await layOutThenScroll()

        try {
          for (const askForPass of askInOrder) {
            askForPass(items)
            await vi.advanceTimersByTimeAsync(10)
          }

          await vi.advanceTimersByTimeAsync(50)

          expect(stages).toEqual(["requested", "requested", "layingOut"])
        } finally {
          destroy()
          vi.useRealTimers()
        }
      },
    )
  })

  describe("Given a layout that the load of an item asks for, after a pass that started and did not complete", () => {
    it("does not wait for a free viewport when it cancels that pass", async () => {
      vi.useFakeTimers()
      const {
        completeItemLayout,
        bookContext,
        destroy,
        items,
        layOutSpine,
        spineLayout,
      } = createDeferredSpineLayout(3)

      try {
        await layOutSpine({ height: 100, width: 100 })

        const stages = recordLayoutStages(spineLayout)

        /**
         * The pass for the load of the second item makes that item wider,
         * then waits on the third one, which it moves.
         */
        items[1]?.load()
        await vi.advanceTimersByTimeAsync(50)
        completeItemLayout(1, { height: 100, width: 300 })

        expect(stages, "the stages once the pass started").toEqual([
          "requested",
          "layingOut",
        ])

        // The load of the third item cancels it, then the viewport is busy.
        items[2]?.load()
        await vi.advanceTimersByTimeAsync(0)
        bookContext.bridgeEvent.viewportActivitySubject.next({ type: "other" })
        await vi.advanceTimersByTimeAsync(50)

        expect(stages, "the stages once the delay is over").toEqual([
          "requested",
          "layingOut",
          "requested",
          "layingOut",
        ])
      } finally {
        destroy()
        vi.useRealTimers()
      }
    })

    it("does not wait for a free viewport when that pass failed", async () => {
      vi.useFakeTimers()
      const unhandledErrors = recordUnhandledErrors()
      const failure = new Error("the pass failed")
      const { bookContext, destroy, spineItemsManager, spineLayout } =
        createTestSpineLayout({ items: 3 })
      const [, secondItem, thirdItem] = spineItemsManager.items

      if (!secondItem || !thirdItem) throw new Error("the spine has no item")

      try {
        await layOutAndWait(spineLayout)

        const stages = recordLayoutStages(spineLayout)

        // Out of the guard of the item's own layout, as a bug of the pass is.
        vi.spyOn(secondItem, "layout").mockImplementationOnce(() => {
          throw failure
        })
        secondItem.load()
        await vi.advanceTimersByTimeAsync(50)

        expect(stages, "the stages once the pass failed").toEqual([
          "requested",
          "layingOut",
          "requested",
        ])

        thirdItem.load()
        await vi.advanceTimersByTimeAsync(0)
        bookContext.bridgeEvent.viewportActivitySubject.next({ type: "other" })
        await vi.advanceTimersByTimeAsync(50)

        expect(stages, "the stages once the delay is over").toEqual([
          "requested",
          "layingOut",
          "requested",
          "requested",
          "layingOut",
          "laidOut",
        ])
        expect(unhandledErrors).toEqual([failure])
      } finally {
        destroy()
        vi.useRealTimers()
      }
    })
  })

  describe("Given a layout of the reader", () => {
    it("does not wait for a free viewport", async () => {
      vi.useFakeTimers()
      const { bookContext, destroy, layOutSpine, spineLayout } =
        createDeferredSpineLayout(2)

      try {
        await layOutSpine({ height: 100, width: 100 })

        const stages = recordLayoutStages(spineLayout)

        bookContext.bridgeEvent.viewportActivitySubject.next({ type: "other" })
        spineLayout.layout()
        await vi.advanceTimersByTimeAsync(50)

        expect(stages, "the stages once the delay is over").toEqual([
          "requested",
          "layingOut",
        ])
      } finally {
        destroy()
        vi.useRealTimers()
      }
    })

    it("does not wait for a free viewport when the load of an item ends before its pass starts", async () => {
      vi.useFakeTimers()
      const { bookContext, destroy, items, layOutSpine, spineLayout } =
        createDeferredSpineLayout(2)

      try {
        await layOutSpine({ height: 100, width: 100 })

        const stages = recordLayoutStages(spineLayout)

        spineLayout.layout()
        items[1]?.load()
        await vi.advanceTimersByTimeAsync(0)

        expect(stages, "the stages once the load ended").toEqual([
          "requested",
          "requested",
        ])

        bookContext.bridgeEvent.viewportActivitySubject.next({ type: "other" })
        await vi.advanceTimersByTimeAsync(50)

        expect(stages, "the stages once the delay is over").toEqual([
          "requested",
          "requested",
          "layingOut",
        ])
      } finally {
        destroy()
        vi.useRealTimers()
      }
    })

    it("gives each item, its hooks and its renderer the inputs of the viewport it measured and of the settings", () => {
      const { destroy, hookManager, settings, spineItemsManager, spineLayout } =
        createTestSpineLayout({ items: 2 })
      const layoutInputsReceived: LayoutInputs[] = []

      hookManager.register("item.onBeforeLayout", ({ layoutInputs }) => {
        layoutInputsReceived.push(layoutInputs)
      })
      hookManager.register("item.onAfterLayout", ({ layoutInputs }) => {
        layoutInputsReceived.push(layoutInputs)
      })
      spineItemsManager.items.forEach((item) => {
        vi.spyOn(item.renderer, "onLayout").mockImplementation(
          ({ layoutInputs }) => {
            layoutInputsReceived.push(layoutInputs)

            return of(undefined)
          },
        )
      })

      try {
        spineLayout.layout({ immediate: true })

        const [layoutInputsOfPass] = layoutInputsReceived

        expect(
          layoutInputsReceived,
          "two hooks and a renderer for each item",
        ).toHaveLength(6)
        expect(
          layoutInputsReceived.every(
            (layoutInputs) => layoutInputs === layoutInputsOfPass,
          ),
          "one inputs object for the pass",
        ).toBe(true)
        expect(layoutInputsOfPass).toEqual({
          viewportSize: { width: 100, height: 100 },
          isSpread: false,
          pageSize: { width: 100, height: 100 },
          settings: settings.values,
        })
        expect(layoutInputsOfPass?.settings).toBe(settings.values)
      } finally {
        destroy()
      }
    })

    it("emits the inputs of its pass as the pass starts and as it completes", () => {
      const { destroy, hookManager, spineLayout } = createTestSpineLayout({
        items: 2,
      })
      const layoutInputsOfItemLayouts: LayoutInputs[] = []
      const layoutInputsAtStart: LayoutInputs[] = []
      const layoutInputsAtCompletion: LayoutInputs[] = []

      hookManager.register("item.onBeforeLayout", ({ layoutInputs }) => {
        layoutInputsOfItemLayouts.push(layoutInputs)
      })
      spineLayout.layoutStart$.subscribe((layoutInputs) => {
        layoutInputsAtStart.push(layoutInputs)
      })
      spineLayout.layout$.subscribe((layoutInputs) => {
        layoutInputsAtCompletion.push(layoutInputs)
      })

      try {
        spineLayout.layout({ immediate: true })

        const [layoutInputsOfPass] = layoutInputsOfItemLayouts

        expect(layoutInputsAtStart).toHaveLength(1)
        expect(layoutInputsAtStart[0]).toBe(layoutInputsOfPass)
        expect(layoutInputsAtCompletion).toHaveLength(1)
        expect(layoutInputsAtCompletion[0]).toBe(layoutInputsOfPass)
        expect(spineLayout.layoutInputs).toBe(layoutInputsOfPass)
      } finally {
        destroy()
      }
    })

    it("places every item of its pass for the settings that the pass started with", async () => {
      const {
        completeItemLayout,
        destroy,
        lefts,
        settings,
        spineLayout,
        tops,
      } = createDeferredSpineLayout(2)

      try {
        const passDone = firstValueFrom(spineLayout.layout$)

        spineLayout.layout({ immediate: true })
        // A change that requests no layout, while the pass lays out the first item.
        settings.update({ pageTurnDirection: "vertical" })
        completeItemLayout(0, { height: 100, width: 100 })
        completeItemLayout(1, { height: 100, width: 100 })
        await passDone

        expect({ lefts: lefts(), tops: tops() }).toEqual({
          lefts: [0, 100],
          tops: [0, 0],
        })
      } finally {
        destroy()
      }
    })

    it("lays the items out for the viewport it measured, when the load of an item cancels it before its pass starts", async () => {
      vi.useFakeTimers()
      const {
        completePendingItemLayouts,
        destroy,
        items,
        layOutSpine,
        pageSizesOfLastLayouts,
        spineLayout,
        viewport,
      } = createDeferredSpineLayout(2)

      try {
        await layOutSpine({ height: 100, width: 100 })

        resizeViewport(viewport, { height: 200, width: 100 })
        spineLayout.layout()
        items[1]?.load()
        await vi.advanceTimersByTimeAsync(50)

        const passDone = firstValueFrom(spineLayout.layout$)

        completePendingItemLayouts({ height: 200, width: 100 })
        await passDone

        expect(pageSizesOfLastLayouts()).toEqual([
          { height: 200, width: 100 },
          { height: 200, width: 100 },
        ])
      } finally {
        destroy()
        vi.useRealTimers()
      }
    })

    it("leaves each item divided into pages at the page size of its last layout until its pass lays it out", async () => {
      const { destroy, items, layOutSpine, spineLayout, viewport } =
        createDeferredSpineLayout(1)

      try {
        await layOutSpine({ height: 100, width: 300 })

        // The request measures the viewport, and its pass waits.
        resizeViewport(viewport, { height: 200, width: 150 })
        spineLayout.layout()

        expect(items[0]?.pageGeometry.numberOfPages).toBe(3)
      } finally {
        destroy()
      }
    })
  })

  it("lays out no item after an item whose load ended without moving them", async () => {
    const {
      completeItemLayout,
      containerLefts,
      destroy,
      dirtyFlags,
      itemLayoutsStarted,
      items,
      layOutSpine,
      lefts,
      spineLayout,
    } = createDeferredSpineLayout(4)

    try {
      await layOutSpine({ height: 100, width: 100 })

      items[1]?.load()
      await vi.waitFor(() =>
        expect(itemLayoutsStarted()[1], "the layouts of the second item").toBe(
          2,
        ),
      )

      const passDone = firstValueFrom(spineLayout.layout$)

      // It keeps its size, as a pre-paginated item does when it loads.
      completeItemLayout(1, { height: 100, width: 100 })

      /**
       * No request changed the items after it, and they start where they
       * started: they are where this pass would put them.
       */
      expect(itemLayoutsStarted(), "the layouts of each item").toEqual([
        1, 2, 1, 1,
      ])

      await passDone

      expect(containerLefts(), "the containers").toEqual(lefts())
      expect(dirtyFlags(), "the dirty items").toEqual([
        false,
        false,
        false,
        false,
      ])
    } finally {
      destroy()
    }
  })

  it("lays out again an item that a cancelled pass moved, once a later pass puts it back where its published layout has it", async () => {
    const {
      completeItemLayout,
      completePendingItemLayouts,
      containerLefts,
      destroy,
      items,
      layOutSpine,
      lefts,
    } = createDeferredSpineLayout(3)

    try {
      await layOutSpine({ height: 100, width: 100 })

      // A pass for the first item's load grows it, which moves the second
      // item, then waits on the third.
      items[0]?.load()
      await vi.waitFor(() => expect(items[0]?.value.loadStatus).toBe("loaded"))
      await vi.waitFor(() => completeItemLayout(0, { height: 100, width: 200 }))
      completeItemLayout(1, { height: 100, width: 100 })

      expect(containerLefts(), "the containers mid-pass").toEqual([0, 200, 200])

      /**
       * The first item's release cancels that pass, whose layouts were never
       * published, and its next pass gives the first item its size back. The
       * second item starts where the published layout has it, but its
       * container holds where the cancelled pass moved it.
       */
      items[0]?.unload()
      await vi.waitFor(() => completeItemLayout(0, { height: 100, width: 100 }))
      completePendingItemLayouts({ height: 100, width: 100 })

      await vi.waitFor(() =>
        expect(lefts(), "the published layout").toEqual([0, 100, 200]),
      )
      expect(containerLefts(), "the containers").toEqual(lefts())
    } finally {
      destroy()
    }
  })

  it("lays out every item for an item's load before any pass completed", async () => {
    const {
      completeItemLayout,
      destroy,
      itemLayoutsStarted,
      items,
      spineLayout,
      widths,
    } = createDeferredSpineLayout(3)

    try {
      // No pass has laid out the first item, so there is no layout to keep.
      items[1]?.load()
      await vi.waitFor(() => expect(itemLayoutsStarted()).toEqual([1, 0, 0]))

      const passDone = firstValueFrom(spineLayout.layout$)

      completeItemLayout(0, { height: 100, width: 100 })
      completeItemLayout(1, { height: 100, width: 100 })
      completeItemLayout(2, { height: 100, width: 100 })
      await passDone

      expect(widths()).toEqual([100, 100, 100])
    } finally {
      destroy()
    }
  })

  it("gives the layout hooks of each item the spine item it lays out", () => {
    const { destroy, hookManager, spineItemsManager, spineLayout } =
      createTestSpineLayout({ items: 3 })
    const spineItemsBeforeLayout: SpineItem[] = []
    const spineItemsAfterLayout: SpineItem[] = []

    hookManager.register("item.onBeforeLayout", ({ spineItem }) => {
      spineItemsBeforeLayout.push(spineItem)
    })
    hookManager.register("item.onAfterLayout", ({ spineItem }) => {
      spineItemsAfterLayout.push(spineItem)
    })

    try {
      spineLayout.layout({ immediate: true })

      // Finds an item only if it is the same object.
      const indexesOf = (spineItems: SpineItem[]) =>
        spineItems.map((spineItem) =>
          spineItemsManager.items.indexOf(spineItem),
        )

      expect(indexesOf(spineItemsBeforeLayout), "before the layout").toEqual([
        0, 1, 2,
      ])
      expect(indexesOf(spineItemsAfterLayout), "after the layout").toEqual([
        0, 1, 2,
      ])
    } finally {
      destroy()
    }
  })

  it("lays out no other item once an item's hook cancels the pass, and leaves that item dirty", () => {
    const { destroy, hookManager, spineItemsManager, spineLayout } =
      createTestSpineLayout({
        items: 4,
      })
    const itemsLaidOut: number[] = []
    let itemsLaidOutWhenCancelled: number[] | undefined

    hookManager.register("item.onBeforeLayout", ({ spineItem }) => {
      itemsLaidOut.push(spineItem.index)
    })
    hookManager.register("item.onAfterLayout", ({ spineItem }) => {
      if (spineItem.index !== 1 || itemsLaidOutWhenCancelled) return

      spineLayout.layout()
      itemsLaidOutWhenCancelled = [...itemsLaidOut]
    })

    try {
      spineLayout.layout({ immediate: true })

      expect(itemsLaidOutWhenCancelled).toEqual([0, 1])
      expect(itemsLaidOut).toEqual(itemsLaidOutWhenCancelled)
      // The layout of the second item did not complete. The pass did not
      // reach the items after it.
      expect(
        spineItemsManager.items.map((item) => item.value.isDirty),
        "the dirty items",
      ).toEqual([false, true, false, false])
    } finally {
      destroy()
    }
  })

  it.each([
    {
      renderers: "every item laid out at once",
      isFirstItemLaidOutLater: false,
    },
    {
      renderers: "the first item laid out later, and the others at once",
      isFirstItemLaidOutLater: true,
    },
  ])(
    "lays each item of a long spine out from the same depth of the call stack, with $renderers",
    async ({ isFirstItemLaidOutLater }) => {
      const { destroy, hookManager, spineItemsManager, spineLayout } =
        createTestSpineLayout({ items: 100 })
      const callStackDepthByItem: number[] = []
      const firstItemLayout = new Subject<ItemSize>()

      hookManager.register("item.onBeforeLayout", ({ spineItem }) => {
        callStackDepthByItem[spineItem.index] = getCallStackDepth()
      })

      if (isFirstItemLaidOutLater) {
        const [firstItem] = spineItemsManager.items

        if (!firstItem) throw new Error("the spine has no item")

        vi.spyOn(firstItem.renderer, "onLayout").mockReturnValue(
          firstItemLayout,
        )
      }

      try {
        const passDone = firstValueFrom(spineLayout.layout$)

        spineLayout.layout({ immediate: true })
        firstItemLayout.next({ height: 100, width: 100 })
        firstItemLayout.complete()
        await passDone

        const [, secondItemDepth = 0] = callStackDepthByItem

        expect(
          (callStackDepthByItem.at(-1) ?? 0) - secondItemDepth,
          "frames the call stack grew by from the second item to the last",
        ).toBe(0)
      } finally {
        destroy()
      }
    },
  )

  describe("Given an item whose layout fails", () => {
    const failure = new Error("the layout failed")

    it.each([
      {
        ending: "throws as it starts",
        arrangeFailure: (failingItem: SpineItem) => {
          vi.spyOn(failingItem.renderer, "onLayout").mockImplementation(() => {
            throw failure
          })
        },
        endFailingItemLayout: () => {},
        reportedErrors: [failure],
      },
      {
        ending: "fails later",
        arrangeFailure: () => {},
        endFailingItemLayout: ({
          failItemLayout,
        }: ReturnType<typeof createDeferredSpineLayout>) => {
          failItemLayout(1, failure)
        },
        reportedErrors: [failure],
      },
    ])(
      "lays it out at one page, and completes the pass, when its renderer $ending",
      async ({ arrangeFailure, endFailingItemLayout, reportedErrors }) => {
        const unhandledErrors = recordUnhandledErrors()
        const spineLayoutEnvironment = createDeferredSpineLayout(3)
        const {
          completeItemLayout,
          destroy,
          itemLayoutsStarted,
          items,
          lefts,
          spineLayout,
          widths,
        } = spineLayoutEnvironment
        const [, failingItem] = items

        if (!failingItem) throw new Error("the spine has no second item")

        arrangeFailure(failingItem)

        try {
          const passDone = firstValueFrom(spineLayout.layout$)

          spineLayout.layout({ immediate: true })
          completeItemLayout(0, { height: 100, width: 300 })
          endFailingItemLayout(spineLayoutEnvironment)

          expect(
            itemLayoutsStarted()[2],
            "the layouts of the item after the one that failed",
          ).toBe(1)

          completeItemLayout(2, { height: 100, width: 300 })
          await passDone

          expect(widths()).toEqual([300, 100, 300])
          expect(lefts()).toEqual([0, 300, 400])

          await waitFor(0)

          expect(unhandledErrors).toEqual(reportedErrors)
        } finally {
          destroy()
        }
      },
    )

    it.each(["item.onBeforeLayout", "item.onAfterLayout"] as const)(
      "lays it out at its size, and runs the hooks after it, when its %s hook throws",
      async (hookName) => {
        const unhandledErrors = recordUnhandledErrors()
        const {
          completeItemLayout,
          destroy,
          hookManager,
          itemLayoutsStarted,
          spineLayout,
          widths,
        } = createDeferredSpineLayout(3)
        const itemsOfTheNextHook: number[] = []

        hookManager.register(hookName, ({ spineItem }) => {
          if (spineItem.index === 1) throw failure
        })
        hookManager.register(hookName, ({ spineItem }) => {
          itemsOfTheNextHook.push(spineItem.index)
        })

        try {
          const passDone = firstValueFrom(spineLayout.layout$)

          spineLayout.layout({ immediate: true })

          for (const itemIndex of [0, 1, 2]) {
            expect(
              itemLayoutsStarted()[itemIndex],
              `the layouts of item ${itemIndex}`,
            ).toBe(1)

            completeItemLayout(itemIndex, { height: 100, width: 300 })
          }

          await passDone

          expect(widths()).toEqual([300, 300, 300])
          expect(itemsOfTheNextHook, "the items of the next hook").toEqual([
            0, 1, 2,
          ])

          await waitFor(0)

          expect(unhandledErrors).toEqual([failure])
        } finally {
          destroy()
        }
      },
    )

    it("gives it its minimum width, a whole spread, when its renderer fails in a spread", async () => {
      const unhandledErrors = recordUnhandledErrors()
      const { destroy, spineItemsManager, spineLayout } = createTestSpineLayout(
        {
          items: 3,
          initialSettings: { spreadMode: "always" },
          viewportSize: { height: 100, width: 200 },
        },
      )
      const [, failingItem] = spineItemsManager.items

      if (!failingItem) throw new Error("the spine has no second item")

      vi.spyOn(failingItem.renderer, "onLayout").mockImplementation(() => {
        throw failure
      })

      try {
        await layOutAndWait(spineLayout)

        expect(
          spineLayout.getSpineItemSpineLayoutInfo(1).width,
          "the width of its place",
        ).toBe(200)

        await waitFor(0)

        expect(unhandledErrors).toEqual([failure])
      } finally {
        destroy()
      }
    })

    it("lays it out at one page, and keeps it following its load, when its layout fails outside its renderer", async () => {
      const unhandledErrors = recordUnhandledErrors()
      const { destroy, spineItemsManager, spineLayout } = createTestSpineLayout(
        {
          items: 3,
          initialSettings: { spreadMode: "always" },
          viewportSize: { height: 100, width: 200 },
        },
      )
      const [, failingItem] = spineItemsManager.items

      if (!failingItem) throw new Error("the spine has no second item")

      // A renderer's own getter, read for the spread, fails in the item's
      // layout but outside its renderer's layout, on every layout.
      vi.spyOn(
        failingItem.renderer,
        "renditionLayout",
        "get",
      ).mockImplementation(() => {
        throw failure
      })

      const stages = recordLayoutStages(spineLayout)

      try {
        spineLayout.layout({ immediate: true })

        expect(stages, "the stages of the layout").toEqual([
          "requested",
          "layingOut",
          "laidOut",
        ])

        expect(
          spineLayout.getSpineItemSpineLayoutInfo(1).width,
          "the width of its place",
        ).toBe(100)
        expect(failingItem.value.isDirty, "the item is dirty").toBe(false)

        failingItem.load()

        await vi.waitFor(() => {
          expect(failingItem.value.loadStatus, "the item's load").toBe("loaded")
        })
        await waitFor(0)

        expect(unhandledErrors).toEqual([failure])
      } finally {
        destroy()
      }
    })
  })

  it("goes back to the requested state when its pass fails before laying the items out, and lays the spine out on the next request", async () => {
    const unhandledErrors = recordUnhandledErrors()
    const failure = new Error("the pass failed")
    const { destroy, layOutSpine, spineLayout, viewport } =
      createDeferredSpineLayout(3)
    const stages = recordLayoutStages(spineLayout)

    vi.spyOn(viewport, "measure").mockImplementationOnce(() => {
      throw failure
    })

    try {
      spineLayout.layout({ immediate: true })

      expect(stages, "the stages of the layout").toEqual([
        "requested",
        "requested",
      ])

      await layOutSpine({ height: 100, width: 100 })

      expect(stages, "the stages of the layout").toEqual([
        "requested",
        "requested",
        "requested",
        "layingOut",
        "laidOut",
      ])

      await waitFor(0)

      expect(unhandledErrors).toEqual([failure])
    } finally {
      destroy()
    }
  })

  it.each([
    {
      renderer: "gives two sizes",
      firstItemSizes: of(
        { height: 100, width: 300 },
        { height: 100, width: 500 },
      ),
      firstItemWidth: 300,
    },
    {
      renderer: "completes with no size",
      firstItemSizes: EMPTY,
      firstItemWidth: 100,
    },
  ])(
    "takes one size for an item whose renderer $renderer, for its place and its container",
    async ({ firstItemSizes, firstItemWidth }) => {
      const { destroy, spineItemsManager, spineLayout } = createTestSpineLayout(
        {
          items: 2,
        },
      )
      const [firstItem] = spineItemsManager.items

      if (!firstItem) throw new Error("the spine has no item")

      vi.spyOn(firstItem.renderer, "onLayout").mockReturnValue(firstItemSizes)

      try {
        await layOutAndWait(spineLayout)

        expect(
          spineItemsManager.items.map((_, itemIndex) => {
            const { left, width } =
              spineLayout.getSpineItemSpineLayoutInfo(itemIndex)

            return { left, width }
          }),
          "the places of the items",
        ).toEqual([
          { left: 0, width: firstItemWidth },
          { left: firstItemWidth, width: 100 },
        ])
        expect(firstItem.layoutInfo.width, "the width of its container").toBe(
          firstItemWidth,
        )
      } finally {
        destroy()
      }
    },
  )

  it("goes back to the requested state when its pass fails while laying the items out, and lays the spine out on the next request", async () => {
    const unhandledErrors = recordUnhandledErrors()
    const failure = new Error("the pass failed")
    const { destroy, spineItemsManager, spineLayout } = createTestSpineLayout({
      items: 3,
    })
    const [, secondItem] = spineItemsManager.items
    const stages = recordLayoutStages(spineLayout)

    if (!secondItem) throw new Error("the spine has no second item")

    // Out of the guard of the item's own layout, as a bug of the pass would be.
    vi.spyOn(secondItem, "layout").mockImplementationOnce(() => {
      throw failure
    })

    try {
      spineLayout.layout({ immediate: true })

      expect(stages, "the stages of the layout").toEqual([
        "requested",
        "layingOut",
        "requested",
      ])

      await layOutAndWait(spineLayout)

      expect(stages, "the stages of the layout").toEqual([
        "requested",
        "layingOut",
        "requested",
        "requested",
        "layingOut",
        "laidOut",
      ])

      await waitFor(0)

      expect(unhandledErrors).toEqual([failure])
    } finally {
      destroy()
    }
  })

  it("stops the layout of an item when a newer request cancels its pass, and leaves the item dirty until the newer pass lays it out", async () => {
    const {
      completeItemLayout,
      destroy,
      dirtyFlags,
      hookManager,
      itemLayoutsStarted,
      spineLayout,
      widths,
    } = createDeferredSpineLayout(3)
    const itemsLaidOut: number[] = []

    hookManager.register("item.onAfterLayout", ({ spineItem }) => {
      itemsLaidOut.push(spineItem.index)
    })

    try {
      spineLayout.layout({ immediate: true })
      // Waits before its pass, so the first item's layout ends in between.
      spineLayout.layout()
      completeItemLayout(0, { height: 100, width: 100 })

      expect(itemsLaidOut, "the items laid out").toEqual([])
      // The first pass reached only the first item.
      expect(dirtyFlags(), "the dirty items").toEqual([true, false, false])

      await vi.waitFor(() => {
        expect(itemLayoutsStarted()[0], "the layouts of the first item").toBe(2)
      })

      const passDone = firstValueFrom(spineLayout.layout$)

      for (const itemIndex of [0, 1, 2]) {
        completeItemLayout(itemIndex, { height: 100, width: 200 })
      }

      await passDone

      expect(itemsLaidOut, "the items laid out").toEqual([0, 1, 2])
      expect(dirtyFlags(), "the dirty items").toEqual([false, false, false])
      expect(widths()).toEqual([200, 200, 200])
    } finally {
      destroy()
    }
  })

  it("gives the last item of a pre-paginated book a blank page after it, when it starts a spread alone", async () => {
    const { destroy, layoutRequests, spineLayout } =
      createSpreadModeTestEnvironment({
        pageHeight: 100,
        pageWidth: 100,
        readingDirection: "ltr",
        items: [undefined, undefined, undefined],
      })

    try {
      const layoutDone = firstValueFrom(spineLayout.layout$)

      spineLayout.layout({ immediate: true })
      await layoutDone

      expect(layoutRequests.find(({ id }) => id === "item-2")).toEqual({
        blankPagePosition: "after",
        id: "item-2",
        minimumWidth: 200,
      })
      expect(spineLayout.getSpineItemSpineLayoutInfo(2).width).toBe(200)
    } finally {
      destroy()
    }
  })

  it("keeps RTL right-left spread pairs together after an odd number of pages", async () => {
    const { destroy, layoutRequests, spineLayout } =
      createSpreadModeTestEnvironment({
        pageHeight: 100,
        pageWidth: 100,
        readingDirection: "rtl",
        items: [
          undefined,
          undefined,
          undefined,
          { pageSpreadRight: true, renditionLayout: "pre-paginated" },
          { pageSpreadLeft: true, renditionLayout: "pre-paginated" },
        ],
      })

    try {
      const layoutDone = firstValueFrom(spineLayout.layout$)

      spineLayout.layout({ immediate: true })
      await layoutDone

      expect(layoutRequests.find(({ id }) => id === "item-3")).toEqual({
        blankPagePosition: "before",
        id: "item-3",
        minimumWidth: 200,
      })
      expect(layoutRequests.find(({ id }) => id === "item-4")).toEqual({
        blankPagePosition: "none",
        id: "item-4",
        minimumWidth: 100,
      })
      expect(spineLayout.getSpineItemSpineLayoutInfo(3).width).toBe(200)
      expect(spineLayout.getSpineItemSpineLayoutInfo(4).width).toBe(100)
    } finally {
      destroy()
    }
  })

  it("keeps LTR left-right spread pairs together after an odd number of pages", async () => {
    const { destroy, layoutRequests, spineLayout } =
      createSpreadModeTestEnvironment({
        pageHeight: 100,
        pageWidth: 100,
        readingDirection: "ltr",
        items: [
          undefined,
          undefined,
          undefined,
          { pageSpreadLeft: true, renditionLayout: "pre-paginated" },
          { pageSpreadRight: true, renditionLayout: "pre-paginated" },
        ],
      })

    try {
      const layoutDone = firstValueFrom(spineLayout.layout$)

      spineLayout.layout({ immediate: true })
      await layoutDone

      expect(layoutRequests.find(({ id }) => id === "item-3")).toEqual({
        blankPagePosition: "before",
        id: "item-3",
        minimumWidth: 200,
      })
      expect(layoutRequests.find(({ id }) => id === "item-4")).toEqual({
        blankPagePosition: "none",
        id: "item-4",
        minimumWidth: 100,
      })
      expect(spineLayout.getSpineItemSpineLayoutInfo(3).width).toBe(200)
      expect(spineLayout.getSpineItemSpineLayoutInfo(4).width).toBe(100)
    } finally {
      destroy()
    }
  })
})

describe("Given a spine layout asked whether a viewport size shows a spread", () => {
  const landscape = { width: 800, height: 400 }
  const portrait = { width: 400, height: 800 }

  it("answers for the book and the current spreadMode setting", () => {
    const { destroy, settings, spineLayout } = createTestSpineLayout()

    try {
      expect(spineLayout.wouldSpreadAt(landscape)).toBe(true)
      expect(spineLayout.wouldSpreadAt(portrait)).toBe(false)

      settings.update({ spreadMode: "always" })

      expect(spineLayout.wouldSpreadAt(portrait)).toBe(true)

      settings.update({ spreadMode: "never" })

      expect(spineLayout.wouldSpreadAt(landscape)).toBe(false)
    } finally {
      destroy()
    }
  })

  it("never spreads a book that does not allow it", () => {
    const { destroy, spineLayout } = createTestSpineLayout({
      manifest: { renditionSpread: "none" },
      initialSettings: { spreadMode: "always" },
    })

    try {
      expect(spineLayout.wouldSpreadAt(landscape)).toBe(false)
    } finally {
      destroy()
    }
  })

  it("applies the rule that a layout of the reader applies to the size it measures", () => {
    const { destroy, spineLayout } = createTestSpineLayout({
      viewportSize: landscape,
    })

    try {
      spineLayout.layout({ immediate: true })

      expect(spineLayout.layoutInputs.isSpread).toBe(true)
      expect(spineLayout.layoutInputs.isSpread).toBe(
        spineLayout.wouldSpreadAt(landscape),
      )
    } finally {
      destroy()
    }
  })
})

describe("Given a spine layout asked whether the viewport has a new size", () => {
  it("compares the size of the viewport with the one that the latest layout of the reader measured, while that layout still waits", () => {
    const { destroy, spineLayout, viewport } = createTestSpineLayout({
      viewportSize: { width: 100, height: 100 },
    })

    try {
      spineLayout.layout({ immediate: true })

      expect(spineLayout.hasNewViewportSizeSinceLayout()).toBe(false)

      resizeViewport(viewport, { width: 200, height: 100 })

      expect(spineLayout.hasNewViewportSizeSinceLayout()).toBe(true)

      // measures the viewport at once, and lays the items out 50 ms later
      spineLayout.layout()

      expect(spineLayout.hasNewViewportSizeSinceLayout()).toBe(false)

      // back to the size of the completed layout, while the new one waits
      resizeViewport(viewport, { width: 100, height: 100 })

      expect(spineLayout.layoutInputs.viewportSize).toEqual({
        width: 100,
        height: 100,
      })
      expect(spineLayout.hasNewViewportSizeSinceLayout()).toBe(true)
    } finally {
      destroy()
    }
  })

  it("does not count a viewport with no size as a new size", () => {
    const { destroy, spineLayout, viewport } = createTestSpineLayout()

    try {
      spineLayout.layout({ immediate: true })
      resizeViewport(viewport, { width: 0, height: 0 })

      expect(spineLayout.hasNewViewportSizeSinceLayout()).toBe(false)
    } finally {
      destroy()
    }
  })
})
