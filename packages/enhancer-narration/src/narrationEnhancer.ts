import { extendReader, type Reader } from "@prose-reader/core"
import { createReaderNarration } from "./createReaderNarration.ts"
import type { NarrationEnhancerAPI, NarrationEnhancerOptions } from "./types.ts"

export const narrationEnhancer =
  <InheritOptions, InheritOutput extends Reader>(
    next: (options: InheritOptions) => InheritOutput,
  ) =>
  (
    options: InheritOptions & NarrationEnhancerOptions,
  ): InheritOutput & NarrationEnhancerAPI => {
    const reader = next(options)
    const readerNarration = createReaderNarration({
      reader,
      ...options.narration,
    })

    const destroy = () => {
      readerNarration.destroy()
      reader.destroy()
    }

    return extendReader(reader, {
      __PROSE_READER_ENHANCER_NARRATION: true,
      destroy,
      narration: readerNarration.api,
    } satisfies NarrationEnhancerAPI & Pick<InheritOutput, "destroy">)
  }
