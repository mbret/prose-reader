import { BehaviorSubject, distinctUntilChanged, filter, map } from "rxjs"
import type { ViewportActivity } from "../navigation/types.ts"

/**
 * What keeps the viewport busy, which the navigator tells, carried by the
 * book context for what is built before the navigator: the spine, its items
 * and their renderers wait for the right time to load, resize and release
 * documents. The reader relays it here once the navigator exists.
 */
export class BridgeEvent {
  public viewportActivitySubject = new BehaviorSubject<ViewportActivity>({
    type: `none`,
  })

  /**
   * Replay and emit viewport state
   */
  public viewportState$ = this.viewportActivitySubject.pipe(
    map(({ type }) => (type === `none` ? `free` : `busy`)),
    distinctUntilChanged(),
  )

  /**
   * Replay and emit whenever viewport is free
   */
  public viewportFree$ = this.viewportState$.pipe(
    filter((state) => state === "free"),
  )

  /** Whether the user is scrolling the book. */
  public isScrolledByUser$ = this.viewportActivitySubject.pipe(
    map(({ type }) => type === `userScroll`),
    distinctUntilChanged(),
  )

  /**
   * Whether documents can load and be released now. Their work would compete
   * with a page turn or a pan, which the reader draws. The browser draws the
   * user's scrolling, so it does not hold them back.
   */
  public isFreeToLoad$ = this.viewportActivitySubject.pipe(
    map(({ type }) => type !== `other`),
    distinctUntilChanged(),
  )

  /**
   * Whether a spine item can change size now: while the viewport is free, and
   * while the user scrolls if that moves nothing they read.
   */
  public isFreeToResize$ = (spineItemIndex: number) =>
    this.viewportActivitySubject.pipe(
      map(
        (activity) =>
          activity.type === `none` ||
          (activity.type === `userScroll` &&
            spineItemIndex >= activity.firstSpineItemFreeToResize),
      ),
      distinctUntilChanged(),
    )
}
