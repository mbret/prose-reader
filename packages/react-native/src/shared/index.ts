import type {
  Book,
  EnhancerPaginationInfo,
  GetResource,
  NavigationTarget,
  ReaderBook,
  ReadingPosition,
} from "@prose-reader/core"
import type { Bridge, BridgeStore } from "@webview-bridge/react-native"

/**
 * What the web side reports of `reader.book`: its values, and the latest value
 * of its vertical writing.
 */
export type ReaderBookState = Pick<
  ReaderBook,
  "manifest" | "isRTL" | "isFullyPrePaginated" | "isSpreadAllowed"
> & {
  hasVerticalWriting?: boolean
}

/**
 * What the native side sends with a `load`: the manifest of the book, and
 * where to open it. Only the targets that are plain data can cross the
 * bridge.
 */
export type ReaderLoadOptions = Pick<Book, "manifest"> & {
  target?: NavigationTarget<"cfi" | "spineItem">
}

/**
 * What the web side reports of the reader of the book last loaded. Each value
 * is `null` until that reader has reported it: `null` rather than `undefined`
 * because the bridge store drops `undefined` values, so a `load` could not
 * clear the previous book's otherwise.
 */
export type ReaderState = {
  pagination: EnhancerPaginationInfo | null
  book: ReaderBookState | null
  readingPosition: ReadingPosition | null
}

export interface BridgeState extends Bridge, ReaderState {
  /**
   * Called by the web side with part of its reader's state, and the `load`
   * that reader was created for. A report for any `load` but the latest is
   * dropped: the previous reader's can still be crossing the bridge when the
   * next `load` starts.
   */
  report: (load: number, state: Partial<ReaderState>) => Promise<void>
}

export type BridgeMethods = {
  getResource: (resource: Parameters<GetResource>[0]) => Promise<{
    data: string
    headers?: Record<string, string>
  }>
}

export type ProseBridgeStore = BridgeStore<BridgeMethods & BridgeState>

/**
 * A `load` as it crosses the bridge: the book to show and where, and which
 * load it is, for the web side to tag the reports of its reader with.
 */
export type ReaderLoadMessage = {
  load: number
  options: ReaderLoadOptions
}

export type ProsePostMessageSchema = {
  load: {
    validate: (data: unknown) => ReaderLoadMessage
  }
  turnRight: {
    validate: () => void
  }
  turnLeft: {
    validate: () => void
  }
}

export { useLiveRef } from "./useLiveRef.ts"
