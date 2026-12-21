import { ReactiveEntity } from "../utils/ReactiveEntity.ts"

export type ContextState = {
  /** The container the reader is mounted in, once `mount` has run. */
  rootElement?: HTMLElement
}

/**
 * What the reader keeps whatever book it shows: the document it creates its
 * DOM in and the container it is mounted in. What the reader knows about its
 * book is on `reader.book`.
 */
export class Context extends ReactiveEntity<ContextState> {
  /**
   * The document the reader creates all of its DOM in. This is the single
   * source of truth for DOM creation so the reader can be rendered inside a
   * foreign document (eg: an iframe's `contentDocument`). Defaults to the
   * ambient document; the container passed to `mount` must belong to it.
   */
  public readonly document: Document

  constructor(ownerDocument: Document = globalThis.document) {
    super({})

    this.document = ownerDocument
  }

  public update(newState: Partial<ContextState>) {
    this.mergeCompare(newState)
  }
}
