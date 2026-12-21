import type { ProseParsedCfi } from "../cfi/parse.ts"
import type { LayoutInputs } from "../spine/LayoutInputs.ts"
import type { SpinePosition, UnboundSpinePosition } from "../spine/types.ts"
import type {
  SpineItemPosition,
  UnboundSpineItemPagePosition,
} from "../spineItem/types.ts"

export type SpineBoundary = "start" | "end"

export type NavigationVisibleArea = {
  width: number
  height: number
}

/**
 * Each type of target a navigation can ask for, and the value it carries. A
 * navigation whose target names nothing in the book, such as a spine item the
 * book does not have, is ignored.
 */
export type NavigationTargetValues = {
  /** A position in the spine, clamped to it. */
  position: SpinePosition | UnboundSpinePosition
  /** The start of a spine item, by index or id. */
  spineItem: number | string
  /**
   * A cfi. One that can't be read names nothing in the book. One whose path
   * leads to nothing in its spine item's document goes to the start of the
   * item.
   */
  cfi: string
  /**
   * A place in a spine item's document, which `find` looks for once the
   * document is there. Until then the navigation goes to the start of the
   * item, and each restoration tries again.
   *
   * `find` runs synchronously inside the navigation, and may be called
   * several times, or not at all when the reader navigates elsewhere first.
   * Keep it quick and free of side effects, and do not modify the document.
   * One that throws finds nothing, as does one that gives a place no cfi
   * names, such as an offset past the end of its node.
   */
  selector: {
    spineItem: number | string
    find: (document: Document) => NodePosition | undefined
  }
}

/**
 * A place in a document: a node, and an offset in it as in a DOM range. In
 * text, the offset is the number of characters before the place. In an
 * element, it is the index of the child the place is before. Without an
 * offset, the place is the node itself.
 *
 * In an image or a video, `spatial` is the place in the picture, as a CFI
 * gives it (EPUB CFI 3.1.6): `[x, y]`, in percent of its width and its height,
 * from its top left corner.
 */
export type NodePosition = {
  node: Node
  offset?: number
  spatial?: [x: number, y: number]
}

export type NavigationTargetType = keyof NavigationTargetValues

/**
 * What a navigation asks for: exactly one target, of one type.
 */
export type NavigationTarget<
  Type extends NavigationTargetType = NavigationTargetType,
> = {
  [T in Type]: {
    type: T
    value: NavigationTargetValues[T]
  }
}[Type]

export type UserNavigationEntry<Target = NavigationTarget> = {
  target: Target
  animation?: boolean | "turn" | "snap"
  type?: "api" | "scroll"
}

/**
 * The targets a reader's `navigate` accepts: the ones of core, and those the
 * enhancers it was built with add.
 */
export type NavigationTargetOf<Reader> = Reader extends {
  navigation: { navigate: (to: UserNavigationEntry<infer Target>) => void }
}
  ? Target
  : never

export type NavigationModeControllerNavigationEntry = {
  position: SpinePosition | UnboundSpinePosition
  animation?: boolean | "turn" | "snap"
}

export type NavigationConsolidation = {
  /**
   * The inputs of the layout that the size and the place of the spine item
   * come from: the page size its pages had at the navigation.
   */
  layoutInputs?: LayoutInputs
  spineItemHeight?: number
  spineItemWidth?: number
  spineItemTop?: number
  spineItemLeft?: number
  spineItemIsReady?: boolean
  spineItemIsUsingVerticalWriting?: boolean
  /**
   * Useful for restoration to anchor back at an accurate
   * position in the item. If the item changed its content
   * we cannot assume it's accurate and will need more info.
   */
  positionInSpineItem?: SpineItemPosition | UnboundSpineItemPagePosition
  /**
   * Useful in restoration to anchor back to spine item position.
   * Whether we should anchor from bottom or top of the item.
   * Works with `positionInSpineItem`
   *
   * @forward : We will try to restore position starting from beginning of
   * item. A target that names a place (an item, a cfi, a url) is always
   * forward.
   *
   * @backward : We will try to restore position starting from end of item.
   * Only a position target can be backward, guessed from the previous
   * navigation: from its position where the pages turn, and from its spine
   * item in a book that scrolls, see `guessDirection`.
   */
  directionFromLastNavigation?: "forward" | "backward"
}

/**
 * Where the reader is in the book: what to save, and to open the book at with
 * a cfi target. It is where the current navigation takes the reader, as far as
 * the reader knows, and `status` says whether the reader has found that place.
 */
export type ReadingPosition = {
  /**
   * While the value is not a `success`, a cfi naming only its spine item,
   * which `reader.book.cfi.parseCfi(cfi)?.isRootCfi` tells, is that item's start,
   * standing in for a place the reader does not know.
   */
  cfi: string
  /**
   * How far into the book `cfi` is, from 0 to 1: where the page holding it
   * starts, estimated from each spine item's `progressionWeight` and the pages
   * of its own. In a book that scrolls, it is how far down its spine item the
   * top of the screen is. A position on the last page is short of 1. While the
   * value is not a `success`, the start of the spine item the navigation goes
   * to.
   */
  percentageEstimateOfBook: number
  /**
   * Whether the reader has found the place the navigation goes to. Every
   * value is where the reader is, as far as it knows, and the value to save.
   * Every navigation ends in `success` or `error`, which stays until the next
   * navigation.
   *
   * - `pending`: not yet. `cfi` is the start of the spine item the navigation
   *   goes to, while that item loads, or while the page the navigation lands
   *   on is not laid out. A target naming a place, a cfi or what a selector
   *   found, moves it to that place once its item's document shows it there,
   *   before the page holding it is laid out.
   * - `success`: the place the target names, or otherwise the first character
   *   of the page the navigation lands on, or the element that page starts
   *   with when no text does, and where the page holding it starts. In a book
   *   that scrolls, it is the first line on screen rather than on a page.
   * - `error`: the spine item the navigation goes to failed to load, so no
   *   place in it can be found. `cfi` is what the reader knew by then: that
   *   item's start, or the place the target names.
   */
  status: "pending" | "success" | "error"
}

/**
 * Where a navigation takes the reader in the text, as far as the reader knows,
 * and how much of that place it has found, refined as the navigation goes. The
 * current navigation's is the reading position.
 *
 * - `standIn`: no place is known yet. `cfi` is the start of the spine item the
 *   navigation goes to, while that item loads, or while the page the
 *   navigation lands on is not laid out.
 * - `targetPlace`: `cfi` is the place the navigation's target names, a cfi or
 *   what a selector found, once its item's document shows it there. The page
 *   holding it is not laid out yet.
 * - `final`: the place the target names, or otherwise the first character of
 *   the page the navigation lands on, or the element that page starts with
 *   when no text does, and where the page holding it starts. In a book that
 *   scrolls, it is the first line on screen rather than on a page. It stays
 *   until the next navigation.
 * - `error`: the spine item the navigation goes to failed to load while the
 *   anchor stood in or was the target's place, which it keeps. It stays until
 *   the next navigation.
 *
 * An anchor whose `cfi` names a place in the text holds that place in
 * `place`. One whose `cfi` names only its spine item, as a stand-in's does or
 * a page's that shows no node, has none: it names no place to return to, only
 * the start of the item.
 */
export type InternalNavigationAnchor = Pick<
  ReadingPosition,
  "cfi" | "percentageEstimateOfBook"
> &
  (
    | { state: "standIn"; place: undefined }
    | { state: "targetPlace"; place: InternalNavigationAnchorPlace }
    | {
        state: "final" | "error"
        place: InternalNavigationAnchorPlace | undefined
      }
  )

/** The place in the text that the `cfi` of an anchor names. */
export type InternalNavigationAnchorPlace = {
  /**
   * The read of `cfi`, made once when `cfi` is set: by the target's resolver,
   * or by `withAnchor` for a page. It keeps what the `cfi.beforeResolve` hooks
   * gave then. Restoration returns to it, and `withAnchor` finds the page
   * holding a target's place from it.
   */
  parsedCfi: ProseParsedCfi
  /**
   * Whether the place is an element of the page the navigation lands on,
   * rather than a character: the node the page starts with when no text shows
   * first there. Such an element can start on an earlier page. The place a
   * target names is never one: the navigation went to where it starts.
   */
  isPageElement: boolean
  /**
   * In a book that scrolls, how far the navigation is past the position that
   * shows the place at the top of the screen, in pixels: what has scrolled
   * above of its line, or of an image. It is negative when the screen starts
   * with space before the place. Restoration keeps it, so a layout that moves
   * nothing on screen leaves the navigation where it is.
   *
   * It is 0 for a place that a target names, or that a page starts with where
   * pages turn: the reader goes to the place itself. It is `undefined` for a
   * page of a book that scrolls whose lines the reader does not scroll to: the
   * navigation can be anywhere down that page.
   */
  scrollDistancePastPlace: number | undefined
}

/**
 * Priority of info taken for restoration:
 * - anchor
 * - spine item position
 * - spine item (fallback)
 */
export type InternalNavigationEntry = {
  /**
   * What the navigation asked for, as it asked for it. The target's resolver
   * turns it into what it tells of `spineItem`, `position` and `anchor`,
   * without changing it, and restorations carry it over.
   */
  target: NavigationTarget
  position: SpinePosition | UnboundSpinePosition
  id: symbol
  meta: {
    triggeredBy: `user` | `restoration`
  }
  /**
   * What *this entry* asked for — before the navigator clamped or
   * otherwise resolved it. `undefined` for `cfi` / `selector` / `spineItem`
   * navigations (no position component to compare).
   *
   * Each entry's `requestedPosition` reflects only that entry's intent:
   * - User entries: the raw user position (may be out of bounds).
   * - Restoration entries: the resolved `position` itself, because the
   *   entry's "request" *is* the resolved snap-back — there is no separate
   *   intent to preserve.
   *
   * Consumers needing the user's latest raw intent (e.g. boundary
   * detection for a pan past start/end whose clamping was deferred
   * behind a lock) should filter the navigation stream by
   * {@link Navigation.triggeredBy} === `"user"` rather than reading
   * any restoration entry's `requestedPosition`.
   */
  requestedPosition?: SpinePosition | UnboundSpinePosition
  /**
   * The viewport/surface rectangle that gives meaning to
   * `requestedPosition`. This is captured at request time so later consumers
   * do not need to know which navigation surface was active, and so a later
   * zoom/mode change cannot reinterpret the original request.
   */
  requestedVisibleArea?: NavigationVisibleArea
  type: `api` | `scroll`
  animation?: boolean | `turn` | `snap`
  /**
   * Whether `lock()` was held when the navigation was made, as by a pan, the
   * user's scrolling or the app, and is still held. The navigation is then
   * unfinished: it is not snapped to a page, its anchor is the one of the
   * navigation it replaced, and it lands once the lock is released.
   */
  awaitsLockRelease: boolean
  /** The spine item the navigation resolved to. */
  spineItem?: string | number
  /**
   * Where this navigation takes the reader in the text, as far as the reader
   * knows: the reading position while it is the current navigation, and what
   * restoration returns to once it names a place rather than stands in. Every
   * entry with a spine item has one, restorations included.
   */
  anchor?: InternalNavigationAnchor
} & NavigationConsolidation

/**
 * A navigation surface describes the viewport rectangle that gives meaning to
 * a requested spine position.
 *
 * It intentionally knows nothing about how navigation is performed. Capturing
 * this area with a user request keeps boundary detection and clamping generic,
 * and prevents later viewport or mode changes from reinterpreting the original
 * request.
 */
export type NavigationSurface = {
  getNavigationVisibleArea: () => NavigationVisibleArea
}

/**
 * A navigation mode controller applies resolved navigation to its own rendering
 * layer. It also exposes the surface geometry used to interpret navigation
 * requests, while owning mode-specific concerns like activity, the display of
 * its rendering layer, and DOM movement.
 */
export type NavigationModeController = NavigationSurface & {
  isActive: () => boolean
  /**
   * Gives the controller's rendering layer its box while the controller is
   * the active one, and takes it away otherwise.
   */
  syncRenderingLayerDisplay: () => void
  navigate: (navigation: NavigationModeControllerNavigationEntry) => void
  destroy: () => void
}

export type InternalNavigationInput = Omit<
  InternalNavigationEntry,
  "position"
> & {
  position?: SpinePosition | UnboundSpinePosition
}

export type Navigation = Pick<
  InternalNavigationEntry,
  "position" | "id" | "requestedPosition" | "requestedVisibleArea"
> & {
  triggeredBy: InternalNavigationEntry["meta"]["triggeredBy"]
}

/**
 * The latest navigation, and whether it holds on the current layout: it was
 * made, or restored, while the pages described what it shows as the latest
 * layout requested lays it out, and no layout requested since can change
 * that. `navigation` is what `navigation$` emitted for it.
 */
export type NavigationAgainstCurrentLayout = {
  navigation: Navigation
  holdsOnCurrentLayout: boolean
}

/**
 * What keeps the viewport busy: nothing, the user's scrolling, or anything
 * else that navigates or holds a `lock()`, such as a page turn or a pan.
 *
 * A spine item that changes size moves the ones after it. While the user
 * scrolls, scrolling the book back to what they read would stop their scroll.
 * `firstSpineItemFreeToResize` is the index of the first spine item that can
 * change size without that: the one at the top of the screen, which then
 * grows below what the user reads. If the user scrolled up into it, they came
 * in by its end and read that end, so it is the one after it.
 */
export type ViewportActivity =
  | { type: "none" }
  | { type: "userScroll"; firstSpineItemFreeToResize: number }
  | { type: "other" }
