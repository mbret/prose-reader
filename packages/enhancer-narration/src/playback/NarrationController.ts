import {
  type Reader,
  type ReaderBook,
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
  shareReplay,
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
import { type ReadOfCfi, readCfi } from "./readCfi.ts"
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
  NarrationPlaceOnUnit | NarrationPlaceInSpineItem | "firstVisiblePage"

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

/** The state of the playback, with the count of the playbacks so far. */
type CountedPlaybackState = {
  playbackState: PlaybackState
  /**
   * How many playbacks the commands started. Each `play()` and
   * `playFromCfi()` that is not dropped starts one.
   */
  numberOfPlaybacksStarted: number
}

/**
 * A state as the subscribers receive it, with the read of the cfi of its
 * active unit: the highlight and the follow share that read.
 */
type DeliveredPlaybackState = CountedPlaybackState & {
  /**
   * `undefined` for a state without an active unit, and for a unit whose cfi
   * cannot be read.
   */
  readOfActiveUnitCfi: ReadOfCfi | undefined
}

/**
 * Where the playback under way is. A command that starts a playback on the
 * unit that was active gives the same unit with another `playbackNumber`.
 */
export type PlaceOfPlaybackUnderWay = {
  /**
   * The unit that is heard or about to be. `undefined` while the playback
   * has no unit yet: a source is asked for the units of a spine item.
   */
  unit: NarrationActiveUnit | undefined
  /** `undefined` without a unit, and for a unit whose cfi cannot be read. */
  readOfUnitCfi: ReadOfCfi | undefined
  /** The count of the playbacks started, this one included. */
  playbackNumber: number
}

const isPlaceOnUnit = (place: NarrationPlace): place is NarrationPlaceOnUnit =>
  typeof place === "object" && "activeUnit" in place

const getSpineItemIndexOfPlace = (
  place: NarrationPlaceOnUnit | NarrationPlaceInSpineItem,
) =>
  isPlaceOnUnit(place) ? place.activeUnit.spineItemIndex : place.spineItemIndex

const getActiveUnitOfPlace = (place: NarrationPlace) =>
  isPlaceOnUnit(place) ? place.activeUnit : undefined

const getActiveUnitOfPlaybackState = (playbackState: PlaybackState) =>
  playbackState.status === "idle"
    ? undefined
    : getActiveUnitOfPlace(playbackState.place)

/**
 * It reports a cfi that cannot be read. The narration plays that unit, which
 * is not painted and not followed.
 */
const readCfiOfActiveUnit = (
  book: ReaderBook,
  { cfi }: NarrationActiveUnit,
) => {
  try {
    const readOfCfi = readCfi(book, cfi)

    if (!readOfCfi) {
      reportRecoveredError(
        new Error(
          `The cfi of a unit of the narration cannot be read: "${cfi}"`,
        ),
      )
    }

    return readOfCfi
  } catch (error) {
    // A `cfi.beforeResolve` hook threw. The error would end the state.
    reportRecoveredError(error)

    return undefined
  }
}

/**
 * The cfi of a unit is read once, as the narration reaches the unit: a state
 * on the active unit of `previousState` keeps the read of `previousState`.
 */
const getPlaybackStateToDeliver = (
  book: ReaderBook,
  previousState: DeliveredPlaybackState | undefined,
  countedPlaybackState: CountedPlaybackState,
): DeliveredPlaybackState => {
  const activeUnit = getActiveUnitOfPlaybackState(
    countedPlaybackState.playbackState,
  )
  const isOnActiveUnitOfPreviousState =
    !!previousState &&
    isShallowEqual(
      getActiveUnitOfPlaybackState(previousState.playbackState),
      activeUnit,
    )

  return {
    ...countedPlaybackState,
    readOfActiveUnitCfi: isOnActiveUnitOfPreviousState
      ? previousState.readOfActiveUnitCfi
      : activeUnit && readCfiOfActiveUnit(book, activeUnit),
  }
}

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

/**
 * Whether two values have the same members, and each of those members the
 * same members. Two states with the same active unit are the same, and so
 * are two places on the same unit of the same playback.
 */
const hasSameMembersTwoLevelsDeep = <Value>(previous: Value, current: Value) =>
  isShallowEqual(previous, current, { customEqual: isShallowEqual })

export class NarrationController {
  private readonly commandSubject = new Subject<NarrationCommand>()
  private readonly countedPlaybackStateSubject =
    new BehaviorSubject<CountedPlaybackState>({
      playbackState: idlePlaybackStateWithoutEnd,
      numberOfPlaybacksStarted: 0,
    })
  private readonly stateSubject = new BehaviorSubject<NarrationState>(
    playbackStateToNarrationState(idlePlaybackStateWithoutEnd),
  )
  private readonly subscriptions = new Subscription()

  /**
   * The values as the subscribers receive them. A subscriber may send a
   * command while it receives a value. The command applies at once, and what
   * it leads to waits in the queue for the end of that delivery.
   *
   * One subscription goes through the queue, and the state, the place and
   * the parsed cfi below share it: a value reaches every subscriber of the
   * three before the next value reaches any of them.
   */
  private readonly deliveredPlaybackState$ =
    this.countedPlaybackStateSubject.pipe(
      observeOn(queueScheduler),
      // After the queue: the read runs the `cfi.beforeResolve` hooks, which
      // can send a command, as a subscriber can.
      scan<CountedPlaybackState, DeliveredPlaybackState, undefined>(
        (previousState, countedPlaybackState) =>
          getPlaybackStateToDeliver(
            this.book,
            previousState,
            countedPlaybackState,
          ),
        undefined,
      ),
      shareReplay({ bufferSize: 1, refCount: true }),
    )

  public readonly state$ = this.stateSubject.asObservable()

  /**
   * Where the playback under way is, `undefined` while the narration is
   * `paused` or `idle`. It tells a place that a command starts a playback at
   * from a place that the narration reaches, which the state does not.
   */
  public readonly placeOfPlaybackUnderWay$: Observable<
    PlaceOfPlaybackUnderWay | undefined
  > = this.deliveredPlaybackState$.pipe(
    map(({ playbackState, numberOfPlaybacksStarted, readOfActiveUnitCfi }) =>
      isPlaybackUnderWay(playbackState)
        ? {
            unit: getActiveUnitOfPlace(playbackState.place),
            readOfUnitCfi: readOfActiveUnitCfi,
            playbackNumber: numberOfPlaybacksStarted,
          }
        : undefined,
    ),
    distinctUntilChanged(hasSameMembersTwoLevelsDeep),
  )

  /**
   * The parsed cfi of the active unit, the same one for as long as the
   * narration is on that unit. `undefined` while the narration has no active
   * unit, and for a unit whose cfi cannot be read.
   */
  public readonly parsedCfiOfActiveUnit$ = this.deliveredPlaybackState$.pipe(
    map(({ readOfActiveUnitCfi }) => readOfActiveUnitCfi?.parsedCfi),
    distinctUntilChanged(),
    shareReplay({ bufferSize: 1, refCount: true }),
  )

  /**
   * Worked out once: the spine items of a book do not change, and neither do
   * their renderers.
   */
  public readonly hasNothingToNarrate: boolean

  /**
   * Narrates `book`. The reader's narration builds one controller for each
   * book it shows, with the sources it keeps whatever the book, and destroys
   * it when the book changes.
   */
  constructor(
    private readonly reader: Reader,
    private readonly book: ReaderBook,
    private readonly sources: readonly NarrationSource[],
  ) {
    this.hasNothingToNarrate = !book.spineItemsManager.items.some(
      (spineItem) => spineItem.renderer.mayContainText,
    )

    /**
     * The one place that makes the state. A command replaces what the
     * previous one started: `switchScan` unsubscribes from it, which stops the
     * sound of its source, and a late answer of that source changes nothing.
     */
    const countedPlaybackStateOfCommands$ = this.commandSubject.pipe(
      filter(
        (command) =>
          // A `play` would start the sound of the playback under way again.
          // It has to be dropped here, before `switchScan` replaces that
          // playback, so this reads the state the pipeline itself made: the
          // one the previous command led to, delivered or not yet.
          !(
            command.type === "play" &&
            isPlaybackUnderWay(
              this.countedPlaybackStateSubject.value.playbackState,
            )
          ),
      ),
      switchScan(
        (countedPlaybackState, command) =>
          this.getCountedPlaybackStatesAfterCommand$(
            countedPlaybackState,
            command,
          ),
        this.countedPlaybackStateSubject.value,
      ),
    )

    this.subscriptions.add(
      countedPlaybackStateOfCommands$.subscribe(
        this.countedPlaybackStateSubject,
      ),
    )
    // Subscribed to before the state is: the active unit of a state is
    // painted when the subscribers of the state receive that state.
    this.subscriptions.add(this.parsedCfiOfActiveUnit$.subscribe())
    this.subscriptions.add(
      this.deliveredPlaybackState$
        .pipe(
          map(({ playbackState }) =>
            playbackStateToNarrationState(playbackState),
          ),
          distinctUntilChanged(hasSameMembersTwoLevelsDeep),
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
    const readOfCfi = readCfi(this.book, cfi)
    const spineItem = this.book.spineItemsManager.get(
      readOfCfi?.parsedCfi.itemIndex,
    )

    // A cfi of no spine item of the book, or one that cannot be read: there
    // is nothing to play, and the command would only stop the playback under
    // way.
    if (!spineItem || !readOfCfi) return

    this.commandSubject.next({
      type: "playFromPoint",
      pointCfi: readOfCfi.startPointCfi,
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
    this.countedPlaybackStateSubject.complete()
    this.stateSubject.complete()
  }

  /**
   * The states of the playback that a command starts at `place`, counted
   * after the playbacks before it.
   *
   * It runs in the call of `play()` or `playFromCfi()`, which an app makes
   * from a click or a tap, once the sound of the playback it replaces is
   * stopped: the sources hear of the playback before the narration does
   * anything that outlasts that click.
   */
  private startPlaybackFromPlace$(
    place: NarrationPlace,
    { playbackState, numberOfPlaybacksStarted }: CountedPlaybackState,
  ): Observable<CountedPlaybackState> {
    for (const source of this.sources) {
      try {
        source.onPlaybackRequest?.()
      } catch (error) {
        // A source that fails here may still be able to narrate.
        reportRecoveredError(error)
      }
    }

    return this.narrateFromPlace$(place, {
      // A playback that starts while the narration is not idle goes on with
      // that narration.
      hasMadeUnitHeard:
        playbackState.status !== "idle" && playbackState.hasMadeUnitHeard,
    }).pipe(
      map((playbackStateOfPlayback) => ({
        playbackState: playbackStateOfPlayback,
        numberOfPlaybacksStarted: numberOfPlaybacksStarted + 1,
      })),
    )
  }

  private getCountedPlaybackStatesAfterCommand$(
    countedPlaybackState: CountedPlaybackState,
    command: NarrationCommand,
  ): Observable<CountedPlaybackState> {
    const { playbackState } = countedPlaybackState

    switch (command.type) {
      case "stop":
        return of({
          ...countedPlaybackState,
          playbackState: idlePlaybackStateWithoutEnd,
        })
      case "pause":
        return of(
          isPlaybackUnderWay(playbackState)
            ? {
                ...countedPlaybackState,
                playbackState: {
                  status: "paused",
                  hasError: false,
                  place: playbackState.place,
                  hasMadeUnitHeard: playbackState.hasMadeUnitHeard,
                },
              }
            : countedPlaybackState,
        )
      case "play":
        return this.startPlaybackFromPlace$(
          playbackState.status === "idle"
            ? "firstVisiblePage"
            : playbackState.place,
          countedPlaybackState,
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
          countedPlaybackState,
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
      this.book.spineItemsManager.items.length - spineItemIndex,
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

    const spineItem = this.book.spineItemsManager.get(place.spineItemIndex)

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
   * have nothing. None is asked about a spine item with no text, which has
   * no unit: a unit is a range of text.
   */
  private askSourcesForNarrationOfSpineItem$(
    spineItem: SpineItem,
  ): Observable<SpineItemNarration | undefined> {
    if (!spineItem.renderer.mayContainText) return of(undefined)

    return from(this.sources).pipe(
      concatMap((source) =>
        source
          .getNarrationOfSpineItem({
            reader: this.reader,
            book: this.book,
            spineItem,
          })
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
