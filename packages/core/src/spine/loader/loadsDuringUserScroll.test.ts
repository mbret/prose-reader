// @vitest-environment jsdom
import { EMPTY, firstValueFrom, from, of } from "rxjs"
import { describe, expect, it, vi } from "vitest"
import {
  DocumentRenderer,
  type DocumentRendererParams,
} from "../../spineItem/renderer/DocumentRenderer.ts"
import {
  createPrePaginatedManifest,
  createTestReader,
  defaultTestViewport,
  deliverScrollEvent,
  installReaderTestEnvironment,
  mountTestReader,
  stubElementScrolling,
} from "../../tests/readerHarness.ts"

installReaderTestEnvironment()

const { width: screenWidth, height: screenHeight } = defaultTestViewport

const HEIGHT_OF_LOADED_CHAPTER = 3 * screenHeight

/** How often the browser reports a move of the scroll in these tests. */
const TIME_BETWEEN_MOVES = 50

/**
 * Chapters with the sizes that the html renderer gives them in a book that
 * scrolls: a screen until they load, then as tall as their document. A test
 * can keep some of them from ending their load, until `letLoadsEnd`.
 */
const renderChapters = () => {
  const heldLoads = new Map<number, () => void>()
  const indexesOfChaptersToHold = new Set<number>()

  class ChapterRenderer extends DocumentRenderer {
    onCreateDocument() {
      return of(this.context.document.createElement("div"))
    }

    onLoadDocument() {
      const { index } = this.item

      if (!indexesOfChaptersToHold.has(index)) return EMPTY

      return from(
        new Promise<void>((resolve) => {
          heldLoads.set(index, resolve)
        }),
      )
    }

    onUnload() {}

    onLayout() {
      return of(
        this.value.loadStatus === "loaded"
          ? { width: screenWidth, height: HEIGHT_OF_LOADED_CHAPTER }
          : undefined,
      )
    }

    onRenderHeadless() {
      return EMPTY
    }

    getDocumentFrame() {
      return undefined
    }
  }

  return {
    getRenderer: () => (props: DocumentRendererParams) =>
      new ChapterRenderer(props),
    holdLoadOfChapter: (index: number) => {
      indexesOfChaptersToHold.add(index)
    },
    letLoadsEnd: () => {
      heldLoads.forEach((letLoadEnd) => {
        letLoadEnd()
      })
    },
  }
}

const openBookOfTenChapters = async ({
  chapterIndexesToHold = [],
  openOnChapter = 0,
}: {
  chapterIndexesToHold?: number[]
  openOnChapter?: number
} = {}) => {
  vi.useFakeTimers()

  const { scrollToCalls } = stubElementScrolling()
  const { getRenderer, holdLoadOfChapter, letLoadsEnd } = renderChapters()

  chapterIndexesToHold.forEach(holdLoadOfChapter)

  const reader = createTestReader({
    manifest: createPrePaginatedManifest({
      pageSpreads: Array.from({ length: 10 }, () => undefined),
    }),
    getRenderer,
    pageTurnMode: "scrollable",
    numberOfAdjacentSpineItemToPreLoad: 1,
    target: { type: "spineItem", value: openOnChapter },
  })

  mountTestReader(reader)
  await vi.advanceTimersByTimeAsync(1000)

  const { element: scrollElement } =
    reader.book.navigator.scrollNavigationController.value

  if (!scrollElement) throw new Error("the reader has no scroll element")

  scrollToCalls.length = 0

  const getChapter = (index: number) => {
    const chapter = reader.book.spineItemsManager.get(index)

    if (!chapter) throw new Error(`the book has no chapter ${index}`)

    return chapter
  }

  /** Scrolls as the user does, one move after the other without a pause. */
  const scrollWithoutPause = async ({
    distancePerMove,
    numberOfMoves,
  }: {
    distancePerMove: number
    numberOfMoves: number
  }) => {
    for (let move = 0; move < numberOfMoves; move += 1) {
      scrollElement.scrollTop += distancePerMove
      deliverScrollEvent(scrollElement)
      await vi.advanceTimersByTimeAsync(TIME_BETWEEN_MOVES)
    }
  }

  return {
    reader,
    scrollElement,
    scrollToCalls,
    letLoadsEnd,
    getChapter,
    getTopOfChapter: (index: number) =>
      reader.book.spine.getSpineItemSpineLayoutInfo(index).top,
    getHeightOfChapter: (index: number) =>
      reader.book.spine.getSpineItemSpineLayoutInfo(index).height,
    scrollWithoutPause,
    isScrollInProgress: () => firstValueFrom(reader.navigation.isLocked$),
    waitForEndOfScroll: () => vi.advanceTimersByTimeAsync(1000),
  }
}

type Book = Awaited<ReturnType<typeof openBookOfTenChapters>>

describe("Given a book that scrolls, with the chapter after the one on screen loaded", () => {
  describe("When the user scrolls down past them without a pause", () => {
    it("loads the chapters the scroll comes to and lays them out, and releases the ones it leaves", async () => {
      const {
        getChapter,
        getTopOfChapter,
        getHeightOfChapter,
        scrollElement,
        scrollWithoutPause,
        isScrollInProgress,
      } = await openBookOfTenChapters()

      expect(getChapter(1).value.isReady).toBe(true)
      expect(getChapter(2).value.loadStatus).toBe("idle")

      await scrollWithoutPause({ distancePerMove: 50, numberOfMoves: 60 })

      expect(await isScrollInProgress()).toBe(true)
      expect(scrollElement.scrollTop).toBe(getTopOfChapter(5))
      expect(getChapter(5).value.isReady).toBe(true)
      expect(getHeightOfChapter(5)).toBe(HEIGHT_OF_LOADED_CHAPTER)
      expect(getChapter(6).value.isReady).toBe(true)
      expect(getChapter(2).value.loadStatus).toBe("idle")
    })

    it("never scrolls the book itself", async () => {
      const { scrollToCalls, scrollWithoutPause, waitForEndOfScroll } =
        await openBookOfTenChapters()

      await scrollWithoutPause({ distancePerMove: 50, numberOfMoves: 60 })
      await waitForEndOfScroll()

      expect(scrollToCalls).toEqual([])
    })
  })

  describe("When the user scrolls past a chapter in less time than the reader waits before it loads", () => {
    it("does not load that chapter", async () => {
      const { reader, scrollWithoutPause, waitForEndOfScroll, getChapter } =
        await openBookOfTenChapters()
      const chaptersLoaded = new Set<number>()

      reader.book.spine.spineItemsObserver.itemLoadStatusChange$.subscribe(
        ({ item, loadStatus }) => {
          if (loadStatus === "loading") chaptersLoaded.add(item.index)
        },
      )

      // Past the two loaded chapters, then a screen, a chapter, at each move.
      await scrollWithoutPause({
        distancePerMove: 2 * HEIGHT_OF_LOADED_CHAPTER,
        numberOfMoves: 1,
      })
      await scrollWithoutPause({
        distancePerMove: screenHeight,
        numberOfMoves: 6,
      })

      expect([...chaptersLoaded]).toEqual([])

      await waitForEndOfScroll()

      expect(getChapter(8).value.isReady).toBe(true)
      expect(chaptersLoaded.has(4)).toBe(false)
    })
  })
})

describe("Given a book that scrolls, with the chapters around the one on screen still loading", () => {
  const openOnChapterWithTheOnesAroundItLoading = () =>
    openBookOfTenChapters({ openOnChapter: 5, chapterIndexesToHold: [4, 6] })

  describe("When their loads end while the user scrolls", () => {
    it("lays the one after it out during the scroll, and the one before it once the scroll is over", async () => {
      const {
        getChapter,
        getHeightOfChapter,
        getTopOfChapter,
        letLoadsEnd,
        scrollElement,
        scrollToCalls,
        scrollWithoutPause,
        isScrollInProgress,
        waitForEndOfScroll,
      } = await openOnChapterWithTheOnesAroundItLoading()

      await scrollWithoutPause({ distancePerMove: 5, numberOfMoves: 1 })
      letLoadsEnd()
      await scrollWithoutPause({ distancePerMove: 5, numberOfMoves: 9 })

      expect(await isScrollInProgress()).toBe(true)
      expect(getChapter(6).value.isReady).toBe(true)
      expect(getHeightOfChapter(6)).toBe(HEIGHT_OF_LOADED_CHAPTER)
      expect(getChapter(4).value.loadStatus).toBe("loading")
      expect(getHeightOfChapter(4)).toBe(screenHeight)
      expect(scrollToCalls).toEqual([])

      await waitForEndOfScroll()

      expect(getChapter(4).value.isReady).toBe(true)
      expect(getHeightOfChapter(4)).toBe(HEIGHT_OF_LOADED_CHAPTER)
      expect(scrollElement.scrollTop).toBe(getTopOfChapter(5) + 50)
    })
  })

  describe("When the user scrolls down into the one after it, and its load ends during the scroll", () => {
    it("lays it out during the scroll, and shows the same distance from its start", async () => {
      const {
        getChapter,
        getHeightOfChapter,
        getTopOfChapter,
        letLoadsEnd,
        scrollElement,
        scrollWithoutPause,
        isScrollInProgress,
      } = await openOnChapterWithTheOnesAroundItLoading()

      await scrollWithoutPause({
        distancePerMove: HEIGHT_OF_LOADED_CHAPTER + 20,
        numberOfMoves: 1,
      })
      letLoadsEnd()
      await scrollWithoutPause({ distancePerMove: 5, numberOfMoves: 4 })

      expect(await isScrollInProgress()).toBe(true)
      expect(getChapter(6).value.isReady).toBe(true)
      expect(getHeightOfChapter(6)).toBe(HEIGHT_OF_LOADED_CHAPTER)
      expect(scrollElement.scrollTop).toBe(getTopOfChapter(6) + 40)
    })
  })

  describe("When the user scrolls up into the one before it, and its load ends during the scroll", () => {
    it("lays it out once the scroll is over, and shows the same distance from its end", async () => {
      const {
        getChapter,
        getHeightOfChapter,
        getTopOfChapter,
        letLoadsEnd,
        scrollElement,
        scrollToCalls,
        scrollWithoutPause,
        isScrollInProgress,
        waitForEndOfScroll,
      } = await openOnChapterWithTheOnesAroundItLoading()

      await scrollWithoutPause({ distancePerMove: -20, numberOfMoves: 1 })
      letLoadsEnd()
      await scrollWithoutPause({ distancePerMove: -5, numberOfMoves: 4 })

      expect(await isScrollInProgress()).toBe(true)
      expect(getHeightOfChapter(4)).toBe(screenHeight)
      expect(scrollToCalls).toEqual([])

      await waitForEndOfScroll()

      expect(getChapter(4).value.isReady).toBe(true)
      expect(getHeightOfChapter(4)).toBe(HEIGHT_OF_LOADED_CHAPTER)
      expect(scrollElement.scrollTop).toBe(getTopOfChapter(5) - 40)
    })
  })

  describe("When their loads end while the app holds the navigation lock", () => {
    it.each([
      { latestNavigation: "the one that opened the book" },
      {
        latestNavigation: "a scroll of the user that is over",
        navigate: async ({ scrollWithoutPause, waitForEndOfScroll }: Book) => {
          await scrollWithoutPause({ distancePerMove: 5, numberOfMoves: 1 })
          await waitForEndOfScroll()
        },
      },
      {
        latestNavigation: "a scroll of the user that ends under the lock",
        navigate: ({ scrollWithoutPause }: Book) =>
          scrollWithoutPause({ distancePerMove: 5, numberOfMoves: 1 }),
      },
      {
        latestNavigation: "one that the app makes under the lock",
        navigateUnderLock: ({ reader }: Book) => {
          reader.navigation.goToSpineItem({ indexOrId: 5 })
        },
      },
    ])(
      "lays neither out until the app releases it, when the latest navigation is $latestNavigation",
      async ({ navigate, navigateUnderLock }) => {
        const book = await openOnChapterWithTheOnesAroundItLoading()
        const { reader, getChapter, letLoadsEnd } = book

        await navigate?.(book)

        const release = reader.navigation.lock()

        navigateUnderLock?.(book)
        letLoadsEnd()
        await vi.advanceTimersByTimeAsync(1000)

        expect(getChapter(4).value.isReady).toBe(false)
        expect(getChapter(6).value.isReady).toBe(false)

        release()
        await vi.advanceTimersByTimeAsync(1000)

        expect(getChapter(4).value.isReady).toBe(true)
        expect(getChapter(6).value.isReady).toBe(true)
      },
    )
  })
})
