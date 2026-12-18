import { detectMimeTypeFromUrl } from "@prose-reader/shared"
import {
  debounceTime,
  EMPTY,
  filter,
  merge,
  type Observable,
  type ObservedValueOf,
  shareReplay,
  skip,
  switchMap,
  takeUntil,
  tap,
} from "rxjs"
import type { ExtendedSettings } from "../../settings/SettingsInterface.ts"
import type { Pages } from "../../spine/Pages.ts"
import type { SpineItem } from "../../spineItem/SpineItem.ts"
import { setStylePropertyIfChanged } from "../../utils/dom.ts"
import { upsertCSSToFrame } from "../../utils/frames.ts"
import { isDefined } from "../../utils/isDefined.ts"
import { observeResize } from "../../utils/rxjs.ts"
import type { SafeAreaInsets } from "../../viewport/Viewport.ts"
import type { EnhancerOutput, RootEnhancer } from "../types/enhancer.ts"
import { createCoordinatesApi } from "./coordinates.ts"
import { createMovingSafePan$ } from "./createMovingSafePan$.ts"
import { createPlaceholderPages } from "./createPlaceholderPages.ts"
import { fixIframeScrollbar } from "./fixIframeScrollbar.ts"
import { fixReflowable } from "./fixReflowable.ts"
import { flagSpineItems } from "./flagSpineItems.ts"
import type { EnhancerLayoutInputSettings } from "./types.ts"

const defaultLayoutSettings: EnhancerLayoutInputSettings = {
  layoutAutoResize: `container`,
  pageHorizontalMargin: 24,
  pageVerticalMargin: 24,
  pageMarginsIncludeSafeArea: true,
  layoutLayerTransition: true,
}

/**
 * The space the layout leaves between each edge of a page and its text, in
 * pixels.
 */
export type PageMargins = {
  top: number
  right: number
  bottom: number
  left: number
  /**
   * The part of each margin that is there to keep the text clear of what
   * covers the edges of the screen, such as a notch: from the edge of the
   * page inwards. A user interface drawn in a margin, such as a running head,
   * goes in the rest of it.
   */
  safeAreaInsets: SafeAreaInsets
}

const NO_PAGE_MARGINS: PageMargins = {
  top: 0,
  right: 0,
  bottom: 0,
  left: 0,
  safeAreaInsets: { top: 0, right: 0, bottom: 0, left: 0 },
}

export type LayoutEnhancerOutput = {
  layout$: Observable<ObservedValueOf<Pages>>
  layoutInfo$: Observable<ObservedValueOf<Pages>>
  coordinates: ReturnType<typeof createCoordinatesApi>
  /**
   * The margins of the pages of `spineItem` as the current layout gives them.
   * A reflowable document gets the `pageVerticalMargin` and
   * `pageHorizontalMargin` settings, grown by the safe area insets the
   * viewport measured for the layout while `pageMarginsIncludeSafeArea` is
   * on. A pre-paginated document or an image fills its page and gets none.
   * A user interface drawn over the book, such as a running head, fits in
   * them. They change only with a layout: read them again on `layout$`.
   */
  getPageMargins: (spineItem: SpineItem) => PageMargins
}

export const layoutEnhancer =
  <InheritOptions, InheritOutput extends EnhancerOutput<RootEnhancer>>(
    next: (options: InheritOptions) => InheritOutput,
  ) =>
  (
    options: InheritOptions & Partial<EnhancerLayoutInputSettings>,
  ): Omit<InheritOutput, "settings"> &
    LayoutEnhancerOutput & {
      settings: ExtendedSettings<
        InheritOutput["settings"],
        EnhancerLayoutInputSettings
      >
    } => {
    const reader = next(options)
    const inheritedSettings: InheritOutput["settings"] = reader.settings
    const settings = inheritedSettings.extend(defaultLayoutSettings, options)

    /**
     * Whether the layout flows the document into columns, one per page, with
     * the page margins around its text. A pre-paginated document or an image
     * fills its page as it is.
     */
    const isLaidOutInColumns = (spineItem: SpineItem) => {
      const mimeType =
        spineItem.item.mediaType ?? detectMimeTypeFromUrl(spineItem.item.href)
      const isImage = !!mimeType?.startsWith(`image/`)

      return spineItem.renditionLayout === `reflowable` && !isImage
    }

    /**
     * The margins of every page laid out in columns: one set for all, since
     * the columns of a document share their width and their gap.
     */
    const getMarginsOfPageInColumns = (): PageMargins => {
      const {
        pageVerticalMargin,
        pageHorizontalMargin,
        pageMarginsIncludeSafeArea,
      } = settings.values
      const insets = pageMarginsIncludeSafeArea
        ? reader.viewport.value.safeAreaInsets
        : NO_PAGE_MARGINS.safeAreaInsets
      const sideInset = Math.max(insets.left, insets.right)
      const safeAreaInsets = {
        top: insets.top,
        right: sideInset,
        bottom: insets.bottom,
        left: sideInset,
      }

      return {
        top: pageVerticalMargin + safeAreaInsets.top,
        right: pageHorizontalMargin + safeAreaInsets.right,
        bottom: pageVerticalMargin + safeAreaInsets.bottom,
        left: pageHorizontalMargin + safeAreaInsets.left,
        safeAreaInsets,
      }
    }

    const getPageMargins = (spineItem: SpineItem): PageMargins =>
      isLaidOutInColumns(spineItem)
        ? getMarginsOfPageInColumns()
        : NO_PAGE_MARGINS

    reader.hookManager.register(`onViewportOffsetAdjust`, () => {
      /**
       * When adjusting the offset, there is a chance that pointer event being dispatched right after
       * have a wrong `clientX` / `pageX` etc. This is because even if the iframe
       * left value (once requested) is correct,
       * it does not seem to have been correctly taken by the browser when creating the event.
       * What we do here is that after a viewport adjustment we immediately force a reflow on the engine.
       *
       * @example
       * [pointer event] -> clientX = 50, left = 0, translated clientX = 50 (CORRECT)
       * [translate viewport] -> left = +100px
       * [pointer event] -> clientX = ~50, left = -100, translated clientX = ~-50 (INCORRECT)
       * [pointer event] -> clientX = 150, left = -100, translated clientX = 50 (CORRECT)
       *
       * For some reason the engine must be doing some optimization and unfortunately the first pointer event gets the clientX wrong.
       *
       * The bug can be observed by commenting this code, using CPU slowdown and increasing the throttle on the adjustment stream.
       * The bug seems to affect only chrome / firefox. Nor safari.
       *
       * Also we only need to use `getBoundingClientRect` once.
       *
       * @todo
       * Consider creating a bug ticket on both chromium and gecko projects.
       */
      for (const item of reader.spineItemsManager.items) {
        const frame = item.renderer.getDocumentFrame()

        if (frame) {
          void frame.getBoundingClientRect().left
          break
        }
      }
    })

    /**
     * @todo move to theming
     */
    reader.hookManager.register(`item.onBeforeLayout`, ({ item }) => {
      const spineItem = reader.spineItemsManager.get(item.id)

      if (!spineItem || !isLaidOutInColumns(spineItem)) return

      const margins = getPageMargins(spineItem)
      const pageSize = reader.viewport.pageSize
      // Each column starts `left` into its page and ends `right` before the
      // next one, so the columns line up with the pages.
      const width = pageSize.width - margins.left - margins.right
      const columnHeight = pageSize.height - margins.top - margins.bottom
      const isUsingVerticalWriting = spineItem.isUsingVerticalWriting()
      const columnWidth = isUsingVerticalWriting ? columnHeight : width
      const columnGap = isUsingVerticalWriting
        ? margins.top + margins.bottom
        : margins.left + margins.right

      const frame = spineItem.renderer.getDocumentFrame()

      if (frame) {
        upsertCSSToFrame(
          frame,
          `prose-layout-enhancer-css`,
          `
            body {
              width: ${width}px !important;
              margin: ${margins.top}px ${margins.right}px ${margins.bottom}px ${margins.left}px !important;
              column-gap: ${columnGap}px !important;
              column-width: ${columnWidth}px !important;
              height: ${columnHeight}px !important;
            }
            img, video, audio, object, svg {
              -max-width: ${columnWidth}px !important;
              -max-height: ${columnHeight}px !important;
            }
            table {
              max-width: ${columnWidth}px !important;
            }
            td {
              max-width: ${columnWidth}px;
            }
          `,
        )
      }
    })

    fixReflowable(reader)
    fixIframeScrollbar(reader)

    reader.hookManager.register(
      `item.onDocumentCreated`,
      ({ documentContainer }) => {
        /**
         * Hide document until it's ready
         */
        setStylePropertyIfChanged(documentContainer.style, `opacity`, `0`)
        if (settings.values.layoutLayerTransition) {
          setStylePropertyIfChanged(
            documentContainer.style,
            `transition`,
            `opacity 800ms`,
          )
        }
      },
    )

    const revealItemOnReady$ = reader.spineItemsObserver.itemStateChange$.pipe(
      filter(({ isReady }) => isReady),
      tap(({ item }) => {
        const element = item.renderer.documentContainer

        if (element) {
          setStylePropertyIfChanged(element.style, `opacity`, `1`)
        }
      }),
    )

    // @todo fix the pan-start issue
    // @todo maybe increasing the hammer distance before triggering pan as well
    // reader.registerHook(`item.onDocumentLoad`, ({frame}) => {
    //   frame.contentDocument?.body.addEventListener(`contextmenu`, e => {
    //     e.preventDefault()
    //   })
    // })

    /**
     * Lays out once the container has held a new size for a moment. The
     * observer lives as long as `layoutAutoResize` is on, not as long as the
     * settings object: a new observer reports the size it starts with, which
     * would lay out again at the same size. A report that leaves the viewport
     * at the size it was laid out at is dropped for the same reason, and so is
     * one of a container with no size, hidden under `display: none` for
     * example: its layout would wait for a size, and run once the container is
     * shown again, even at the size it was laid out at.
     */
    const layoutOnContainerResize$ = settings.watch([`layoutAutoResize`]).pipe(
      switchMap(({ layoutAutoResize }) =>
        layoutAutoResize === "container"
          ? reader.context.watch(`rootElement`).pipe(
              filter(isDefined),
              switchMap((element) =>
                observeResize(element).pipe(debounceTime(100)),
              ),
            )
          : EMPTY,
      ),
      filter(() => reader.viewport.hasNewSizeSinceLayout()),
      tap(() => {
        reader.layout()
      }),
    )

    const movingSafePan$ = createMovingSafePan$(reader)

    settings
      .watch([
        `pageHorizontalMargin`,
        `pageVerticalMargin`,
        `pageMarginsIncludeSafeArea`,
      ])
      .pipe(
        skip(1),
        tap(() => {
          reader.layout()
        }),
        takeUntil(reader.$.destroy$),
      )
      .subscribe()

    const layoutInfo$ = reader.spine.pages.pipe(
      shareReplay({ refCount: true, bufferSize: 1 }),
    )

    const flagSpineItems$ = flagSpineItems(reader)

    const placeholderPages$ = createPlaceholderPages(reader)

    merge(
      revealItemOnReady$,
      movingSafePan$,
      layoutOnContainerResize$,
      layoutInfo$,
      flagSpineItems$,
      placeholderPages$,
    )
      .pipe(takeUntil(reader.$.destroy$))
      .subscribe()

    return {
      ...reader,
      settings,
      layout$: reader.spine.layout$,
      layoutInfo$,
      coordinates: createCoordinatesApi(reader),
      getPageMargins,
    }
  }
