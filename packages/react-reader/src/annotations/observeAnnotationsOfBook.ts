import type { Manifest } from "@prose-reader/core"
import type { Annotation } from "@prose-reader/enhancer-annotations"
import type { Signal } from "reactjrx"
import {
  combineLatest,
  distinctUntilChanged,
  filter,
  map,
  type Observable,
} from "rxjs"
import type { ReaderContextType } from "../context/context.ts"

/**
 * The annotations the app gives with the book of `manifest`, with the one the
 * user selected marked `selected`: what the reader shows with that book. The
 * app gives the next book and its annotations together, so the annotations
 * given with another book are not of this one.
 */
export const observeAnnotationsOfBook = (
  context: Signal<ReaderContextType>,
  manifest: Manifest,
): Observable<Annotation[]> =>
  combineLatest([
    context.pipe(
      filter(({ book }) => book?.manifest === manifest),
      map(({ annotations }) => annotations ?? []),
      distinctUntilChanged(),
    ),
    context.pipe(
      map(({ selectedHighlight }) => selectedHighlight?.highlight?.id),
      distinctUntilChanged(),
    ),
  ]).pipe(
    map(([annotations, selectedAnnotationId]) =>
      annotations.map((annotation) => ({
        ...annotation,
        selected: annotation.id === selectedAnnotationId,
      })),
    ),
  )
