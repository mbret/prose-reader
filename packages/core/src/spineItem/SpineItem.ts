import type { Manifest } from "@prose-reader/shared"
import { defer, merge, type Observable, share, takeUntil, tap } from "rxjs"
import type { BookContext } from "../book/BookContext.ts"
import { HTML_PREFIX_SPINE_ITEM } from "../constants.ts"
import type { Context } from "../context/Context.ts"
import type { HookManager } from "../hooks/HookManager.ts"
import type { ReaderSettingsManager } from "../settings/ReaderSettingsManager.ts"
import {
  createLayoutInputsBeforeFirstLayout,
  type LayoutInputs,
} from "../spine/LayoutInputs.ts"
import { ReactiveEntity } from "../utils/ReactiveEntity.ts"
import type { Viewport } from "../viewport/Viewport.ts"
import { DefaultRenderer } from "./renderer/DefaultRenderer.ts"
import type {
  DocumentLoad,
  DocumentRenderer,
} from "./renderer/DocumentRenderer.ts"
import { ResourceHandler } from "./resources/ResourceHandler.ts"
import {
  SpineItemLayout,
  type SpineItemLayoutParams,
} from "./SpineItemLayout.ts"
import { SpineItemPageGeometry } from "./SpineItemPageGeometry.ts"

export type SpineItemReference = string | SpineItem | number

/**
 * `loadStatus` and `loadError` are the load of the item's document, its
 * renderer's: a `loadError` goes only with `error`.
 */
export type SpineItemState = DocumentLoad & {
  /**
   * - Content has been loaded
   * - A first layout has been done
   */
  isReady: boolean
  /**
   * Whether the item awaits a layout: a layout request changed it, or a
   * layout of it started, and no layout of it completed since. The items
   * after one a request changes are not dirty: a layout lays them out only if
   * they move, and they are dirty from then until it is done.
   */
  isDirty: boolean
}

export class SpineItem extends ReactiveEntity<SpineItemState> {
  public readonly containerElement: HTMLElement
  public readonly renderer: DocumentRenderer
  public readonly resourcesHandler: ResourceHandler

  /**
   * Dispatched once the item has fully did layout. State is also updated before the dispatch.
   * - not dirty
   * - ready (if loaded)
   * - element adjusted
   */
  public readonly didLayout$: SpineItemLayout["didLayout$"]

  /**
   * Whether the item's document is loaded and laid out: true from the first
   * layout after the document loads, until it unloads.
   */
  public readonly isReady$: Observable<boolean>

  private readonly _layout: SpineItemLayout

  constructor(
    public item: Manifest[`spineItems`][number],
    public context: Context,
    public bookContext: BookContext,
    public settings: ReaderSettingsManager,
    public hookManager: HookManager,
    public readonly index: number,
    public viewport: Viewport,
  ) {
    super({
      loadStatus: "idle",
      isReady: false,
      isDirty: false,
      loadError: undefined,
    })

    this.isReady$ = this.watch(`isReady`)

    this.containerElement = createContainerElement(item, context.document)

    const rendererFactory = this.settings.values.getRenderer?.(item)

    this.resourcesHandler = new ResourceHandler(
      item,
      this.bookContext.getResource,
    )

    const rendererParams = {
      context,
      bookContext,
      settings,
      hookManager,
      item,
      containerElement: this.containerElement,
      resourcesHandler: this.resourcesHandler,
      viewport: this.viewport,
    }

    this.renderer = rendererFactory
      ? rendererFactory(rendererParams)
      : new DefaultRenderer(rendererParams)

    this._layout = new SpineItemLayout(this, bookContext, hookManager)

    const updateStateOnLoadStatus$ = this.renderer.state$.pipe(
      tap(({ documentContainer: _documentContainer, ...load }) => {
        this.updateState({ load })
      }),
    )

    this.didLayout$ = this._layout.didLayout$.pipe(
      tap(() => {
        // Grants the layout half of readiness. `updateState` keeps it only if
        // the document half holds too.
        this.updateState({
          isDirty: false,
          isReady: true,
        })
      }),
      share(),
    )

    merge(
      /**
       * @important
       * The order is important here. We want to ensure the state value
       * is set before dispatching the layout event. Elements reacting
       * to layout changes may rely on the state value to be updated.
       */
      updateStateOnLoadStatus$,
      this.didLayout$,
    )
      .pipe(takeUntil(this.destroy$))
      .subscribe()
  }

  /**
   * Attach the item container to the spine element. Deferred from construction
   * so that `item.onBeforeContainerAttach` hooks registered between
   * `createReader()` and `mount()` are honored. The container is built in the
   * reader's document (see `context.document`), so it already belongs to the
   * mount document when the hook runs.
   */
  attach = (parentElement: HTMLElement) => {
    this.hookManager.execute(`item.onBeforeContainerAttach`, {
      element: this.containerElement,
      item: this.item,
    })

    parentElement.appendChild(this.containerElement)
  }

  load = () => {
    this.renderer.load()
  }

  unload = () => {
    this.renderer.unload()
  }

  public markDirty = () => {
    this.updateState({
      isDirty: true,
    })
  }

  /**
   * Every state change goes through here so the invariants hold whoever
   * writes, rather than each writer having to remember them.
   *
   * Readiness means the renderer is loaded *and* a layout completed for it.
   * The two halves are granted by different streams, so a writer that drops
   * the document must not be able to leave readiness standing over it. The
   * load is written whole, its status with its error.
   */
  private updateState(update: {
    load?: DocumentLoad
    isReady?: boolean
    isDirty?: boolean
  }) {
    const {
      isReady: currentIsReady,
      isDirty: currentIsDirty,
      ...currentLoad
    } = this.value
    const load = update.load ?? currentLoad
    const isReady = update.isReady ?? currentIsReady

    this.mergeCompare({
      ...load,
      isDirty: update.isDirty ?? currentIsDirty,
      isReady: isReady && load.loadStatus === "loaded",
    })
  }

  public get loadedDocument(): Document | undefined {
    if (this.value.loadStatus !== `loaded`) return undefined

    return this.renderer.getDocumentFrame()?.contentDocument ?? undefined
  }

  public destroy = () => {
    if (this.isDestroyed) return

    super.destroy()

    this._layout.destroy()
    // the renderer needs the container attached to release its resources
    // (eg: revoking blobs requires a live frame document)
    this.renderer.destroy()
    this.containerElement.remove()
  }

  get element() {
    return this.containerElement
  }

  /**
   * @important
   * Do not use this value for layout and navigation. It will be in possible conflict
   * with the global reading direction. A book should not mix them anyway. A page can have
   * a different reading direction for style reason but it should be in theory pre-paginated.
   * For example an english page in a japanese manga. That's expected and will
   * be confined to a single page.
   */
  get readingDirection() {
    return this.renderer.readingDirection
  }

  isUsingVerticalWriting = () =>
    !!this.renderer.writingMode?.startsWith(`vertical`)

  get renditionLayout() {
    return this.renderer.renditionLayout
  }

  get layoutInfo() {
    return this._layout.layoutInfo
  }

  /**
   * The inputs that the last layout of the item was for, which `layoutInfo`
   * is the size for. `undefined` before its first layout.
   */
  get layoutInputs() {
    return this._layout.layoutInputs
  }

  /**
   * How the item divides into pages: its size at its last layout, with the
   * page size and the settings of that layout. Before its first layout, the
   * item has no size, with the inputs that the spine has before its first
   * layout.
   */
  get pageGeometry() {
    const layoutInputs =
      this.layoutInputs ??
      createLayoutInputsBeforeFirstLayout(this.settings.values)

    return new SpineItemPageGeometry({
      itemSize: this.layoutInfo,
      viewportPageSize: layoutInputs.pageSize,
      isUsingVerticalWriting: () => this.isUsingVerticalWriting(),
      isRTL: this.bookContext.isRTL,
      pageTurnDirection: layoutInputs.settings.computedPageTurnDirection,
    })
  }

  /**
   * Lays the item out for the inputs, once per subscription. The item is
   * dirty from the subscription until the layout completes, and stays dirty
   * if it does not.
   */
  public layout: SpineItemLayout["layout"] = (params, layoutInputs) =>
    defer(() => {
      this.markDirty()

      return this._layout.layout(params, layoutInputs)
    })

  /**
   * Whether laying the item out with these parameters and inputs would
   * change nothing: it is not dirty, and its last layout had these
   * parameters, at the page size of these inputs. Its container is then
   * where and what that layout would make it.
   */
  public isLaidOutWith = (
    params: SpineItemLayoutParams,
    layoutInputs: LayoutInputs,
  ) => !this.value.isDirty && this._layout.isLaidOutWith(params, layoutInputs)
}

const createContainerElement = (
  item: Manifest[`spineItems`][number],
  ownerDocument: Document,
) => {
  const element: HTMLElement = ownerDocument.createElement(`div`)
  element.setAttribute(`data-${HTML_PREFIX_SPINE_ITEM}`, "")
  element.classList.add(`spineItem`)
  element.classList.add(`spineItem-${item.renditionLayout ?? "reflowable"}`)
  element.style.cssText = `
    position: absolute;
    overflow: hidden;
  `
  // biome-ignore lint/complexity/useLiteralKeys: TODO
  element.dataset["isReady"] = `false`

  return element
}
