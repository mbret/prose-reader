import type { ProseParsedCfi, Reader } from "@prose-reader/core"
import {
  EMPTY,
  filter,
  map,
  merge,
  type Observable,
  of,
  scan,
  shareReplay,
  startWith,
  switchMap,
  tap,
} from "rxjs"
import type { PlaceOfPlaybackUnderWay } from "../playback/NarrationController.ts"
import { getStartPointOfCfi } from "../playback/startPointOfCfi.ts"
import type { NarrationActiveUnit } from "../types.ts"

/**
 * Whether the reader is with the narration.
 *
 * - `following`: the reader shows the active unit, or is taken to it as soon
 *   as it does not.
 * - `goingToUnit`: the reader was asked to go to the active unit, and has
 *   not arrived yet.
 * - `notFollowing`: the reader is left where it is. It was asked to go
 *   elsewhere, or it could not be taken to the unit.
 */
type FollowState = "following" | "goingToUnit" | "notFollowing"

type FollowEvent =
  | { type: "placeChanged"; playbackNumber: number }
  | { type: "readerAskedToGoElsewhere" }
  | { type: "unitShown" }
  | { type: "unitNotShown"; startOfUnitCfi: string }

type Follow = {
  followState: FollowState
  /** The playback of the latest place of the narration. */
  playbackNumber: number | undefined
  /**
   * The cfi the reader is asked to go to as it enters this state: the start
   * of the active unit.
   */
  cfiToGoTo: string | undefined
}

const getFollowAfterEvent = (
  { followState, playbackNumber }: Follow,
  event: FollowEvent,
): Follow => {
  switch (event.type) {
    case "placeChanged":
      // A command started the playback that is at this place: it brings
      // the reader to the narration.
      if (event.playbackNumber !== playbackNumber) {
        return {
          followState: "following",
          playbackNumber: event.playbackNumber,
          cfiToGoTo: undefined,
        }
      }

      return {
        // The reader was on its way to the unit before: it goes to the one
        // the narration is on now.
        followState: followState === "goingToUnit" ? "following" : followState,
        playbackNumber,
        cfiToGoTo: undefined,
      }
    case "readerAskedToGoElsewhere":
      return {
        followState: "notFollowing",
        playbackNumber,
        cfiToGoTo: undefined,
      }
    case "unitShown":
      return { followState: "following", playbackNumber, cfiToGoTo: undefined }
    case "unitNotShown":
      return followState === "following"
        ? {
            followState: "goingToUnit",
            playbackNumber,
            cfiToGoTo: event.startOfUnitCfi,
          }
        : // A reader that was asked to go to the unit and does not show it
          // could not be taken there. Asking again would not end.
          { followState: "notFollowing", playbackNumber, cfiToGoTo: undefined }
  }
}

type SettledPagination = Extract<
  Reader["pagination"]["state"],
  { isSettled: true }
>

/** What the follow reads of a unit, once, as the narration reaches it. */
type ReadOfUnit = {
  parsedCfi: ProseParsedCfi
  /** The cfi of the point the unit starts at: where the reader goes. */
  startOfUnitCfi: string
}

/** `undefined` for a unit whose cfi cannot be read. */
const readUnit = (
  reader: Reader,
  { cfi }: NarrationActiveUnit,
): ReadOfUnit | undefined => {
  const parsedCfi = reader.cfi.parseCfi(cfi)
  const startOfUnitCfi = getStartPointOfCfi(cfi)

  return parsedCfi && startOfUnitCfi !== undefined
    ? { parsedCfi, startOfUnitCfi }
    : undefined
}

/**
 * The pages of its spine item that a unit starts and ends on, as the
 * document of that spine item is laid out now. `undefined` when the unit is
 * not found in a document: the spine item has none, or the cfi leads to
 * nothing in it.
 */
const getPagesOfUnitInSpineItem = (
  reader: Reader,
  parsedCfi: ProseParsedCfi,
) => {
  const { node, offset, range, spineItem } = reader.cfi.resolveCfi(parsedCfi)

  if (!node || !spineItem) return undefined

  const { getSpineItemPageIndexFromNode } = reader.spine.locator

  // A unit whose cfi is a point starts and ends on the page of that point.
  return {
    firstPage: getSpineItemPageIndexFromNode(
      range?.startContainer ?? node,
      range ? range.startOffset : offset,
      spineItem,
    ),
    lastPage: getSpineItemPageIndexFromNode(
      range?.endContainer ?? node,
      range ? range.endOffset : offset,
      spineItem,
    ),
  }
}

/**
 * Whether the pages that a settled pagination shows have text of the unit.
 * A unit that starts on the page before the first one shown is shown: a
 * reader that opens on the end of a sentence stays there.
 *
 * It reads where the unit is in its document, so it is called while that
 * pagination is the current one: the document is then laid out as the
 * pagination describes it. A unit that is not found in its document is on
 * every page of its spine item.
 */
const isUnitOnShownPages = (
  reader: Reader,
  { begin, end }: SettledPagination,
  { spineItemIndex }: NarrationActiveUnit,
  { parsedCfi }: ReadOfUnit,
) => {
  if (
    begin.spineItemIndex === undefined ||
    end.spineItemIndex === undefined ||
    spineItemIndex < begin.spineItemIndex ||
    spineItemIndex > end.spineItemIndex
  ) {
    return false
  }

  // The shown pages of the spine item of the unit: from its first page when
  // the reader shows the spine item before it too, to its last one when the
  // reader shows the one after.
  const firstPageShown =
    spineItemIndex === begin.spineItemIndex
      ? (begin.pageIndexInSpineItem ?? 0)
      : 0
  const lastPageShown =
    spineItemIndex === end.spineItemIndex
      ? (end.pageIndexInSpineItem ?? Number.POSITIVE_INFINITY)
      : Number.POSITIVE_INFINITY
  const {
    firstPage: firstPageOfUnit = 0,
    lastPage: lastPageOfUnit = Number.POSITIVE_INFINITY,
  } = getPagesOfUnitInSpineItem(reader, parsedCfi) ?? {}

  return lastPageOfUnit >= firstPageShown && firstPageOfUnit <= lastPageShown
}

/**
 * The pagination of the reader, `undefined` while the reader has no size,
 * its container hidden. A reader without a size makes a navigation once it
 * has one: its pagination does not say where a request takes it.
 */
const watchPaginationOfSizedReader = (reader: Reader) =>
  reader.viewport.isSized$.pipe(
    switchMap((isSized) =>
      isSized ? reader.pagination.state$ : of(undefined),
    ),
    // One subscription for all the units of the narration: each one to
    // `isSized$` makes an observer and measures the viewport.
    shareReplay({ bufferSize: 1, refCount: false }),
  )

type PaginationOfSizedReader = ReturnType<typeof watchPaginationOfSizedReader>

/**
 * Whether the reader shows the unit, read each time the pagination settles:
 * as the narration reaches the unit, then after each move and each layout of
 * the reader.
 *
 * A reader that has a size makes a navigation in the call that asks for it,
 * and its pagination is not settled from that moment. So a reading made
 * after the follow asks the reader to go to the unit describes where the
 * reader landed.
 */
const watchIsUnitShown = (
  reader: Reader,
  paginationOfSizedReader$: PaginationOfSizedReader,
  unit: NarrationActiveUnit,
  readOfUnit: ReadOfUnit,
) =>
  paginationOfSizedReader$.pipe(
    filter(
      (pagination): pagination is SettledPagination => !!pagination?.isSettled,
    ),
    map((pagination) =>
      isUnitOnShownPages(reader, pagination, unit, readOfUnit),
    ),
  )

/**
 * What happens to the follow while the playback is at one place. A request
 * to go elsewhere counts at every place, also while the playback has no unit
 * yet: a reader that is taken elsewhere then is not brought back by the unit
 * that comes.
 */
const watchFollowEventsAtPlace = (
  reader: Reader,
  paginationOfSizedReader$: PaginationOfSizedReader,
  { unit, playbackNumber }: PlaceOfPlaybackUnderWay,
): Observable<FollowEvent> => {
  const readOfUnit = unit && readUnit(reader, unit)

  return merge(
    reader.navigation.navigationRequest$.pipe(
      // The request of the follow itself, or one that goes where the
      // follow would take the reader.
      filter(
        ({ target }) =>
          !(
            target.type === "cfi" && target.value === readOfUnit?.startOfUnitCfi
          ),
      ),
      map((): FollowEvent => ({ type: "readerAskedToGoElsewhere" })),
    ),
    // A unit whose cfi cannot be read is not followed: the reader is not
    // taken to it, and the narration plays on.
    unit && readOfUnit
      ? watchIsUnitShown(
          reader,
          paginationOfSizedReader$,
          unit,
          readOfUnit,
        ).pipe(
          map(
            (isUnitShown): FollowEvent =>
              isUnitShown
                ? { type: "unitShown" }
                : {
                    type: "unitNotShown",
                    startOfUnitCfi: readOfUnit.startOfUnitCfi,
                  },
          ),
        )
      : EMPTY,
  ).pipe(startWith<FollowEvent>({ type: "placeChanged", playbackNumber }))
}

/**
 * Makes the reader follow the narration: when the narration reaches a unit
 * that has no text on the pages the reader shows, the reader goes to the
 * page that unit starts on.
 *
 * It follows a reader that is with the narration. A reader that is asked to
 * go elsewhere is left there, and is followed again once it shows the active
 * unit, or once a command starts a playback. A layout that moves the active
 * unit to another page is not a request to go elsewhere: the reader is taken
 * to that page.
 *
 * It follows by the page, as `goToCfi` goes to a page. In scrollable mode,
 * a spine item is one page: the reader goes to the start of the spine item
 * that the narration reaches, when it does not show that spine item yet, and
 * is not moved inside it.
 */
export const followActiveUnitOfNarration = (
  reader: Reader,
  placeOfPlaybackUnderWay$: Observable<PlaceOfPlaybackUnderWay | undefined>,
) => {
  const paginationOfSizedReader$ = watchPaginationOfSizedReader(reader)

  return placeOfPlaybackUnderWay$.pipe(
    switchMap((placeOfPlaybackUnderWay) =>
      placeOfPlaybackUnderWay
        ? watchFollowEventsAtPlace(
            reader,
            paginationOfSizedReader$,
            placeOfPlaybackUnderWay,
          )
        : EMPTY,
    ),
    scan(getFollowAfterEvent, {
      followState: "following",
      playbackNumber: undefined,
      cfiToGoTo: undefined,
    }),
    tap(({ cfiToGoTo }) => {
      if (cfiToGoTo !== undefined) reader.navigation.goToCfi(cfiToGoTo)
    }),
  )
}
