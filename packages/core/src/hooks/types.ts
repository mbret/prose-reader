import type { Manifest } from "@prose-reader/shared"
import type { Observable } from "rxjs"
import type { LayoutInputs } from "../spine/LayoutInputs.ts"
import type { SpineItem } from "../spineItem/SpineItem.ts"

/** What the `item.onBeforeLayout` and `item.onAfterLayout` hooks get. */
export type SpineItemLayoutHookParams = {
  /**
   * The spine item the layout lays out. It is the item itself, so a hook
   * needs no lookup that could find an item of another book.
   */
  spineItem: SpineItem
  /**
   * What the layout lays the item out for, such as the page size and the
   * settings. Read these, not the values the viewport or the settings have
   * when the hook runs.
   */
  layoutInputs: LayoutInputs
  /** Where the layout puts a blank page next to the item, in a spread. */
  blankPagePosition: "before" | "after" | "none"
  /** The width the layout gives the item at least, in pixels. */
  minimumWidth: number
}

export type AsyncHookParams = {
  signal: AbortSignal
}

export interface SyncHook<Name, Params, Result> {
  name: Name
  runFn: (params: Params) => Result
}

export interface AsyncHook<Name, Params, Result> {
  name: Name
  runFn: (params: AsyncHookParams & Params) => Promise<Result>
}

export type Hook<Name, Params, Result> =
  SyncHook<Name, Params, Result> | AsyncHook<Name, Params, Result>

export type CoreHook =
  | {
      /*
       * Hook called as soon as the renderer document is created (not loaded) and not attached to the
       * dom. You can take advantage of this hook to manipulate the document, prepare
       * styles, do some operations, etc. Your actions might be limited since at this stage
       * the document content is not known.
       */
      name: `item.onDocumentCreated`
      runFn: (params: {
        itemId: string
        documentContainer: HTMLElement
      }) => void
    }
  | {
      name: "cfi.afterGenerate"
      runFn: (params: {
        cfi: string
        spineItem: Manifest["spineItems"][number]
      }) => string | undefined
    }
  | {
      name: "cfi.beforeResolve"
      runFn: (params: { cfi: string }) => string | undefined
    }
  | {
      /**
       * Hook called as soon as the document is loaded.
       * You can take advantage of this hook to manipulate the loaded document, add styles,
       * update things around such as the dom etc. Note that the document is already
       * attached to the dom at this stage. If your operations can be done on the prepared layers
       * you should try to do so as much as possible.
       *
       * The item is still `loading` while these run, so its `loadedDocument`
       * is undefined: reach the document through the renderer's frame.
       */
      name: `item.onDocumentLoad`
      runFn: (
        params: AsyncHookParams & {
          itemId: string
          documentContainer: HTMLElement
        },
      ) => Promise<void>
    }
  | {
      /**
       * Hook called before a document is released, once for every document
       * `item.onDocumentCreated` ran on: when it is unloaded, when its load
       * fails, or when the reader is destroyed. A load still in progress is
       * cancelled first, so its `item.onDocumentLoad` hooks are aborted by the
       * time this runs.
       *
       * Synchronous: unload also runs during a synchronous `destroy`, before the
       * document is torn down and its container detached, so the hook is
       * guaranteed to observe the live document.
       */
      name: `item.onDocumentUnload`
      runFn: (params: {
        itemId: string
        documentContainer: HTMLElement
      }) => void
    }
  | {
      /**
       * Hook called each time a layout lays out a spine item, before its
       * renderer does. A change to the document here, such as its styles,
       * counts in the size the layout gives the item.
       */
      name: "item.onBeforeLayout"
      runFn: (params: SpineItemLayoutHookParams) => void
    }
  | {
      /**
       * Hook called each time a layout has laid out a spine item, once its
       * renderer gave the item its size.
       */
      name: "item.onAfterLayout"
      runFn: (params: SpineItemLayoutHookParams) => void
    }
  /**
   * before the container of the item is attached to the dom
   */
  | {
      name: "item.onBeforeContainerAttach"
      runFn: (params: {
        element: HTMLElement
        item: Manifest["spineItems"][number]
      }) => void
    }
  | {
      name: "onViewportOffsetAdjust"
      runFn: (params: undefined) => void
    }

// biome-ignore lint/suspicious/noExplicitAny: TODO
export type HookExecution<H extends Hook<any, any, any>> = {
  name: string
  id: string | undefined
  destroyFn: () => Observable<unknown>
  ref: H
}

export type HookFrom<
  // biome-ignore lint/suspicious/noExplicitAny: TODO
  H extends Hook<any, any, any>,
  Name extends H["name"],
> = H extends infer HK
  ? HK extends H
    ? HK["name"] extends Name
      ? HK
      : never
    : never
  : never

export type HookParams<
  // biome-ignore lint/suspicious/noExplicitAny: TODO
  H extends Hook<any, any, any>,
  Name extends H["name"],
> = Parameters<HookFrom<H, Name>["runFn"]>[0]

export type HookResult<
  // biome-ignore lint/suspicious/noExplicitAny: TODO
  H extends Hook<any, any, any>,
  Name extends H["name"],
> = ReturnType<HookFrom<H, Name>["runFn"]>

export type AsyncHookName<
  // biome-ignore lint/suspicious/noExplicitAny: TODO
  H extends Hook<any, any, any>,
> = H extends infer HK
  ? HK extends H
    ? ReturnType<HK["runFn"]> extends Promise<unknown>
      ? HK["name"]
      : never
    : never
  : never

export type SyncHookName<
  // biome-ignore lint/suspicious/noExplicitAny: TODO
  H extends Hook<any, any, any>,
> = H extends infer HK
  ? HK extends H
    ? ReturnType<HK["runFn"]> extends Promise<unknown>
      ? never
      : HK["name"]
    : never
  : never
