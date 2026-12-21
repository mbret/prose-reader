import {
  deferIdle,
  extendReader,
  type Reader,
  type ReaderBook,
} from "@prose-reader/core"
import {
  catchError,
  defer,
  filter,
  finalize,
  forkJoin,
  map,
  of,
  switchMap,
  takeUntil,
} from "rxjs"
import { report } from "./report.ts"
import { searchTextRangesInNode } from "./search.ts"
import type { ResultItem, SearchEnhancerAPI, SearchResult } from "./types.ts"

export type { ResultItem, SearchEnhancerAPI, SearchResult }

/**
 * Contract of search enhancer.
 *
 * - At best a result match should be navigable. It means the search needs to
 * be done on a rendered document. This is because rendering can differ from the original
 * item resource. A resource can be something non digestible and very specific (.pdf). The search
 * enhancer is agnostic and can only search into documents.
 */
export const searchEnhancer =
  <InheritOptions, InheritOutput extends Reader>(
    next: (options: InheritOptions) => InheritOutput,
  ) =>
  (options: InheritOptions): InheritOutput & SearchEnhancerAPI => {
    const reader = next(options)

    const searchForItem = (book: ReaderBook, index: number, text: string) => {
      const item = book.spineItemsManager.get(index)

      if (!item) {
        return of([])
      }

      // The item of the book searched, which the reader may no longer show.
      return deferIdle(() => item.renderer.renderHeadless()).pipe(
        switchMap((result) => {
          const { doc, release } = result || {}

          if (!doc) return of([])

          return deferIdle(() =>
            of(
              searchTextRangesInNode(doc, text).map(
                (range): ResultItem => ({
                  cfi: book.cfi.generateCfiFromRange(range, item.item),
                }),
              ),
            ),
          ).pipe(
            finalize(() => {
              release?.()
            }),
            catchError((e) => {
              report.error(e)

              return of([])
            }),
          )
        }),
      )
    }

    const search = (text: string) =>
      defer(() => {
        // One search reads one book, the one shown when it starts, and ends
        // without a result when the reader shows another.
        const { book } = reader

        if (text === `` || !book) {
          return of([])
        }
        const searches$ = book.manifest.spineItems.map((_, index) =>
          searchForItem(book, index, text),
        )

        return forkJoin([...searches$, of([])]).pipe(
          takeUntil(reader.book$.pipe(filter((nextBook) => nextBook !== book))),
        )
      }).pipe(
        map((results) => {
          const flattenedResults = results.flat()

          report.debug("results", flattenedResults)

          return flattenedResults
        }),
      )

    return extendReader(reader, {
      __PROSE_READER_ENHANCER_SEARCH: true,
      search: {
        search,
      },
    })
  }
