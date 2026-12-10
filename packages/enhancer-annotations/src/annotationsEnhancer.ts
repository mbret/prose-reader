import { isShallowEqual, type Reader } from "@prose-reader/core"
import {
  debounceTime,
  distinctUntilChanged,
  map,
  merge,
  NEVER,
  ReplaySubject,
  scan,
  share,
  shareReplay,
  switchMap,
  takeUntil,
  tap,
} from "rxjs"
import { createAnnotationsByItemPage$ } from "./annotations/createAnnotationsByItemPage.ts"
import { ReaderHighlights } from "./annotations/ReaderHighlights.ts"
import type { RuntimeAnnotation } from "./annotations/types.ts"
import { report } from "./report.ts"
import { Settings } from "./Settings.ts"
import type {
  AnnotateAbsolutePageParams,
  AnnotateSelectionParams,
  Annotation,
  AnnotationsEnhancerAPI,
  AnnotationsEnhancerOptions,
} from "./types.ts"

export type { AnnotationsEnhancerAPI }

export const annotationsEnhancer =
  <InheritOptions, InheritOutput extends Reader>(
    next: (options: InheritOptions) => InheritOutput,
  ) =>
  (
    options: InheritOptions & { annotations?: AnnotationsEnhancerOptions },
  ): InheritOutput & AnnotationsEnhancerAPI => {
    const { annotations: annotationsOptions, ...rest } = options
    const settings = new Settings({
      annotations$: annotationsOptions?.annotations$,
    })
    const reader = next(rest as InheritOptions)

    const annotations$ = settings
      .watch("annotations$")
      .pipe(switchMap((annotations) => annotations ?? NEVER))

    const parseAnnotationCfi = (annotation: Annotation) => {
      const parsedCfi = reader.cfi.parseCfi(annotation.cfi)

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
     * Annotations that share a cfi share its parsed cfi. The list and its
     * parsed cfis are kept for the reader's whole life, whoever subscribes.
     */
    const runtimeAnnotations$ = annotations$.pipe(
      distinctUntilChanged(isShallowEqual),
      scan((previousAnnotations: RuntimeAnnotation[], annotations) => {
        const parsedCfiByCfi = new Map(
          previousAnnotations.map(({ cfi, parsedCfi }) => [cfi, parsedCfi]),
        )

        return annotations.map((annotation): RuntimeAnnotation => {
          if (!parsedCfiByCfi.has(annotation.cfi)) {
            parsedCfiByCfi.set(annotation.cfi, parseAnnotationCfi(annotation))
          }

          return {
            ...annotation,
            parsedCfi: parsedCfiByCfi.get(annotation.cfi),
          }
        })
      }, []),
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

    const readerHighlights = new ReaderHighlights(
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
      const spineItem = reader.spineItemsManager.get(itemIndex)

      if (!spineItem) return undefined

      const range = reader.selection.createOrderedRangeFromSelection({
        selection,
        spineItem,
      })

      return range
        ? {
            cfi: reader.cfi.generateCfiFromRange(range, spineItem.item),
            highlightedText: range.toString(),
          }
        : undefined
    }

    const getAnnotationTargetOfAbsolutePage = ({
      absolutePageIndex,
    }: AnnotateAbsolutePageParams): Pick<Annotation, "cfi"> | undefined => {
      const pageEntry =
        reader.spine.pages.fromAbsolutePageIndex(absolutePageIndex)

      if (!pageEntry) return undefined

      const spineItem = reader.spineItemsManager.get(pageEntry.itemIndex)

      return spineItem
        ? { cfi: reader.cfi.generateCfiForPage(spineItem.item, pageEntry) }
        : undefined
    }

    const createAnnotation = (
      params: AnnotateSelectionParams | AnnotateAbsolutePageParams,
    ) =>
      params.selection !== undefined
        ? getAnnotationTargetOfSelection(params)
        : getAnnotationTargetOfAbsolutePage(params)

    /**
     * Starts from the highlights, not from the annotations: a draw then runs
     * after the highlights have changed to match the annotations.
     */
    const renderAnnotations$ = merge(
      readerHighlights.highlightsChange$,
      reader.layout$,
    ).pipe(
      debounceTime(50),
      switchMap(() => readerHighlights.layout()),
    )

    /**
     * One entry per published page, so an empty array while the reader has
     * published none: a consumer reading it with `withLatestFrom` gets a
     * value at once. That holds because `layoutInfo$` replays the current
     * pages, which the layout enhancer keeps subscribed.
     */
    const candidates$ = reader.layoutInfo$.pipe(
      map(({ pages }) =>
        pages.map((page) => {
          const item = reader.spineItemsManager.get(page.itemIndex)

          if (!item) return false

          // pre-paginated can always be annotated on their unique page
          if (item.renditionLayout === "pre-paginated") return true

          return page.firstVisibleNode !== undefined
        }),
      ),
    )

    /**
     * Subscribes `runtimeAnnotations$` at the reader's creation, so a spine
     * item that loads later gets the latest list from its replay.
     */
    merge(renderAnnotations$, runtimeAnnotations$)
      .pipe(takeUntil(reader.$.destroy$))
      .subscribe()

    return {
      ...reader,
      __PROSE_READER_ENHANCER_ANNOTATIONS: true,
      annotations: {
        annotations$: runtimeAnnotations$,
        highlightTap$: readerHighlights.tap$,
        candidates$,
        annotationsByItemPage$: createAnnotationsByItemPage$(
          reader,
          runtimeAnnotations$,
        ),
        isTargetWithinHighlight: readerHighlights.isTargetWithinHighlight,
        createAnnotation,
        update: settings.update.bind(settings),
      },
    }
  }
