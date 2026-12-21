import { extendReader, type Reader } from "@prose-reader/core"
import { followActiveUnitOfNarration } from "./follow/followActiveUnit.ts"
import { paintActiveUnitOfNarration } from "./highlight/paintActiveUnit.ts"
import { NarrationController } from "./playback/NarrationController.ts"
import type { NarrationEnhancerAPI, NarrationEnhancerOptions } from "./types.ts"

export const narrationEnhancer =
  <InheritOptions, InheritOutput extends Reader>(
    next: (options: InheritOptions) => InheritOutput,
  ) =>
  (
    options: InheritOptions & NarrationEnhancerOptions,
  ): InheritOutput & NarrationEnhancerAPI => {
    const reader = next(options)
    const controller = new NarrationController(
      reader,
      options.narration.sources,
    )

    const activeUnitPaintSubscription = paintActiveUnitOfNarration(
      reader,
      controller.parsedCfiOfActiveUnit$,
      options.narration.highlightColor,
    ).subscribe()

    const activeUnitFollowSubscription = followActiveUnitOfNarration(
      reader,
      controller.placeOfPlaybackUnderWay$,
    ).subscribe()

    const destroy = () => {
      activeUnitFollowSubscription.unsubscribe()
      activeUnitPaintSubscription.unsubscribe()
      controller.destroy()
      reader.destroy()
    }

    return extendReader(reader, {
      __PROSE_READER_ENHANCER_NARRATION: true,
      destroy,
      narration: {
        state$: controller.state$,
        get state() {
          return controller.state
        },
        hasNothingToNarrate: controller.hasNothingToNarrate,
        play: () => controller.play(),
        playFromCfi: (cfi) => controller.playFromCfi(cfi),
        pause: () => controller.pause(),
        stop: () => controller.stop(),
      },
    } satisfies NarrationEnhancerAPI & Pick<InheritOutput, "destroy">)
  }
