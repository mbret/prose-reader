/**
 * @important
 *
 * The enhanced pagination state does not emit transient states, it uses a throttling
 * to smooth out the state changes. Pagination is built from many different sources and during
 * transition of reader state, many non-final states could be emitted and would not bring much value
 * to the user. This is an opinionated decision for this API
 */
import {
  BehaviorSubject,
  distinctUntilChanged,
  map,
  of,
  switchMap,
  tap,
} from "rxjs"
import { isSamePaginationResult } from "../../pagination/edges.ts"
import type { PaginationEdge, PaginationInfo } from "../../pagination/types.ts"
import { Report } from "../../report.ts"
import { extendReader } from "../extendReader.ts"
import type { LayoutEnhancerOutput } from "../layout/layoutEnhancer.ts"
import type { EnhancerOutput, RootEnhancer } from "../types/enhancer.ts"
import { ResourcesLocator } from "./ResourcesLocator.ts"
import {
  type PaginationEnrichment,
  trackPaginationEnrichment,
} from "./trackPaginationEnrichment.ts"
import type {
  EnhancerPaginationEdge,
  EnhancerPaginationInfo,
  PaginationEnhancerAPI,
} from "./types.ts"

export type { EnhancerPaginationInfo, PaginationEnhancerAPI } from "./types.ts"

/**
 * Two returns rather than one spread: the settled variant types each edge's
 * cfi as present, and TypeScript only sees that when the edges are built
 * under the narrowing of `source`.
 */
const publishEnrichment = (
  { source, begin, end, ...extras }: PaginationEnrichment,
  describesCurrentResult: boolean,
): EnhancerPaginationInfo => {
  if (source.isSettled && describesCurrentResult) {
    return {
      ...extras,
      ...source,
      begin: { ...source.begin, ...begin },
      end: { ...source.end, ...end },
    }
  }

  return {
    ...extras,
    ...source,
    isSettled: false,
    begin: { ...source.begin, ...begin },
    end: { ...source.end, ...end },
  }
}

const toUnenrichedEdge = (edge: PaginationEdge): EnhancerPaginationEdge => ({
  ...edge,
  chapterInfo: undefined,
  spineItemReadingDirection: undefined,
  absolutePageIndex: undefined,
})

/**
 * A pagination of the core, without what the enhancer adds: none of it is
 * known before the first enrichment of the book, which waits for a layout.
 */
const toUnenrichedPagination = (
  pagination: PaginationInfo,
): EnhancerPaginationInfo => ({
  ...pagination,
  isSettled: false,
  begin: toUnenrichedEdge(pagination.begin),
  end: toUnenrichedEdge(pagination.end),
  isUsingSpread: false,
  numberOfTotalPages: 0,
  percentageEstimateOfBook: 0,
})

export const paginationEnhancer =
  <
    InheritOptions,
    InheritOutput extends EnhancerOutput<RootEnhancer> & LayoutEnhancerOutput,
    PaginationOutput extends PaginationEnhancerAPI<InheritOutput>,
  >(
    next: (options: InheritOptions) => InheritOutput,
  ) =>
  (options: InheritOptions): PaginationOutput => {
    const reader = next(options)

    const enhancedPagination$ = trackPaginationEnrichment(reader).pipe(
      switchMap((enrichment) =>
        enrichment
          ? /**
             * Enrichment is throttled, so it can describe a core result the
             * reader has since replaced. That is the only thing about the
             * core the published value depends on, so it rebuilds only when
             * that changes.
             */
            reader.pagination.state$.pipe(
              map((current) => enrichment.source === current),
              distinctUntilChanged(),
              map((describesCurrentResult) =>
                publishEnrichment(enrichment, describesCurrentResult),
              ),
            )
          : // Until the first enrichment of the book, the core's pagination
            // as the book starts stands in.
            of(toUnenrichedPagination(reader.pagination.state)),
      ),
      distinctUntilChanged(isSamePaginationResult),
      tap((paginationInfo) => Report.log(`Pagination`, paginationInfo)),
    )

    const resourcesLocator = new ResourcesLocator(reader)

    /**
     * `state` is read synchronously, so the derived result is kept here.
     * Nothing writes to it but the stream above.
     */
    const enhancedPagination = new BehaviorSubject<EnhancerPaginationInfo>(
      toUnenrichedPagination(reader.pagination.state),
    )
    const paginationSub = enhancedPagination$.subscribe(enhancedPagination)

    return extendReader(reader, {
      locateResource: resourcesLocator.locateResource.bind(resourcesLocator),
      destroy: () => {
        paginationSub.unsubscribe()
        reader.destroy()
      },
      pagination: {
        ...reader.pagination,
        get state() {
          return enhancedPagination.value
        },
        state$: enhancedPagination.asObservable(),
      },
    }) as unknown as PaginationOutput
  }
