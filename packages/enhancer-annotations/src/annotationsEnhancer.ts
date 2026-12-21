import {
  extendReader,
  isShallowEqual,
  type Reader,
  type ReaderBook,
} from "@prose-reader/core"
import {
  BehaviorSubject,
  distinctUntilChanged,
  map,
  merge,
  type Observable,
  of,
  ReplaySubject,
  scan,
  share,
  shareReplay,
  startWith,
  switchMap,
  takeUntil,
  tap,
  withLatestFrom,
} from "rxjs"
import { createAnnotationHighlights } from "./annotations/annotationHighlights.ts"
import { createAnnotationsByItemPage$ } from "./annotations/createAnnotationsByItemPage.ts"
import type { RuntimeAnnotation } from "./annotations/types.ts"
import { report } from "./report.ts"
import type {
  AnnotateAbsolutePageParams,
  AnnotateSelectionParams,
  Annotation,
  AnnotationsEnhancerAPI,
} from "./types.ts"

export type { AnnotationsEnhancerAPI }

/** What a book loaded without `annotations$` shows. */
const noAnnotations$: Observable<Annotation[]> = of([])

export const annotationsEnhancer =
  <
    InheritOptions,
    InheritBook,
    InheritLoadOptions extends object,
    InheritOutput extends Reader,
  >(
    next: (options: InheritOptions) => InheritOutput & {
      load: (book: InheritBook, options?: InheritLoadOptions) => void
    },
  ) =>
  (
    options: InheritOptions,
  ): InheritOutput &
    AnnotationsEnhancerAPI<InheritBook, InheritLoadOptions> => {
    const reader = next(options)

    /**
     * The `annotations$` given with the last `load()`. It is set before the
     * reader loads the book, so the book reads it as `book$` emits it.
     */
    const annotationsGivenWithLoad$ = new BehaviorSubject(noAnnotations$)

    const load: AnnotationsEnhancerAPI<
      InheritBook,
      InheritLoadOptions
    >["load"] = (book, loadOptions) => {
      annotationsGivenWithLoad$.next(
        loadOptions?.annotations$ ?? noAnnotations$,
      )
      // The reader it enhances ignores `annotations$`.
      reader.load(book, loadOptions)
    }

    const parseAnnotationCfi = (book: ReaderBook, annotation: Annotation) => {
      const parsedCfi = book.cfi.parseCfi(annotation.cfi)

      if (!parsedCfi) {
        report.warn(
          `The cfi of annotation ${annotation.id} cannot be read: ${annotation.cfi}`,
        )
      }

      return parsedCfi
    }

    /**
     * A cfi that the previous list held keeps its parsed cfi, so an annotation
     * that did not change is shallowly equal to the one it replaces.
     * Annotations that share a cfi share its parsed cfi. The cfis are parsed
     * in the book the reader shows, and the list and its parsed cfis are kept
     * for as long as it shows that book, whoever subscribes. Each book starts
     * with no annotation, so none of the previous book is left while the
     * annotations of the next one have not come.
     */
    const runtimeAnnotations$ = reader.book$.pipe(
      withLatestFrom(annotationsGivenWithLoad$),
      switchMap(([book, annotations$]) =>
        annotations$.pipe(
          distinctUntilChanged(isShallowEqual),
          scan((previousAnnotations: RuntimeAnnotation[], annotations) => {
            const parsedCfiByCfi = new Map(
              previousAnnotations.map(({ cfi, parsedCfi }) => [cfi, parsedCfi]),
            )

            return annotations.map((annotation): RuntimeAnnotation => {
              if (!parsedCfiByCfi.has(annotation.cfi)) {
                parsedCfiByCfi.set(
                  annotation.cfi,
                  parseAnnotationCfi(book, annotation),
                )
              }

              return {
                ...annotation,
                parsedCfi: parsedCfiByCfi.get(annotation.cfi),
              }
            })
          }, []),
          startWith([]),
        ),
      ),
      tap((annotations) => {
        report.debug("annotations", annotations)
      }),
      takeUntil(reader.$.destroy$),
      share({
        connector: () => new ReplaySubject(1),
        resetOnRefCountZero: false,
      }),
    )

    const selectedAnnotationId$ = runtimeAnnotations$.pipe(
      map(
        (annotations) =>
          annotations.find((annotation) => annotation.selected)?.id,
      ),
      distinctUntilChanged(),
      shareReplay({ refCount: true, bufferSize: 1 }),
    )

    const annotationHighlights = createAnnotationHighlights(
      reader,
      runtimeAnnotations$,
      selectedAnnotationId$,
    )

    const getAnnotationTargetOfSelection = ({
      itemIndex,
      selection,
    }: AnnotateSelectionParams):
      | Pick<Annotation, "cfi" | "highlightedText">
      | undefined => {
      const { book } = reader
      const spineItem = book?.spineItemsManager.get(itemIndex)

      if (!book || !spineItem) return undefined

      const range = reader.selection.createOrderedRangeFromSelection({
        selection,
        spineItem,
      })

      return range
        ? {
            cfi: book.cfi.generateCfiFromRange(range, spineItem.item),
            highlightedText: range.toString(),
          }
        : undefined
    }

    const getAnnotationTargetOfAbsolutePage = ({
      absolutePageIndex,
    }: AnnotateAbsolutePageParams): Pick<Annotation, "cfi"> | undefined => {
      const { book } = reader
      const pageEntry =
        book?.spine.pages.fromAbsolutePageIndex(absolutePageIndex)

      if (!book || !pageEntry) return undefined

      const spineItem = book.spineItemsManager.get(pageEntry.itemIndex)

      return spineItem
        ? { cfi: book.cfi.generateCfiForPage(spineItem.item, pageEntry) }
        : undefined
    }

    const createAnnotation = (
      params: AnnotateSelectionParams | AnnotateAbsolutePageParams,
    ) =>
      params.selection !== undefined
        ? getAnnotationTargetOfSelection(params)
        : getAnnotationTargetOfAbsolutePage(params)

    /**
     * One entry per published page of the book shown, so an empty array while
     * the reader has published none: a consumer reading it with
     * `withLatestFrom` gets a value at once, since the pages of a book give
     * their current value to a subscriber.
     */
    const candidates$ = reader.book$.pipe(
      switchMap(({ spine, spineItemsManager }) =>
        spine.pages.pipe(
          map(({ pages }) =>
            pages.map((page) => {
              const item = spineItemsManager.get(page.itemIndex)

              if (!item) return false

              // pre-paginated can always be annotated on their unique page
              if (item.renditionLayout === "pre-paginated") return true

              return page.firstVisibleNode !== undefined
            }),
          ),
        ),
      ),
    )

    /**
     * Subscribes `runtimeAnnotations$` at the reader's creation, so its list
     * and parsed cfis last as long as the book shown. Paints the highlights
     * for the reader's whole life, whoever subscribes to their taps.
     */
    merge(annotationHighlights.highlightTap$, runtimeAnnotations$)
      .pipe(takeUntil(reader.$.destroy$))
      .subscribe()

    return extendReader(reader, {
      __PROSE_READER_ENHANCER_ANNOTATIONS: true,
      load,
      annotations: {
        annotations$: runtimeAnnotations$,
        highlightTap$: annotationHighlights.highlightTap$,
        candidates$,
        annotationsByItemPage$: createAnnotationsByItemPage$(
          reader,
          runtimeAnnotations$,
        ),
        isTargetWithinHighlight: annotationHighlights.isTargetWithinHighlight,
        createAnnotation,
      },
    })
  }
