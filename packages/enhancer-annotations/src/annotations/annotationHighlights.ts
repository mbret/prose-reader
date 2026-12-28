import {
  isDefined,
  type ProseParsedCfi,
  type Reader,
  setPropertyIfChanged,
  setStylePropertyIfChanged,
} from "@prose-reader/core"
import {
  type Highlight,
  type HighlightElements,
  paintHighlight,
} from "@prose-reader/highlight"
import { isShallowEqual } from "@prose-reader/shared"
import {
  combineLatestWith,
  defer,
  distinctUntilChanged,
  endWith,
  fromEvent,
  ignoreElements,
  map,
  mergeMap,
  type Observable,
  pairwise,
  share,
  shareReplay,
  startWith,
  switchMap,
  takeUntil,
  takeWhile,
  tap,
} from "rxjs"
import type { RuntimeAnnotation } from "./types.ts"

/** An annotation whose cfi was parsed: it has a highlight. */
type HighlightedAnnotation = RuntimeAnnotation & { parsedCfi: ProseParsedCfi }

const DEFAULT_HIGHLIGHT_COLOR = "yellow"

const BORDER_OF_BOX_OF_SELECTED_ANNOTATION = "3px dashed red"

/** Keeps the note icon at the same place when the annotation is selected. */
const BORDER_OF_BOX = "3px dashed transparent"

const hasParsedCfi = (
  annotation: RuntimeAnnotation,
): annotation is HighlightedAnnotation => annotation.parsedCfi !== undefined

const createNoteIcon = (ownerDocument: Document) => {
  const noteIcon = ownerDocument.createElement("span")

  noteIcon.textContent = "📝"
  noteIcon.style.cssText = `position: absolute; top: 0; left: 0; transform: translate(-0%, -80%); font-size: 18px; opacity: 50%;`

  return noteIcon
}

/**
 * Marks the highlight of an annotation: the id of the annotation on its
 * elements, the border of each box, which shows when the annotation is
 * selected, and the note icon on its first box when the annotation has notes.
 */
const markHighlightOfAnnotation = (
  { container, boxes }: HighlightElements,
  annotation: HighlightedAnnotation,
  isSelected: boolean,
  noteIcon: HTMLElement,
) => {
  setPropertyIfChanged(container.dataset, "highlightContainer", annotation.id)

  for (const box of boxes) {
    setPropertyIfChanged(box.dataset, "highlightRect", annotation.id)
    setStylePropertyIfChanged(
      box.style,
      "border",
      isSelected ? BORDER_OF_BOX_OF_SELECTED_ANNOTATION : BORDER_OF_BOX,
    )
  }

  const [firstBox] = boxes

  if (annotation.notes && firstBox) {
    if (noteIcon.parentElement !== firstBox) firstBox.appendChild(noteIcon)
  } else {
    noteIcon.remove()
  }
}

/**
 * Paints the highlight of one annotation, from the latest entry of
 * `annotation$`, until `annotation$` completes. Emits the taps on it.
 */
const paintHighlightOfAnnotation = (
  reader: Reader,
  annotation$: Observable<HighlightedAnnotation>,
  isSelected$: Observable<boolean>,
) =>
  defer(() => {
    const noteIcon = createNoteIcon(reader.context.document)
    const latestAnnotation$ = annotation$.pipe(
      shareReplay({ bufferSize: 1, refCount: true }),
    )
    const highlight$ = latestAnnotation$.pipe(
      map(
        ({ parsedCfi, highlightColor }): Highlight => ({
          parsedCfi,
          color: highlightColor ?? DEFAULT_HIGHLIGHT_COLOR,
          isTappable: true,
        }),
      ),
    )
    const annotationLeaves$ = latestAnnotation$.pipe(
      ignoreElements(),
      endWith(undefined),
    )

    return paintHighlight(reader, highlight$).pipe(
      combineLatestWith(latestAnnotation$, isSelected$),
      tap(([highlightElements, annotation, isSelected]) => {
        markHighlightOfAnnotation(
          highlightElements,
          annotation,
          isSelected,
          noteIcon,
        )
      }),
      switchMap(([{ container }, annotation]) =>
        fromEvent(container, "click").pipe(
          map((event) => ({ event, annotation })),
        ),
      ),
      takeUntil(annotationLeaves$),
    )
  })

/**
 * Paints the highlights of the annotations whose cfi was parsed, and reports
 * the taps on them. Also tells whether a node is in one of them.
 */
export const createAnnotationHighlights = (
  reader: Reader,
  annotations$: Observable<RuntimeAnnotation[]>,
  selectedAnnotationId$: Observable<string | undefined>,
) => {
  /** The last entry of an id wins. */
  const highlightedAnnotationsById$ = annotations$.pipe(
    map(
      (annotations) =>
        new Map(
          annotations
            .filter(hasParsedCfi)
            .map((annotation) => [annotation.id, annotation]),
        ),
    ),
    shareReplay({ bufferSize: 1, refCount: true }),
  )

  const idsOfAnnotationsEnteringTheList$ = highlightedAnnotationsById$.pipe(
    startWith(new Map<string, HighlightedAnnotation>()),
    pairwise(),
    mergeMap(([previousAnnotationsById, annotationsById]) =>
      Array.from(annotationsById.keys()).filter(
        (annotationId) => !previousAnnotationsById.has(annotationId),
      ),
    ),
  )

  /**
   * While subscribed, paints one highlight per annotation id, from the first
   * list that holds the id to the first list that does not. Emits the taps on
   * the highlights. A tap reaches the highlight drawn on top, so where
   * highlights overlap, it reports that one. Completes when the reader is
   * destroyed.
   */
  const highlightTap$ = idsOfAnnotationsEnteringTheList$.pipe(
    mergeMap((annotationId) => {
      const annotation$ = highlightedAnnotationsById$.pipe(
        map((annotationsById) => annotationsById.get(annotationId)),
        takeWhile(isDefined),
        distinctUntilChanged(isShallowEqual),
      )
      const isSelected$ = selectedAnnotationId$.pipe(
        map((selectedAnnotationId) => selectedAnnotationId === annotationId),
        distinctUntilChanged(),
      )

      return paintHighlightOfAnnotation(reader, annotation$, isSelected$)
    }),
    takeUntil(reader.$.destroy$),
    share(),
  )

  /**
   * The highlights are nodes of the reader's document, which can be a
   * frame's, with a `Node` of its own: a node of any other document is in
   * none of them.
   */
  const isTargetWithinHighlight = (target: EventTarget) => {
    const windowOfReader = reader.context.document.defaultView

    if (!windowOfReader || !(target instanceof windowOfReader.Node)) {
      return false
    }

    const elementOfTarget =
      target instanceof windowOfReader.Element ? target : target.parentElement

    return !!elementOfTarget?.closest("[data-highlight-container]")
  }

  return { highlightTap$, isTargetWithinHighlight }
}
