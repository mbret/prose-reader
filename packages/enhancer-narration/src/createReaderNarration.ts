import type { Reader } from "@prose-reader/core"
import {
  BehaviorSubject,
  distinctUntilChanged,
  map,
  Observable,
  of,
  switchMap,
} from "rxjs"
import { followActiveUnitOfNarration } from "./follow/followActiveUnit.ts"
import { paintActiveUnitOfNarration } from "./highlight/paintActiveUnit.ts"
import { NarrationController } from "./playback/NarrationController.ts"
import type {
  NarrationEnhancerAPI,
  NarrationEnhancerOptions,
  NarrationState,
} from "./types.ts"

/** The state of the reader's narration while it shows no book. */
const stateWhileNoBook: NarrationState = {
  status: "idle",
  activeUnit: undefined,
  endOfPlayback: undefined,
}

/**
 * The narration of the reader: one controller for each book it shows, with
 * the sources it keeps whatever the book. The controller of a book paints and
 * follows its active unit. When the book changes, the controller of the
 * previous book is destroyed, which stops its sound, before the controller of
 * the new one is built. The state and the commands follow the controller of
 * the book shown.
 */
export const createReaderNarration = ({
  reader,
  sources,
  highlightColor,
}: {
  reader: Reader
} & NarrationEnhancerOptions["narration"]) => {
  const controllerOfBookShown$ = new BehaviorSubject<
    NarrationController | undefined
  >(undefined)

  const controllerSubscription = reader.book$
    .pipe(
      switchMap(
        (book) =>
          new Observable<NarrationController>((subscriber) => {
            const controller = new NarrationController(reader, book, sources)
            const activeUnitPaintSubscription = paintActiveUnitOfNarration(
              reader,
              controller.parsedCfiOfActiveUnit$,
              highlightColor,
            ).subscribe()
            const activeUnitFollowSubscription = followActiveUnitOfNarration(
              reader,
              book,
              controller.placeOfPlaybackUnderWay$,
            ).subscribe()

            subscriber.next(controller)

            return () => {
              activeUnitFollowSubscription.unsubscribe()
              activeUnitPaintSubscription.unsubscribe()
              controller.destroy()
            }
          }),
      ),
    )
    .subscribe((controller) => {
      controllerOfBookShown$.next(controller)
    })

  const api = {
    state$: controllerOfBookShown$.pipe(
      switchMap((controller) => controller?.state$ ?? of(stateWhileNoBook)),
    ),
    get state() {
      return controllerOfBookShown$.value?.state ?? stateWhileNoBook
    },
    hasNothingToNarrate$: controllerOfBookShown$.pipe(
      map((controller) => controller?.hasNothingToNarrate ?? true),
      distinctUntilChanged(),
    ),
    get hasNothingToNarrate() {
      return controllerOfBookShown$.value?.hasNothingToNarrate ?? true
    },
    play: () => controllerOfBookShown$.value?.play(),
    playFromCfi: (cfi: string) =>
      controllerOfBookShown$.value?.playFromCfi(cfi),
    pause: () => controllerOfBookShown$.value?.pause(),
    stop: () => controllerOfBookShown$.value?.stop(),
  } satisfies NarrationEnhancerAPI["narration"]

  const destroy = () => {
    controllerSubscription.unsubscribe()
    controllerOfBookShown$.complete()
  }

  return { api, destroy }
}
