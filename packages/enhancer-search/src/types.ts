import type { Observable } from "rxjs"

export type ResultItem = {
  cfi: string
}

export type SearchResult = ResultItem[]

export type SearchEnhancerAPI = {
  readonly __PROSE_READER_ENHANCER_SEARCH: boolean
  search: {
    /**
     * Searches the book the reader shows for `text`. Completes without a
     * result when the reader shows another book before the search ends.
     */
    search: (text: string) => Observable<SearchResult>
  }
}
