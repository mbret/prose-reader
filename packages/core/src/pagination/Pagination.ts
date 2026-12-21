import { ReactiveEntity } from "../utils/ReactiveEntity.ts"
import { createEmptyPaginationEdge, isSamePaginationResult } from "./edges.ts"
import type { PaginationInfo } from "./types.ts"

/** The pagination before a first result: nothing is paginated yet. */
export const createUnpaginatedInfo = (): PaginationInfo => ({
  isSettled: false,
  begin: createEmptyPaginationEdge(),
  end: createEmptyPaginationEdge(),
})

export class Pagination extends ReactiveEntity<PaginationInfo> {
  constructor() {
    super(createUnpaginatedInfo())
  }

  /**
   * A result is replaced whole rather than merged field by field, so what is
   * published always describes one coherent moment.
   *
   * The edges are compared by value. A result is rebuilt from scratch each
   * time, so the shallow comparison the entity does by default would see two
   * new edge objects and publish a result identical to the current one.
   */
  public update(pagination: PaginationInfo) {
    if (isSamePaginationResult(this.value, pagination)) return

    this.mergeCompare(pagination)
  }
}
