import { skip } from "rxjs"
import type { Reader } from "../../reader.ts"
import { extendReader } from "../extendReader.ts"
import type { ZoomEnhancerOutput } from "./types.ts"
import { ZoomController } from "./ZoomController.ts"

export const zoomEnhancer =
  <InheritOptions, InheritOutput extends Reader>(
    next: (options: InheritOptions) => InheritOutput,
  ) =>
  (options: InheritOptions): InheritOutput & ZoomEnhancerOutput => {
    const reader = next(options)
    const zoomController = new ZoomController(reader)
    // The zoom is on the pages of a book: the next book opens unzoomed.
    const exitZoomOnNextBook = reader.book$
      .pipe(skip(1))
      .subscribe(() => zoomController.exit())

    const destroy = () => {
      exitZoomOnNextBook.unsubscribe()
      zoomController.destroy()
      reader.destroy()
    }

    const state$ = zoomController

    return extendReader(reader, {
      destroy,
      zoom: {
        enter: zoomController.enter.bind(zoomController),
        scaleAt: zoomController.scaleAt.bind(zoomController),
        move: zoomController.move.bind(zoomController),
        exit: zoomController.exit.bind(zoomController),
        state$,
        get state() {
          return zoomController.value
        },
      },
    })
  }
