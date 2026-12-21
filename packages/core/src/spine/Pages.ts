import { EMPTY, map, Observable, share, switchMap, takeUntil } from "rxjs"
import type { NodePosition } from "../navigation/types.ts"
import { DocumentFramePlacement } from "../spineItem/DocumentFramePlacement.ts"
import type { SpineItem } from "../spineItem/SpineItem.ts"
import { SpineItemPageLayout } from "../spineItem/types.ts"
import { getFirstNodeInBox } from "../utils/dom.ts"
import { ReactiveEntity } from "../utils/ReactiveEntity.ts"
import type { LayoutInputs } from "./LayoutInputs.ts"
import type { SpineLocator } from "./locator/SpineLocator.ts"
import { Report } from "./report.ts"
import type { SpineItemsManager } from "./SpineItemsManager.ts"
import type { SpineLayout } from "./SpineLayout.ts"
import { SpineItemPageSpineLayout, type SpinePosition } from "./types.ts"

export const spinePositionToSpineItemSpineLayout = ({
  position,
  pageSize,
}: {
  position: SpinePosition
  pageSize: { height: number; width: number }
}) => {
  return new SpineItemPageSpineLayout({
    ...position,
    left: position.x,
    top: position.y,
    width: pageSize.width,
    height: pageSize.height,
    bottom: position.y + pageSize.height,
    right: position.x + pageSize.width,
  })
}

export type PageEntry = {
  absoluteLayout: SpineItemPageSpineLayout
  layout: SpineItemPageLayout
  itemIndex: number
  absolutePageIndex: number
  pageIndex: number
  firstVisibleNode: NodePosition | undefined
}

export type PagesState = {
  pages: PageEntry[]
  /**
   * The inputs of the layout that the pages describe. Before the first pages,
   * the inputs that the spine has before its first layout.
   */
  layoutInputs: LayoutInputs
}

type UnresolvedPageEntry = Omit<PageEntry, "firstVisibleNode"> & {
  spineItem: SpineItem
  /** Where its item's frame sits in the item, to search the page in it. */
  framePlacement: DocumentFramePlacement
}

/**
 * Chunk heavy first-visible-node lookups to keep frame time predictable. Only
 * a page whose item has a loaded document has a node to look up, and only
 * those lookups count against this budget.
 */
const FIRST_VISIBLE_NODE_LOOKUPS_PER_FRAME = 10

/** The loaded document a page's first visible node is searched in, if any. */
const getDocumentToSearchForPage = ({ spineItem }: UnresolvedPageEntry) => {
  const loadedDocument = spineItem.loadedDocument

  return loadedDocument?.body ? loadedDocument : undefined
}

const resolveFirstVisibleNodeForPage = (
  page: UnresolvedPageEntry,
  documentToSearch: Document | undefined,
): PageEntry => {
  const { spineItem: _spineItem, framePlacement, ...rest } = page

  return {
    ...rest,
    firstVisibleNode: documentToSearch
      ? getFirstNodeInBox(
          documentToSearch,
          framePlacement.toFrameBox(page.layout),
        )
      : undefined,
  }
}

const resolvePagesFirstVisibleNodeInFrames$ = (
  pages: UnresolvedPageEntry[],
) => {
  return new Observable<PageEntry[]>((observer) => {
    if (pages.length === 0) {
      observer.next([])
      observer.complete()
      return
    }

    let frameRequestId: number | undefined
    let nextPageIndex = 0

    const resolvedPages = new Array<PageEntry>(pages.length)

    const clearScheduled = () => {
      if (frameRequestId !== undefined) {
        cancelAnimationFrame(frameRequestId)
        frameRequestId = undefined
      }
    }

    const processChunk = () => {
      frameRequestId = undefined

      let lookupCount = 0

      while (
        nextPageIndex < pages.length &&
        lookupCount < FIRST_VISIBLE_NODE_LOOKUPS_PER_FRAME
      ) {
        const page = pages[nextPageIndex]

        if (!page) {
          nextPageIndex = pages.length
          break
        }

        const documentToSearch = getDocumentToSearchForPage(page)

        resolvedPages[nextPageIndex] = resolveFirstVisibleNodeForPage(
          page,
          documentToSearch,
        )
        nextPageIndex += 1

        if (documentToSearch) lookupCount += 1
      }

      if (nextPageIndex >= pages.length) {
        observer.next(resolvedPages)
        observer.complete()
        return
      }

      scheduleNextChunk()
    }

    const scheduleNextChunk = () => {
      frameRequestId = requestAnimationFrame(processChunk)
    }

    scheduleNextChunk()

    return () => {
      clearScheduled()
    }
  })
}

/**
 * Hold relevant information about spine pages.
 */
export class Pages extends ReactiveEntity<PagesState> {
  public readonly layout$: Observable<PagesState>

  constructor(
    public readonly spineLayout: SpineLayout,
    public readonly spineItemsManager: SpineItemsManager,
    public readonly locator: SpineLocator,
  ) {
    super({ pages: [], layoutInputs: spineLayout.layoutInputs })

    this.layout$ = spineLayout.lifecycle$.pipe(
      switchMap((event) => {
        /**
         * Resolving first visible nodes runs across animation frames. A layout
         * requested meanwhile makes the pages being computed describe a layout
         * already being replaced, so the request switches away from them.
         * There are pages to compute once its pass has laid the items out.
         */
        if (event.stage !== "laidOut") return EMPTY

        const { layoutInputs } = event

        const pages = spineItemsManager.items.reduce<UnresolvedPageEntry[]>(
          (acc, spineItem, itemIndex) => {
            const { pageGeometry } = spineItem
            const { pageSize } = pageGeometry
            const framePlacement = DocumentFramePlacement.measure({
              itemElement: spineItem.containerElement,
              frameElement: spineItem.renderer.getDocumentFrame(),
            })

            for (
              let pageIndex = 0;
              pageIndex < pageGeometry.numberOfPages;
              pageIndex += 1
            ) {
              const pageSpineItemPosition =
                pageGeometry.getPositionFromPageIndex(pageIndex)

              const pageSpinePosition =
                locator.getSpinePositionFromSpineItemPosition({
                  spineItem,
                  spineItemPosition: pageSpineItemPosition,
                })

              const absolutePageIndex = acc.length

              acc.push({
                absoluteLayout: spinePositionToSpineItemSpineLayout({
                  pageSize,
                  position: pageSpinePosition,
                }),
                layout: new SpineItemPageLayout({
                  left: pageSpineItemPosition.x,
                  right: pageSpineItemPosition.x + pageSize.width,
                  top: pageSpineItemPosition.y,
                  bottom: pageSpineItemPosition.y + pageSize.height,
                  width: pageSize.width,
                  height: pageSize.height,
                  x: pageSpineItemPosition.x,
                  y: pageSpineItemPosition.y,
                }),
                itemIndex,
                absolutePageIndex,
                spineItem,
                framePlacement,
                pageIndex,
              })
            }

            return acc
          },
          [],
        )

        return resolvePagesFirstVisibleNodeInFrames$(pages).pipe(
          map((resolvedPages) => {
            Report.info(`Pages layout`, resolvedPages)

            return { pages: resolvedPages, layoutInputs }
          }),
        )
      }),
      takeUntil(this.destroy$),
      share(),
    )

    this.layout$.subscribe(this.next.bind(this))
  }

  static fromSpineItemPageIndex = (
    pagesState: PagesState,
    spineItem: SpineItem | number,
    pageIndex: number,
  ) => {
    const spineItemIndex =
      typeof spineItem === "number" ? spineItem : spineItem.index

    return pagesState.pages.find(
      (page) =>
        page.itemIndex === spineItemIndex && page.pageIndex === pageIndex,
    )
  }

  static fromNextPageWithinSameSpineItem = (
    pagesState: PagesState,
    pageEntry: PageEntry,
  ) => {
    return Pages.fromSpineItemPageIndex(
      pagesState,
      pageEntry.itemIndex,
      pageEntry.pageIndex + 1,
    )
  }

  static fromAbsolutePageIndex = (
    pagesState: PagesState,
    absolutePageIndex: number,
  ) => {
    return pagesState.pages.find(
      (page) => page.absolutePageIndex === absolutePageIndex,
    )
  }

  fromSpineItemPageIndex = (
    spineItem: SpineItem | number,
    pageIndex: number,
  ) => {
    return Pages.fromSpineItemPageIndex(this.value, spineItem, pageIndex)
  }

  fromNextPageWithinSameSpineItem = (pageEntry: PageEntry) => {
    return Pages.fromNextPageWithinSameSpineItem(this.value, pageEntry)
  }

  fromAbsolutePageIndex = (absolutePageIndex: number) => {
    return Pages.fromAbsolutePageIndex(this.value, absolutePageIndex)
  }

  observeFromAbsolutePageIndex = (absolutePageIndex: number) =>
    this.pipe(map(() => this.fromAbsolutePageIndex(absolutePageIndex)))
}
