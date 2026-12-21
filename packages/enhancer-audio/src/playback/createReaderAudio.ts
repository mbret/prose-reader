import type { DocumentRenderer } from "@prose-reader/core"
import { BehaviorSubject, Observable, of, switchMap } from "rxjs"
import { AudioRenderer } from "../renderer/AudioRenderer.ts"
import type {
  AudioEnhancerAPI,
  AudioEnhancerState,
  SelectAudioTrackOptions,
} from "../types.ts"
import type { AudioVisualizer } from "../visualizer/index.ts"
import { AudioController } from "./AudioController.ts"
import type { AudioElementAdapter } from "./AudioElementAdapter.ts"
import type { AudioReader } from "./types.ts"

/** The state of the reader's audio while it shows no book. */
const stateWhileNoBook: AudioEnhancerState = {
  tracks: [],
  currentTrack: undefined,
  isPlaying: false,
  isLoading: false,
  hasError: false,
  currentTime: 0,
  duration: undefined,
}

/**
 * The audio of the reader: one controller for each book it shows, on one
 * audio element and one visualizer. When the book changes, the controller of
 * the previous book is destroyed, which stops its track and releases its
 * sources, before the controller of the new one is built. The state, the
 * visible tracks and the commands follow the controller of the book shown.
 */
export const createReaderAudio = ({
  reader,
  audio,
  visualizer,
}: {
  reader: AudioReader
  audio: AudioElementAdapter
  visualizer: AudioVisualizer
}) => {
  const controllerOfBookShown$ = new BehaviorSubject<
    AudioController | undefined
  >(undefined)

  const controllerSubscription = reader.book$
    .pipe(
      switchMap(
        (book) =>
          new Observable<AudioController>((subscriber) => {
            const controller = new AudioController(
              {
                book,
                pagination: reader.pagination,
                navigation: reader.navigation,
              },
              audio,
              visualizer,
            )

            subscriber.next(controller)

            return () => {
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
    visualizer$: visualizer,
    visibleTrackIds$: controllerOfBookShown$.pipe(
      switchMap((controller) => controller?.visibleTrackIds$ ?? of([])),
    ),
    get state() {
      return controllerOfBookShown$.value?.state ?? stateWhileNoBook
    },
    get visualizer() {
      return visualizer.value
    },
    play: () => controllerOfBookShown$.value?.play(),
    pause: () => controllerOfBookShown$.value?.pause(),
    toggle: () => controllerOfBookShown$.value?.toggle(),
    setCurrentTime: (value: number) =>
      controllerOfBookShown$.value?.setCurrentTime(value),
    select: (trackId: string, options?: SelectAudioTrackOptions) =>
      controllerOfBookShown$.value?.select(trackId, options),
    isAudioRenderer: (renderer: DocumentRenderer): renderer is AudioRenderer =>
      renderer instanceof AudioRenderer,
  } satisfies AudioEnhancerAPI["audio"]

  const destroy = () => {
    controllerSubscription.unsubscribe()
    controllerOfBookShown$.complete()
  }

  return { api, destroy }
}
