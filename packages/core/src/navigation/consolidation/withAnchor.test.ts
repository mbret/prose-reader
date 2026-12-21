import { firstValueFrom, of } from "rxjs"
import { describe, expect, it, vi } from "vitest"
import type { BookContext } from "../../book/BookContext.ts"
import type { CfiManager } from "../../cfi/index.ts"
import { type ProseParsedCfi, parseCfi } from "../../cfi/parse.ts"
import type { Spine } from "../../spine/Spine.ts"
import type { DocumentLoadStatus } from "../../spineItem/renderer/DocumentRenderer.ts"
import {
  createTestManifest,
  createTestManifestSpineItems,
  parseTestCfi,
} from "../../tests/utils.ts"
import type {
  InternalNavigationAnchor,
  InternalNavigationAnchorPlace,
  InternalNavigationEntry,
} from "../types.ts"
import { withAnchor } from "./withAnchor.ts"

const itemStart = "epubcfi(/6/2[0]!)"
const pageText = "epubcfi(/6/2[0]!/4/2/1:0)"
const textElsewhere = "epubcfi(/6/2[0]!/4/8/1:0)"
const textElsewherePlace: InternalNavigationAnchorPlace = {
  parsedCfi: parseTestCfi(textElsewhere),
  isPageElement: false,
  scrollDistancePastPlace: 0,
}

/**
 * Two items holding half the book each. The page at any position is the
 * second of the first item's four, so it starts an eighth into the book. A
 * cfi resolves onto the fourth, as the second page of a spread would.
 */
const manifest = createTestManifest({
  spineItems: createTestManifestSpineItems([
    { progressionWeight: 0.5 },
    { progressionWeight: 0.5 },
  ]),
})
const expectedPageStartProgression = 0.125
const expectedCfiPageStartProgression = 0.375

/**
 * The spine and pages this step reads, held in whatever state a test needs:
 * a pending layout that can change the item or none that can, an item ready
 * or not, or in error. The page at any position has a first visible node
 * unless `hasFirstVisibleNode` is false, so only the step's own guards can
 * keep the page from being read.
 */
const createSpine = ({
  isLayoutCurrentForItem = true,
  isReady = true,
  loadStatus = "loaded",
  firstVisibleNodeType = Node.TEXT_NODE,
  hasFirstVisibleNode = true,
}: {
  isLayoutCurrentForItem?: boolean
  isReady?: boolean
  loadStatus?: DocumentLoadStatus
  firstVisibleNodeType?: number
  hasFirstVisibleNode?: boolean
} = {}) => {
  const item = { index: 0 }
  const spineItem = {
    item,
    index: 0,
    pageGeometry: { numberOfPages: 4 },
    value: { isReady, loadStatus },
  }
  const spine = {
    isLayoutCurrentFor: () => isLayoutCurrentForItem,
    spineItemsManager: {
      get: () => spineItem,
    },
    locator: {
      getSpineItemPageIndexFromNode: () => 3,
      getFirstNodeShownAtPosition: () => undefined,
      getVisiblePageEdgesFromPosition: () => ({
        begin: { spineItem, pageIndex: 1 },
        end: { spineItem, pageIndex: 1 },
      }),
    },
    pages: {
      fromSpineItemPageIndex: () => ({
        pageIndex: 1,
        firstVisibleNode: hasFirstVisibleNode
          ? { node: { nodeType: firstVisibleNodeType }, offset: 0 }
          : undefined,
      }),
    },
  }
  const cfi = {
    generateCfiForPage: (
      _item: unknown,
      page: { firstVisibleNode: unknown },
    ) => (page.firstVisibleNode ? pageText : itemStart),
    generateRootCfi: () => itemStart,
    parseCfi: vi.fn(parseCfi),
    resolveCfi: vi.fn((_parsedCfi: ProseParsedCfi | undefined) => ({
      node: {},
      offset: 0,
      spineItem,
    })),
  }

  return {
    // The step only reads the members above, so a partial spine, cfi manager
    // and book context stand in for the real ones.
    spine: spine as unknown as Spine,
    cfi: cfi as unknown as CfiManager,
    bookContext: { manifest } as unknown as BookContext,
    readsOfCfi: cfi.parseCfi,
    resolutionsOfCfi: cfi.resolveCfi,
  }
}

const consolidateAnchor = (
  navigation: Partial<InternalNavigationEntry>,
  context: ReturnType<typeof createSpine>,
  { awaitsDocument = false }: { awaitsDocument?: boolean } = {},
) =>
  firstValueFrom(
    of({
      awaitsDocument,
      navigation: {
        target: { type: "position", value: { x: 0, y: 0 } },
        position: { x: 0, y: 0 },
        spineItem: 0,
        ...navigation,
        // A navigation entry carries far more; the step reads only these.
      } as InternalNavigationEntry,
    }).pipe(withAnchor(context)),
  ).then(({ navigation }) => navigation.anchor)

/** The start of the navigation's item, the first of two, while no place is known. */
const standIn: InternalNavigationAnchor = {
  cfi: itemStart,
  percentageEstimateOfBook: 0,
  state: "standIn",
  place: undefined,
}

/** The place a cfi target names in the first item, as its resolver read it. */
const targetPlace: Extract<InternalNavigationAnchor, { state: "targetPlace" }> =
  {
    cfi: textElsewhere,
    percentageEstimateOfBook: 0,
    state: "targetPlace",
    place: textElsewherePlace,
  }

describe("withAnchor", () => {
  it("is the first character of the page at the navigation's position, and where that page starts in the book", async () => {
    expect(await consolidateAnchor({}, createSpine())).toEqual({
      cfi: pageText,
      percentageEstimateOfBook: expectedPageStartProgression,
      state: "final",
      place: {
        parsedCfi: parseCfi(pageText),
        isPageElement: false,
        scrollDistancePastPlace: 0,
      },
    })
  })

  it("holds the read that the cfi manager, which runs the cfi hooks, makes of the cfi of the page", async () => {
    const spine = createSpine()

    const anchor = await consolidateAnchor({}, spine)

    expect(spine.readsOfCfi).toHaveBeenCalledExactlyOnceWith(pageText)
    expect(anchor?.place?.parsedCfi).toBe(
      spine.readsOfCfi.mock.results[0]?.value,
    )
  })

  it("names no place on a page that shows no node, whose cfi names only its item", async () => {
    expect(
      await consolidateAnchor({}, createSpine({ hasFirstVisibleNode: false })),
    ).toEqual({
      cfi: itemStart,
      percentageEstimateOfBook: expectedPageStartProgression,
      state: "final",
      place: undefined,
    })
  })

  it("is the element the page at the navigation's position starts with, where no text shows first, and says so", async () => {
    expect(
      await consolidateAnchor(
        {},
        createSpine({ firstVisibleNodeType: Node.ELEMENT_NODE }),
      ),
    ).toEqual({
      cfi: pageText,
      percentageEstimateOfBook: expectedPageStartProgression,
      state: "final",
      place: {
        parsedCfi: parseCfi(pageText),
        isPageElement: true,
        scrollDistancePastPlace: 0,
      },
    })
  })

  it("stands in at its item's start while a pending layout can change its item, rather than taking a page of the one being replaced", async () => {
    /**
     * Pages are published a few frames after a layout pass. Until then they
     * still describe the layout being replaced, while positions already
     * follow the new one: the page they give for a position holds other text.
     */
    expect(
      await consolidateAnchor(
        {},
        createSpine({ isLayoutCurrentForItem: false }),
      ),
    ).toEqual(standIn)
  })

  it("keeps a target's place unresolved while a pending layout can change its item", async () => {
    /**
     * Its page is measured in the item's document, which that layout lays
     * out again.
     */
    expect(
      await consolidateAnchor(
        { anchor: targetPlace },
        createSpine({ isLayoutCurrentForItem: false }),
      ),
    ).toEqual(targetPlace)
  })

  it("stands in at its item's start while the item is not ready", async () => {
    expect(
      await consolidateAnchor({}, createSpine({ isReady: false })),
    ).toEqual(standIn)
  })

  it("stands in at its item's start while its target waits for a document, even with a page laid out at its position", async () => {
    /**
     * The page that shows first at the start of an item not loaded yet can be
     * another item's. Taking its text would stop the target from being
     * resolved once its own item loads.
     */
    expect(
      await consolidateAnchor({}, createSpine(), { awaitsDocument: true }),
    ).toEqual(standIn)
  })

  it("keeps a final position in the text for the rest of the navigation", async () => {
    /**
     * A restoration lands on the page holding the position. Taking that
     * page's own first character would restore to the page before at the
     * next relayout.
     */
    const anchor: InternalNavigationAnchor = {
      cfi: textElsewhere,
      percentageEstimateOfBook: 0.25,
      state: "final",
      place: textElsewherePlace,
    }

    expect(await consolidateAnchor({ anchor }, createSpine())).toEqual(anchor)
  })

  it("keeps a position found on a page without text, rather than finding it again", async () => {
    /**
     * A pre-paginated page has no first visible character, so its position is
     * its item. Finding it again at every restoration would follow the
     * spread: after a rotation the page shown first can be the other one.
     */
    const anchor: InternalNavigationAnchor = {
      cfi: itemStart,
      percentageEstimateOfBook: 0,
      state: "final",
      place: undefined,
    }

    expect(await consolidateAnchor({ anchor }, createSpine())).toEqual(anchor)
  })

  it("makes a target's position final once its page is laid out, with where that page is in the book", async () => {
    /**
     * A cfi target names its position before its item is laid out, when
     * nothing tells how far into the book the page holding it is. The first
     * consolidation that lands on that page finds it, from the page the cfi
     * resolves to: the navigation's position is a spread's first page, and
     * the cfi can be on the second.
     */
    expect(
      await consolidateAnchor(
        { anchor: targetPlace },
        createSpine({ isReady: false }),
      ),
    ).toEqual(targetPlace)
    expect(
      await consolidateAnchor({ anchor: targetPlace }, createSpine()),
    ).toEqual({
      cfi: textElsewhere,
      percentageEstimateOfBook: expectedCfiPageStartProgression,
      state: "final",
      place: textElsewherePlace,
    })
  })

  it("finds the page holding a target's place from the read the anchor holds, and reads no cfi", async () => {
    /**
     * A restoration after each layout consolidates the anchor again, until
     * the page holding the target's place is laid out.
     */
    const spine = createSpine()

    await consolidateAnchor({ anchor: targetPlace }, spine)

    expect(spine.readsOfCfi).not.toHaveBeenCalled()
    expect(spine.resolutionsOfCfi).toHaveBeenCalledTimes(1)
    expect(spine.resolutionsOfCfi.mock.calls[0]?.[0]).toBe(
      targetPlace.place.parsedCfi,
    )
  })

  describe("once the item the navigation goes to has failed to load", () => {
    // An item whose load failed is not ready.
    const failedItem: Parameters<typeof createSpine>[0] = {
      isReady: false,
      loadStatus: "error",
    }

    it("ends in error at the item's start while no place is known", async () => {
      expect(await consolidateAnchor({}, createSpine(failedItem))).toEqual({
        ...standIn,
        state: "error",
      })
    })

    it("ends in error at the target's place, found before the load failed", async () => {
      expect(
        await consolidateAnchor(
          { anchor: targetPlace },
          createSpine(failedItem),
        ),
      ).toEqual({ ...targetPlace, state: "error" })
    })

    it("keeps the anchor in error for the rest of the navigation, even once the item is ready", async () => {
      const anchor: InternalNavigationAnchor = { ...standIn, state: "error" }

      expect(await consolidateAnchor({ anchor }, createSpine())).toEqual(anchor)
    })
  })
})
