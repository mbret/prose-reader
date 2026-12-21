import type { GetResource, Reader } from "@prose-reader/core"
import { linkBridge } from "@webview-bridge/web"
import { map, merge, Subscription, switchMap } from "rxjs"
import type {
  ProseBridgeStore,
  ProsePostMessageSchema,
  ReaderState,
} from "../shared/index.ts"

// Annotated rather than inferred: `Reader` is a large enough type that
// declaration emit gives up serialising the inferred shape (TS7056).
export type ReaderBridgeController = {
  /**
   * The reader currently rendering, or `undefined` before the first `load`
   * event and while one is being replaced.
   */
  getReader: () => Reader | undefined
}

export const createReaderBridge = () => {
  const bridge = linkBridge<ProseBridgeStore, ProsePostMessageSchema>({
    onReady: async () => {
      // bridge ready
    },
  })

  return bridge
}

export const bridgeReader = ({
  bridge,
  createReader,
  getResource,
  containerElement,
}: {
  /**
   * Factory invoked for every `load` event coming from the native side. The
   * bridge loads the book of the event in the reader it returns: the
   * manifest, and where to open it. A reader renders a single book: a
   * subsequent `load` destroys the previous reader and creates a fresh one.
   */
  createReader: () => Reader
  /**
   * How the reader gets the resources of each book the native side sends,
   * as the `getResource` of a book. Without it, the reader fetches the href
   * of each item.
   */
  getResource?: GetResource
  bridge: ReturnType<typeof createReaderBridge>
  containerElement: HTMLElement
}): ReaderBridgeController => {
  let current: { reader: Reader; subscription: Subscription } | undefined

  bridge.addEventListener("load", ({ load, options: { manifest, target } }) => {
    // Unsubscribe before destroying, so nothing the old reader emits while it
    // shuts down reaches the native side. Not every reader stream completes
    // on destroy (pagination does not), so the subscription is what ends.
    current?.subscription.unsubscribe()
    current?.reader.destroy()
    current = undefined

    const reader = createReader()

    try {
      reader.load({ manifest, getResource }, { target })
    } catch (error) {
      reader.destroy()

      throw error
    }

    const subscription = new Subscription()

    current = { reader, subscription }

    reader.mount(containerElement)

    const state$ = merge(
      reader.pagination.state$.pipe(
        map((pagination): Partial<ReaderState> => ({ pagination })),
      ),
      reader.book$.pipe(
        switchMap((book) =>
          book.hasVerticalWriting$.pipe(
            map(
              (hasVerticalWriting): Partial<ReaderState> => ({
                book: {
                  manifest: book.manifest,
                  isRTL: book.isRTL,
                  isFullyPrePaginated: book.isFullyPrePaginated,
                  isSpreadAllowed: book.isSpreadAllowed,
                  hasVerticalWriting,
                },
              }),
            ),
          ),
        ),
      ),
      reader.navigation.readingPosition$.pipe(
        map((readingPosition): Partial<ReaderState> => ({ readingPosition })),
      ),
    )

    subscription.add(
      state$.subscribe((state) => {
        bridge.report(load, state)
      }),
    )
  })

  bridge.addEventListener("turnRight", () => {
    current?.reader.navigation.turnRight()
  })

  bridge.addEventListener("turnLeft", () => {
    current?.reader.navigation.turnLeft()
  })

  return {
    getReader: () => current?.reader,
  }
}
