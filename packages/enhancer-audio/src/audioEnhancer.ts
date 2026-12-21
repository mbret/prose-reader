import {
  type CreateReaderOptions,
  extendReader,
  type Reader,
} from "@prose-reader/core"
import { AudioElementAdapter } from "./playback/AudioElementAdapter.ts"
import { createReaderAudio } from "./playback/createReaderAudio.ts"
import { AudioRenderer } from "./renderer/AudioRenderer.ts"
import type { AudioEnhancerAPI } from "./types.ts"
import { isAudioSpineItem } from "./utils.ts"
import { AudioVisualizer } from "./visualizer/index.ts"

export const audioEnhancer =
  <
    InheritOptions extends Pick<CreateReaderOptions, "getRenderer">,
    InheritOutput extends Reader,
  >(
    next: (options: InheritOptions) => InheritOutput,
  ) =>
  (options: InheritOptions): InheritOutput & AudioEnhancerAPI => {
    const readerOptions = { ...options }

    const reader = next({
      ...readerOptions,
      getRenderer(item) {
        const maybeFactory = options.getRenderer?.(item)

        if (maybeFactory) {
          return maybeFactory
        }

        if (isAudioSpineItem(item)) {
          return (params) => new AudioRenderer(params)
        }

        return undefined
      },
    })

    const audio = new AudioElementAdapter()
    const visualizer = new AudioVisualizer(audio.element)
    const readerAudio = createReaderAudio({ reader, audio, visualizer })

    const destroy = () => {
      readerAudio.destroy()
      visualizer.destroy()
      reader.destroy()
    }

    return extendReader(reader, {
      __PROSE_READER_ENHANCER_AUDIO: true,
      destroy,
      audio: readerAudio.api,
    } satisfies AudioEnhancerAPI & Pick<InheritOutput, "destroy">)
  }
