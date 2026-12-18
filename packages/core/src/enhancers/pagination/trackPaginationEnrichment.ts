import { isShallowEqual, type Manifest } from "@prose-reader/shared"
import {
  auditTime,
  combineLatest,
  distinctUntilChanged,
  map,
  of,
  shareReplay,
  switchMap,
} from "rxjs"
import { observeSettledNavigation } from "../../navigation/operators.ts"
import { isSamePaginationResult } from "../../pagination/edges.ts"
import type { PaginationEdge, PaginationInfo } from "../../pagination/types.ts"
import type { Reader } from "../../reader.ts"
import { Pages, type PagesState } from "../../spine/Pages.ts"
import type { SpineItem } from "../../spineItem/SpineItem.ts"
import type { LayoutEnhancerOutput } from "../layout/layoutEnhancer.ts"
import {
  buildTocIndex,
  createStaticChapterInfoLookup,
  createTocCandidatesLookup,
  getSpineItemIndexByHref,
  resolveChapterInfoFromVisibleNode,
} from "./chapters/index.ts"
import { getPercentageEstimate } from "./progression.ts"
import type { EnhancerPaginationEdge, ExtraPaginationInfo } from "./types.ts"

const createChapterLookups = (manifest: Manifest) => {
  const spineItemIndexByHref = getSpineItemIndexByHref(manifest)
  const tocIndex = buildTocIndex(manifest.nav?.toc ?? [], spineItemIndexByHref)

  return {
    getTocCandidatesForSpineHref: createTocCandidatesLookup(tocIndex),
    getStaticChapterInfoForSpineHref: createStaticChapterInfoLookup({
      tocIndex,
      spineItemIndexByHref,
    }),
  }
}

type ChapterLookups = ReturnType<typeof createChapterLookups>

type ChapterPaginationEdge = Pick<
  PaginationEdge,
  "spineItemIndex" | "pageIndexInSpineItem"
>

type ChapterPaginationInfo = {
  begin: ChapterPaginationEdge
  end: ChapterPaginationEdge
}

/** What this enhancer adds to an edge the core already published. */
type EdgeEnrichment = Omit<EnhancerPaginationEdge, keyof PaginationEdge>

type ChaptersInfo = {
  begin: EdgeEnrichment
  end: EdgeEnrichment
}

/**
 * Both edges resolve their chapter the same way, so this describes one edge and
 * is applied to each rather than written out twice side by side.
 */
const mapEdgeChapterInfo = ({
  spineItem,
  pageIndexInSpineItem,
  chapterLookups,
  pagesState,
}: {
  spineItem: SpineItem | undefined
  pageIndexInSpineItem: number | undefined
  chapterLookups: ChapterLookups
  pagesState: PagesState
}): EdgeEnrichment => {
  const pageEntry =
    spineItem && pageIndexInSpineItem !== undefined
      ? Pages.fromSpineItemPageIndex(
          pagesState,
          spineItem.index,
          pageIndexInSpineItem,
        )
      : undefined

  const chapterInfoFromVisibleNode = spineItem
    ? resolveChapterInfoFromVisibleNode({
        node: pageEntry?.firstVisibleNode?.node,
        candidates: chapterLookups.getTocCandidatesForSpineHref(
          spineItem.item.href,
        ),
        spineItem,
        nextPageEntry: pageEntry
          ? Pages.fromNextPageWithinSameSpineItem(pagesState, pageEntry)
          : undefined,
      })
    : undefined

  return {
    chapterInfo:
      chapterInfoFromVisibleNode ??
      (spineItem
        ? chapterLookups.getStaticChapterInfoForSpineHref(spineItem.item.href)
        : undefined),
    spineItemReadingDirection: spineItem?.readingDirection,
    absolutePageIndex: pageEntry?.absolutePageIndex,
  }
}

const mapTotalsFromPagesState = ({
  items,
  pagesState,
}: {
  items: readonly SpineItem[]
  pagesState: PagesState
}) => {
  const numberOfPagesPerItems = items.map(() => 0)

  for (const page of pagesState.pages) {
    numberOfPagesPerItems[page.itemIndex] =
      (numberOfPagesPerItems[page.itemIndex] ?? 0) + 1
  }

  return {
    numberOfPagesPerItems,
    /**
     * This may be not accurate for reflowable due to dynamic load / unload.
     */
    numberOfTotalPages: pagesState.pages.length,
  }
}

type TotalsInfo = ReturnType<typeof mapTotalsFromPagesState>

const areTotalsEqual = (previous: TotalsInfo, next: TotalsInfo) => {
  if (previous.numberOfTotalPages !== next.numberOfTotalPages) {
    return false
  }

  if (
    previous.numberOfPagesPerItems.length !== next.numberOfPagesPerItems.length
  ) {
    return false
  }

  return previous.numberOfPagesPerItems.every(
    (numberOfPages, index) =>
      numberOfPages === next.numberOfPagesPerItems[index],
  )
}

const getProgressionForPagination = ({
  reader,
  paginationInfo,
  navigationPosition,
  manifest,
}: {
  reader: Reader & LayoutEnhancerOutput
  paginationInfo: PaginationInfo
  navigationPosition: { x: number; y: number }
  manifest: Manifest
}) => {
  const endItem = reader.spineItemsManager.get(
    paginationInfo.end.spineItemIndex,
  )

  return endItem
    ? getPercentageEstimate(
        reader,
        paginationInfo.end.spineItemIndex ?? 0,
        paginationInfo.end.pageIndexInSpineItem || 0,
        navigationPosition,
        endItem,
        manifest,
      )
    : of(0)
}

const mapChapterPaginationEdge = ({
  spineItemIndex,
  pageIndexInSpineItem,
}: PaginationEdge): ChapterPaginationEdge => ({
  spineItemIndex,
  pageIndexInSpineItem,
})

const mapChapterPaginationInfo = (
  paginationInfo: PaginationInfo,
): ChapterPaginationInfo => ({
  begin: mapChapterPaginationEdge(paginationInfo.begin),
  end: mapChapterPaginationEdge(paginationInfo.end),
})

/**
 * What this enhancer adds to a pagination result, alongside the core result it
 * was computed from. It carries no settlement: that is granted where `source`
 * is joined back to the result that is current.
 */
export type PaginationEnrichment = ExtraPaginationInfo & {
  source: PaginationInfo
  begin: EdgeEnrichment
  end: EdgeEnrichment
}

export const trackPaginationEnrichment = (
  reader: Reader & LayoutEnhancerOutput,
) => {
  const pagination$ = reader.pagination.state$
  const pagesState$ = reader.spine.pages.layout$
  const chapterLookups = createChapterLookups(reader.context.manifest)
  const chapterPaginationInfo$ = pagination$.pipe(
    map(mapChapterPaginationInfo),
    distinctUntilChanged(isSamePaginationResult),
  )

  const chaptersInfo$ = combineLatest([
    chapterPaginationInfo$,
    pagesState$,
  ]).pipe(
    map(([paginationInfo, pagesState]) => {
      const mapEdge = (edge: ChapterPaginationEdge) =>
        mapEdgeChapterInfo({
          spineItem: reader.spineItemsManager.get(edge.spineItemIndex),
          pageIndexInSpineItem: edge.pageIndexInSpineItem,
          chapterLookups,
          pagesState,
        })

      const chaptersInfo: ChaptersInfo = {
        begin: mapEdge(paginationInfo.begin),
        end: mapEdge(paginationInfo.end),
      }

      return chaptersInfo
    }),
    shareReplay({ bufferSize: 1, refCount: true }),
  )

  const isUsingSpread$ = reader.viewport.watch("isSpread")

  const totals$ = pagesState$.pipe(
    map((pagesState) =>
      mapTotalsFromPagesState({
        items: reader.spineItemsManager.items,
        pagesState,
      }),
    ),
    distinctUntilChanged(areTotalsEqual),
  )

  const settledPosition$ = observeSettledNavigation(reader.navigation).pipe(
    map(({ position }) => position),
    distinctUntilChanged(isShallowEqual),
  )

  /**
   * Chapter info stays its own stream, deduped on the page pair, because
   * resolving it walks the document. The audit below absorbs the join's
   * transient. Progression is cheap enough to compute from the captured
   * result directly.
   */
  return combineLatest([
    pagination$,
    isUsingSpread$,
    chaptersInfo$,
    totals$,
    // a layout can change the progression without changing the pagination
    reader.layout$,
    settledPosition$,
  ]).pipe(
    switchMap(
      ([source, isUsingSpread, chaptersInfo, totals, , navigationPosition]) =>
        getProgressionForPagination({
          reader,
          paginationInfo: source,
          navigationPosition,
          manifest: reader.context.manifest,
        }).pipe(
          map(
            (percentageEstimateOfBook): PaginationEnrichment => ({
              source,
              begin: chaptersInfo.begin,
              end: chaptersInfo.end,
              isUsingSpread,
              numberOfTotalPages: totals.numberOfTotalPages,
              percentageEstimateOfBook,
            }),
          ),
        ),
    ),
    /**
     * `source` compares by reference, so an enrichment built from a new core
     * result counts as a change even when every enriched value is identical.
     */
    distinctUntilChanged(isSamePaginationResult),
    auditTime(5),
  )
}
