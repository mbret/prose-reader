import { serialize } from "@prose-reader/cfi"
import { describe, expect, it } from "vitest"
import type { BookContext } from "../../book/BookContext.ts"
import { generateCfiForSpineItemPage } from "../../cfi/generate.ts"
import type { CfiManager } from "../../cfi/index.ts"
import { type ProseParsedCfi, parseCfi } from "../../cfi/parse.ts"
import type { ReaderSettingsManager } from "../../settings/ReaderSettingsManager.ts"
import type { SpineLocator } from "../../spine/locator/SpineLocator.ts"
import type { SpineItemsManager } from "../../spine/SpineItemsManager.ts"
import { SpinePosition } from "../../spine/types.ts"
import type { DocumentLoadStatus } from "../../spineItem/renderer/DocumentRenderer.ts"
import { createTestManifest } from "../../tests/utils.ts"
import type { NavigationResolver } from "../resolvers/NavigationResolver.ts"
import type { InternalNavigationEntry, NavigationTarget } from "../types.ts"
import { createTargetResolvers } from "./createTargetResolvers.ts"
import type { TargetResolution } from "./types.ts"

const itemStart = "epubcfi(/6/2[0]!)"
const text = "epubcfi(/6/2[0]!/4/8/1:0)"
// A path no node of the document has, as a saved position can once the book
// changed.
const nothing = "epubcfi(/6/2[0]!/4/999/1:0)"

/** The note's place, in the book's first item, whose start is its own. */
const notePlace = {
  cfi: text,
  percentageEstimateOfBook: 0,
  state: "targetPlace",
  place: {
    parsedCfi: parseCfi(text),
    isPageElement: false,
    scrollDistancePastPlace: 0,
  },
}

/** The item's document, holding the element a selector finds. */
const document = new DOMParser().parseFromString(
  `<html><body><p id="note">A note</p></body></html>`,
  "text/html",
)

const createResolvers = ({
  loadStatus = "loaded",
  hasDocument = true,
  resolvedCfis = [],
}: {
  loadStatus?: DocumentLoadStatus
  // An item rendered without a document, such as audio, has none.
  hasDocument?: boolean
  /** Receives each cfi the resolvers resolve, in order. */
  resolvedCfis?: string[]
} = {}) => {
  const navigationResolver = {
    clampPositionInSpine: (position: SpinePosition) => position,
    getNavigationForNode: () => new SpinePosition({ x: 0, y: 0 }),
  }
  const loadedDocument =
    hasDocument && loadStatus === "loaded" ? document : undefined
  const spineItem = {
    item: { index: 0, href: "0.xhtml" },
    index: 0,
    value: { loadStatus },
    loadedDocument,
  }
  const cfi = {
    parseCfi,
    // `text` names the note, in the document the item shows.
    resolveCfi: (parsedCfi: ProseParsedCfi) => {
      const resolvedCfi = serialize(parsedCfi.parsed)

      resolvedCfis.push(resolvedCfi)

      return {
        node:
          loadedDocument && resolvedCfi === text
            ? loadedDocument.getElementById("note")
            : null,
        spineItem,
      }
    },
    generateRootCfi: () => itemStart,
    // The note itself has the cfi `text`. Any other place has the cfi core
    // generates for it.
    generateCfiForSpineItemPage: ({
      spineItem,
      pageNode,
    }: Parameters<typeof generateCfiForSpineItemPage>[0]) =>
      pageNode.node === document.getElementById("note") &&
      pageNode.offset === undefined
        ? text
        : generateCfiForSpineItemPage({ spineItem, pageNode }),
  }
  const spineItemsManager = { get: () => spineItem }
  const settings = { values: { computedPageTurnDirection: "horizontal" } }

  return createTargetResolvers({
    // The resolvers only read the members above, so partial objects stand in
    // for the real ones.
    navigationResolver: navigationResolver as unknown as NavigationResolver,
    cfi: cfi as unknown as CfiManager,
    settings: settings as unknown as ReaderSettingsManager,
    spineItemsManager: spineItemsManager as unknown as SpineItemsManager,
    // Only read in a book that scrolls, which this one is not.
    spineLocator: {} as unknown as SpineLocator,
    bookContext: { manifest: createTestManifest() } as unknown as BookContext,
    getNavigationVisibleArea: () => ({ width: 100, height: 100 }),
  })
}

const previousNavigation = {
  position: new SpinePosition({ x: 0, y: 0 }),
  // A navigation entry carries far more; the resolvers read only these.
} as InternalNavigationEntry

const resolve = (
  target: NavigationTarget,
  options?: Parameters<typeof createResolvers>[0],
): TargetResolution => {
  const resolvers = createResolvers(options)
  const context = { previousNavigation }

  switch (target.type) {
    case "position":
      return resolvers.position(target.value, context)
    case "spineItem":
      return resolvers.spineItem(target.value, context)
    case "cfi":
      return resolvers.cfi(target.value, context)
    case "selector":
      return resolvers.selector(target.value, context)
  }
}

const note: NavigationTarget = {
  type: "selector",
  value: {
    spineItem: 0,
    find: (document) => {
      const node = document.getElementById("note")

      return node ? { node } : undefined
    },
  },
}

describe("target resolvers", () => {
  it("anchor a cfi navigation at the cfi, once its document shows it names a place", () => {
    expect(resolve({ type: "cfi", value: text })).toMatchObject({
      anchor: notePlace,
      awaitsDocument: false,
    })
  })

  it.each<[string, string, DocumentLoadStatus]>([
    ["one naming a place", text, "loading"],
    ["one naming nothing", nothing, "loading"],
    ["one naming a place", text, "unloading"],
  ])(
    "leave a cfi into an item not loaded without an anchor, %s, while it is %s, awaiting the item for restorations to resolve it again",
    (_, value, loadStatus) => {
      /**
       * Nothing shows yet where the cfi leads, to a place or nowhere, and
       * the document leaving no longer shows it: as for a selector, the
       * navigation has no place until the item is loaded.
       */
      expect(resolve({ type: "cfi", value }, { loadStatus })).toMatchObject({
        spineItem: 0,
        anchor: undefined,
        awaitsDocument: true,
      })
    },
  )

  it("leave a cfi into a loaded item without a document to be anchored at the page it lands on", () => {
    // No document will ever show where it leads, so it does not wait for one.
    expect(
      resolve({ type: "cfi", value: text }, { hasDocument: false }),
    ).toMatchObject({ anchor: undefined, awaitsDocument: false })
  })

  it("leave a cfi naming nothing in its loaded document to be anchored at the page it lands on", () => {
    expect(resolve({ type: "cfi", value: nothing })).toMatchObject({
      spineItem: 0,
      anchor: undefined,
      awaitsDocument: false,
    })
  })

  it.each<DocumentLoadStatus>(["loaded", "loading"])(
    "leave a cfi naming only an item to be anchored at the page it lands on, %s",
    (loadStatus) => {
      // A book reopened at a saved item start lands on the item's first page,
      // with nothing to look for in its document.
      expect(
        resolve({ type: "cfi", value: itemStart }, { loadStatus }),
      ).toMatchObject({ anchor: undefined, awaitsDocument: false })
    },
  )

  it("anchor a selector navigation at the cfi of what it finds", () => {
    expect(resolve(note).anchor).toEqual(notePlace)
  })

  it("leave a selector awaiting the document of an item not loaded, without an anchor, for restorations to try again", () => {
    expect(resolve(note, { loadStatus: "loading" })).toMatchObject({
      spineItem: 0,
      anchor: undefined,
      awaitsDocument: true,
    })
  })

  it("leave a selector awaiting the document of an item being unloaded, rather than looking in the document leaving", () => {
    /**
     * The document leaving is no longer the one the item shows, and what the
     * selector would find in it goes with it: the next load's is the one to
     * look in.
     */
    expect(resolve(note, { loadStatus: "unloading" })).toMatchObject({
      spineItem: 0,
      anchor: undefined,
      awaitsDocument: true,
    })
  })

  it("leave a selector into a loaded item without a document to be anchored at the page it lands on", () => {
    // No document will ever show where it leads, so it does not wait for one.
    expect(resolve(note, { hasDocument: false })).toMatchObject({
      spineItem: 0,
      anchor: undefined,
      awaitsDocument: false,
    })
  })

  it("take a selector that throws as finding nothing, rather than failing the navigation", () => {
    const throwing: NavigationTarget = {
      type: "selector",
      value: {
        spineItem: 0,
        find: () => {
          throw new Error("a bug in the selector")
        },
      },
    }

    expect(resolve(throwing)).toMatchObject({
      spineItem: 0,
      anchor: undefined,
      awaitsDocument: false,
    })
  })

  it("take a selector that finds a place no cfi names as finding nothing, rather than failing the navigation", () => {
    const outsideTheNote: NavigationTarget = {
      type: "selector",
      value: {
        spineItem: 0,
        find: (document) => {
          const node = document.getElementById("note")

          // The note holds one text node, so it has no child index 5
          return node ? { node, offset: 5 } : undefined
        },
      },
    }
    const resolvedCfis: string[] = []

    expect(resolve(outsideTheNote, { resolvedCfis })).toMatchObject({
      spineItem: 0,
      anchor: undefined,
      awaitsDocument: false,
    })
    expect(resolvedCfis).toEqual([itemStart])
  })

  it("no longer wait for a document a selector did not find anything in", () => {
    const missing: NavigationTarget = {
      type: "selector",
      value: { spineItem: 0, find: () => undefined },
    }

    // The item start then anchors at the page it lands on, like a root cfi.
    expect(resolve(missing)).toMatchObject({
      anchor: undefined,
      awaitsDocument: false,
    })
  })

  it.each<[string, NavigationTarget, boolean]>([
    ["a cfi", { type: "cfi", value: text }, false],
    ["a selector", note, false],
    [
      "a position",
      { type: "position", value: new SpinePosition({ x: 10, y: 0 }) },
      true,
    ],
    ["a spine item", { type: "spineItem", value: 0 }, true],
  ])(
    "tell whether %s snaps to the page it falls on, or goes exactly to its position",
    (_, target, snapToPage) => {
      expect(resolve(target).snapToPage).toBe(snapToPage)
    },
  )
})
