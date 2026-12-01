import { collapse } from "@prose-reader/cfi"
import {
  type Reader,
  reportRecoveredError,
  type SpineItem,
} from "@prose-reader/core"
import { isShallowEqual } from "@prose-reader/shared"
import {
  BehaviorSubject,
  concatMap,
  defer,
  distinctUntilChanged,
  EMPTY,
  filter,
  first,
  from,
  map,
  materialize,
  Observable,
  type ObservableNotification,
  observeOn,
  of,
  queueScheduler,
  range,
  Subject,
  Subscription,
  scan,
  startWith,
  subscribeOn,
  switchMap,
  switchScan,
  take,
  tap,
  UnsubscriptionError,
} from "rxjs"
import type {
  NarrationActiveUnit,
  NarrationEndOfPlayback,
  NarrationSource,
  NarrationState,
  SpineItemNarration,
} from "../types.ts"
import { getIndexOfStartUnit } from "./startUnit.ts"

type NarrationCommand =
  | { type: "play" }
  | { type: "playFromPoint"; pointCfi: string; spineItemIndex: number }
  | { type: "pause" }
  | { type: "stop" }

/** A unit of what a source narrates of its spine item. */
type NarrationPlaceOnUnit = {
  spineItemNarration: SpineItemNarration
  activeUnit: NarrationActiveUnit
}

/**
 * A spine item whose unit to start with is not known yet. It is the first
 * unit that ends after `startPointCfi`, the cfi of a point, or the first unit
 * of the spine item when there is no `startPointCfi`.
 */
type NarrationPlaceInSpineItem = {
  spineItemIndex: number
  startPointCfi: string | undefined
  /**
   * What a source narrates of the spine item, when the playback that this
   * one replaces was on it: the sources are not asked again.
   */
  knownSpineItemNarration: SpineItemNarration | undefined
}

/**
 * Where the narration is, or resumes from. `firstVisiblePage` is the place of
 * a first start, until the pagination says which page that is.
 */
type NarrationPlace =
  | NarrationPlaceOnUnit
  | NarrationPlaceInSpineItem
  | "firstVisiblePage"

type SettledPagination = Extract<
  Reader["pagination"]["state"],
  { isSettled: true }
>

/** A step of a playback under way, as the playback of a spine item gives it. */
type PlaybackStep =
  | { status: "loading"; place: NarrationPlace }
  | { status: "playing"; place: NarrationPlaceOnUnit }

/**
 * What a narration keeps from the moment it leaves `idle` to the moment it
 * returns to it, through its pauses and the commands that move it.
 */
type NarrationUnderWay = {
  /**
   * Whether the narration made a unit heard. It tells how the narration
   * ended once it went through the last spine item.
   */
  hasMadeUnitHeard: boolean
}

type PlaybackUnderWay = PlaybackStep & NarrationUnderWay

type PlaybackState =
  | { status: "idle"; endOfPlayback: NarrationEndOfPlayback | undefined }
  | PlaybackUnderWay
  | ({
      status: "paused"
      hasError: boolean
      place: NarrationPlace
    } & NarrationUnderWay)

const idlePlaybackStateWithoutEnd: PlaybackState = {
  status: "idle",
  endOfPlayback: undefined,
}

const isPlaceOnUnit = (place: NarrationPlace): place is NarrationPlaceOnUnit =>
  typeof place === "object" && "activeUnit" in place

const getSpineItemIndexOfPlace = (
  place: NarrationPlaceOnUnit | NarrationPlaceInSpineItem,
) =>
  isPlaceOnUnit(place) ? place.activeUnit.spineItemIndex : place.spineItemIndex

const getActiveUnitOfPlace = (place: NarrationPlace) =>
  isPlaceOnUnit(place) ? place.activeUnit : undefined

/**
 * The unit a spine item starts with, once a source gave its units.
 * `undefined` when the narration has no such unit: the spine item has nothing
 * to narrate from there.
 *
 * It throws when a cfi cannot be read, so it is called where an error pauses
 * the narration: inside the playback of the spine item.
 */
const getPlaceOnStartUnit = (
  spineItemNarration: SpineItemNarration,
  { spineItemIndex, startPointCfi }: NarrationPlaceInSpineItem,
): NarrationPlaceOnUnit | undefined => {
  const unitIndex = getIndexOfStartUnit(spineItemNarration.units, startPointCfi)
  const unit =
    unitIndex === undefined ? undefined : spineItemNarration.units[unitIndex]

  return unit && unitIndex !== undefined
    ? {
        spineItemNarration,
        activeUnit: { cfi: unit.cfi, spineItemIndex, unitIndex },
      }
    : undefined
}

/**
 * The point a cfi starts at, as a cfi: a range starts the narration where
 * the range starts. `undefined` for a cfi that cannot be read.
 */
const getStartPointOfCfi = (cfi: string) => {
  try {
    return collapse(cfi)
  } catch {
    return undefined
  }
}

const isPlaybackUnderWay = (
  playbackState: PlaybackState,
): playbackState is PlaybackUnderWay =>
  playbackState.status === "playing" || playbackState.status === "loading"

const playbackStateToNarrationState = (
  playbackState: PlaybackState,
): NarrationState => {
  switch (playbackState.status) {
    case "idle":
      return {
        status: "idle",
        activeUnit: undefined,
        endOfPlayback: playbackState.endOfPlayback,
      }
    case "loading":
      return {
        status: "loading",
        activeUnit: getActiveUnitOfPlace(playbackState.place),
      }
    case "playing":
      return { status: "playing", activeUnit: playbackState.place.activeUnit }
    case "paused":
      return {
        status: "paused",
        activeUnit: getActiveUnitOfPlace(playbackState.place),
        hasError: playbackState.hasError,
      }
  }
}

/** rxjs wraps what the teardowns of a subscription throw. */
const reportErrorsOfTeardown = (error: unknown) => {
  const errors = error instanceof UnsubscriptionError ? error.errors : [error]

  errors.forEach(reportRecoveredError)
}

/**
 * A source can throw while it is unsubscribed from. The error would leave
 * through the command that replaces its playback, end the state for good,
 * and stop the destruction of the reader halfway. It is reported, and the
 * unsubscription goes on.
 */
const reportErrorOfTeardown =
  <Value>() =>
  (source$: Observable<Value>) =>
    new Observable<Value>((subscriber) => {
      try {
        // An observer of its own: given the subscriber itself, the source
        // would add its teardown to it, and that teardown would run outside
        // the `try` below.
        const subscription = source$.subscribe({
          next: (value) => subscriber.next(value),
          error: (error: unknown) => subscriber.error(error),
          complete: () => subscriber.complete(),
        })

        return () => {
          try {
            subscription.unsubscribe()
          } catch (error) {
            reportErrorsOfTeardown(error)
          }
        }
      } catch (error) {
        // A source that ends as it is subscribed to has its teardown run at
        // once, inside `subscribe`, which then throws what the teardown does.
        reportErrorsOfTeardown(error)

        return undefined
      }
    })

/** Whether two states have the same members, and the same active unit. */
const isSameNarrationState = (
  previous: NarrationState,
  current: NarrationState,
) => isShallowEqual(previous, current, { customEqual: isShallowEqual })

export class NarrationController {
  private readonly commandSubject = new Subject<NarrationCommand>()
  private readonly playbackStateSubject = new BehaviorSubject<PlaybackState>(
    idlePlaybackStateWithoutEnd,
  )
  private readonly stateSubject = new BehaviorSubject<NarrationState>(
    playbackStateToNarrationState(idlePlaybackStateWithoutEnd),
  )
  private readonly playbackRequestSubject = new Subject<void>()
  private readonly subscriptions = new Subscription()

  public readonly state$ = this.stateSubject.asObservable()

  /**
   * Each command that starts a playback, told in the call of `play()` or
   * `playFromCfi()`, before the first state of that playback.
   */
  public readonly playbackRequest$ = this.playbackRequestSubject.asObservable()

  constructor(
    private readonly reader: Reader,
    private readonly sources: readonly NarrationSource[],
  ) {
    /**
     * The one place that makes the state. A command replaces what the
     * previous one started: `switchScan` unsubscribes from it, which stops the
     * sound of its source, and a late answer of that source changes nothing.
     */
    const playbackState$ = this.commandSubject.pipe(
      filter(
        (command) =>
          // A `play` would start the sound of the playback under way again.
          // It has to be dropped here, before `switchScan` replaces that
          // playback, so this reads the state the pipeline itself made: the
          // one the previous command led to, delivered or not yet.
          !(
            command.type === "play" &&
            isPlaybackUnderWay(this.playbackStateSubject.value)
          ),
      ),
      switchScan(
        (playbackState, command) =>
          this.getPlaybackStatesAfterCommand$(playbackState, command),
        idlePlaybackStateWithoutEnd,
      ),
    )

    this.subscriptions.add(playbackState$.subscribe(this.playbackStateSubject))
    this.subscriptions.add(
      this.playbackStateSubject
        .pipe(
          // A subscriber may send a command while it receives a state. The
          // command applies at once, and the state it leads to waits in the
          // queue for the end of that delivery: every subscriber receives
          // the states in the order they were made.
          observeOn(queueScheduler),
          map(playbackStateToNarrationState),
          distinctUntilChanged(isSameNarrationState),
        )
        .subscribe(this.stateSubject),
    )
  }

  public get state() {
    return this.stateSubject.value
  }

  public play() {
    this.commandSubject.next({ type: "play" })
  }

  public playFromCfi(cfi: string) {
    const spineItem = this.reader.cfi.getSpineItemFromCfi(cfi)
    const pointCfi = getStartPointOfCfi(cfi)

    // A cfi of no spine item of the book, or one that cannot be read: there
    // is nothing to play, and the command would only stop the playback under
    // way.
    if (!spineItem || pointCfi === undefined) return

    this.commandSubject.next({
      type: "playFromPoint",
      pointCfi,
      spineItemIndex: spineItem.index,
    })
  }

  public pause() {
    this.commandSubject.next({ type: "pause" })
  }

  public stop() {
    this.commandSubject.next({ type: "stop" })
  }

  public destroy() {
    this.subscriptions.unsubscribe()
    this.commandSubject.complete()
    this.playbackRequestSubject.complete()
    this.playbackStateSubject.complete()
    this.stateSubject.complete()
  }

  /**
   * The states of the playback that a command starts at `place`.
   *
   * It runs in the call of `play()` or `playFromCfi()`, which an app makes
   * from a click or a tap, once the sound of the playback it replaces is
   * stopped: the sources hear of the playback before the narration does
   * anything that outlasts that click.
   */
  private startPlaybackFromPlace$(
    place: NarrationPlace,
    narrationUnderWay: NarrationUnderWay,
  ) {
    for (const source of this.sources) {
      try {
        source.onPlaybackRequest?.()
      } catch (error) {
        // A source that fails here may still be able to narrate.
        reportRecoveredError(error)
      }
    }

    this.playbackRequestSubject.next()

    return this.narrateFromPlace$(place, narrationUnderWay)
  }

  private getPlaybackStatesAfterCommand$(
    playbackState: PlaybackState,
    command: NarrationCommand,
  ): Observable<PlaybackState> {
    // A command that starts a playback while the narration is not idle goes
    // on with that narration.
    const narrationUnderWay: NarrationUnderWay = {
      hasMadeUnitHeard:
        playbackState.status !== "idle" && playbackState.hasMadeUnitHeard,
    }

    switch (command.type) {
      case "stop":
        return of(idlePlaybackStateWithoutEnd)
      case "pause":
        return of(
          isPlaybackUnderWay(playbackState)
            ? {
                status: "paused",
                hasError: false,
                place: playbackState.place,
                hasMadeUnitHeard: playbackState.hasMadeUnitHeard,
              }
            : playbackState,
        )
      case "play":
        return this.startPlaybackFromPlace$(
          playbackState.status === "idle"
            ? "firstVisiblePage"
            : playbackState.place,
          narrationUnderWay,
        )
      case "playFromPoint":
        return this.startPlaybackFromPlace$(
          {
            spineItemIndex: command.spineItemIndex,
            startPointCfi: command.pointCfi,
            knownSpineItemNarration:
              playbackState.status !== "idle" &&
              isPlaceOnUnit(playbackState.place) &&
              playbackState.place.activeUnit.spineItemIndex ===
                command.spineItemIndex
                ? playbackState.place.spineItemNarration
                : undefined,
          },
          narrationUnderWay,
        )
    }
  }

  /**
   * The states of a first start: `loading` until the pagination is settled,
   * then a playback from the start of the first visible page.
   *
   * While the reader moves or lays out, the pagination still names the page
   * shown before: a start made then would narrate the place the reader left.
   */
  private narrateFromFirstVisiblePage$(
    narrationUnderWay: NarrationUnderWay,
  ): Observable<PlaybackState> {
    return this.reader.pagination.state$.pipe(
      first(
        (pagination): pagination is SettledPagination => pagination.isSettled,
      ),
      switchMap(({ begin }) =>
        this.narrateFromPlace$(
          {
            spineItemIndex: begin.spineItemIndex ?? 0,
            // The cfi of a page is the cfi of its first visible character.
            startPointCfi: begin.cfi,
            knownSpineItemNarration: undefined,
          },
          narrationUnderWay,
        ),
      ),
      startWith<PlaybackState>({
        status: "loading",
        place: "firstVisiblePage",
        ...narrationUnderWay,
      }),
    )
  }

  /**
   * The states of a playback that starts at `place` and goes on through the
   * following spine items. It ends `idle` after the last one, with how it
   * ended, or paused at the latest place when a source fails.
   */
  private narrateFromPlace$(
    place: NarrationPlace,
    narrationUnderWay: NarrationUnderWay,
  ): Observable<PlaybackState> {
    if (place === "firstVisiblePage") {
      return this.narrateFromFirstVisiblePage$(narrationUnderWay)
    }

    const spineItemIndex = getSpineItemIndexOfPlace(place)

    return range(
      spineItemIndex,
      this.reader.spineItemsManager.items.length - spineItemIndex,
    ).pipe(
      concatMap((indexOfSpineItemToNarrate) =>
        indexOfSpineItemToNarrate === spineItemIndex
          ? // The command applies at once: nothing delays its first spine item.
            this.narrateSpineItemFromPlace$(place)
          : this.narrateSpineItemFromPlace$({
              spineItemIndex: indexOfSpineItemToNarrate,
              startPointCfi: undefined,
              knownSpineItemNarration: undefined,
            }).pipe(
              // A spine item with nothing to narrate can end as soon as it
              // is subscribed to, and a book can have thousands in a row.
              // Through the queue, the next one starts once the previous one
              // returned, not inside it: the stack does not grow with the
              // spine items.
              subscribeOn(queueScheduler),
            ),
      ),
      // The app sees the error of a source where it sees the reader's own.
      tap({ error: reportRecoveredError }),
      // The end and the error of the playback become values, so that the
      // state they lead to is made from the latest one, as every other state.
      // A spine item starts with a `loading` state, so an error always finds
      // a playback under way to pause.
      materialize(),
      scan<ObservableNotification<PlaybackStep>, PlaybackState>(
        (latestPlaybackState, notification) => {
          // The playback is under way from its first state to its end.
          if (!isPlaybackUnderWay(latestPlaybackState)) {
            return latestPlaybackState
          }

          const { hasMadeUnitHeard } = latestPlaybackState

          switch (notification.kind) {
            case "N":
              return {
                ...notification.value,
                hasMadeUnitHeard:
                  hasMadeUnitHeard || notification.value.status === "playing",
              }
            case "C":
              return {
                status: "idle",
                endOfPlayback: hasMadeUnitHeard
                  ? "endOfBook"
                  : "nothingToNarrate",
              }
            case "E":
              return {
                status: "paused",
                hasError: true,
                place: latestPlaybackState.place,
                hasMadeUnitHeard,
              }
          }
        },
        { status: "loading", place, ...narrationUnderWay },
      ),
    )
  }

  /**
   * The states of the playback of one spine item. It completes once its
   * source played its last unit, or at once when no source has units for it.
   */
  private narrateSpineItemFromPlace$(
    place: NarrationPlaceOnUnit | NarrationPlaceInSpineItem,
  ): Observable<PlaybackStep> {
    if (isPlaceOnUnit(place)) return this.playSpineItemNarrationFromUnit$(place)

    const spineItem = this.reader.spineItemsManager.get(place.spineItemIndex)

    if (!spineItem) return EMPTY

    const playFromStartUnitOfNarration$ = (
      spineItemNarration: SpineItemNarration | undefined,
    ) =>
      // The start unit is looked up when the playback is subscribed to: a
      // cfi that cannot be read is then an error of the playback.
      defer(() => {
        const placeOnStartUnit =
          spineItemNarration && getPlaceOnStartUnit(spineItemNarration, place)

        return placeOnStartUnit
          ? this.playSpineItemNarrationFromUnit$(placeOnStartUnit)
          : EMPTY
      })

    // The units are known: there is no answer of a source to wait for.
    if (place.knownSpineItemNarration) {
      return playFromStartUnitOfNarration$(place.knownSpineItemNarration)
    }

    return this.askSourcesForNarrationOfSpineItem$(spineItem).pipe(
      switchMap(playFromStartUnitOfNarration$),
      startWith<PlaybackStep>({ status: "loading", place }),
    )
  }

  /**
   * The narration of the first source that has units for the spine item, in
   * the order of the sources. A source is asked only when those before it
   * have nothing.
   */
  private askSourcesForNarrationOfSpineItem$(
    spineItem: SpineItem,
  ): Observable<SpineItemNarration | undefined> {
    return from(this.sources).pipe(
      concatMap((source) =>
        source
          .getNarrationOfSpineItem({ reader: this.reader, spineItem })
          .pipe(reportErrorOfTeardown(), take(1)),
      ),
      first(
        (spineItemNarration) =>
          !!spineItemNarration && spineItemNarration.units.length > 0,
        undefined,
      ),
    )
  }

  /**
   * The states of the playback of the units of one spine item, from the
   * active unit of `place`: the units are known, and that one is not heard
   * yet.
   */
  private playSpineItemNarrationFromUnit$({
    spineItemNarration,
    activeUnit: firstUnitToHear,
  }: NarrationPlaceOnUnit): Observable<PlaybackStep> {
    const { spineItemIndex } = firstUnitToHear

    return defer(() =>
      spineItemNarration.play({ startUnitIndex: firstUnitToHear.unitIndex }),
    ).pipe(
      reportErrorOfTeardown(),
      concatMap(({ unitIndex }) => {
        const unit = spineItemNarration.units[unitIndex]

        return unit
          ? of<PlaybackStep>({
              status: "playing",
              place: {
                spineItemNarration,
                activeUnit: { cfi: unit.cfi, spineItemIndex, unitIndex },
              },
            })
          : EMPTY
      }),
      startWith<PlaybackStep>({
        status: "loading",
        place: { spineItemNarration, activeUnit: firstUnitToHear },
      }),
    )
  }
}
