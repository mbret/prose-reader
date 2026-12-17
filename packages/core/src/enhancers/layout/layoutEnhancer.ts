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
import {
  setAttributeIfChanged,
  setStylePropertyIfChanged,
} from "../../utils/dom.ts"
import { upsertCSSToFrame } from "../../utils/frames.ts"
import { isDefined } from "../../utils/isDefined.ts"
import { observeResize } from "../../utils/rxjs.ts"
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
  pageVerticalMargin: 48,
  pageMaxTextWidth: 520,
  layoutLayerTransition: true,
}

/**
 * The space the layout leaves between the edges of a page and its text, in
 * pixels.
 */
export type PageMargins = {
  /** Above and below the text. */
  vertical: number
  /** Left and right of the text. */
  horizontal: number
}

export type LayoutEnhancerOutput = {
  layout$: Observable<ObservedValueOf<Pages>>
  layoutInfo$: Observable<ObservedValueOf<Pages>>
  coordinates: ReturnType<typeof createCoordinatesApi>
  /**
   * The margins of the pages of `spineItem`, at the current page size. A
   * reflowable document has the `pageVerticalMargin` and the
   * `pageHorizontalMargin`, which grows on a page wider than
   * `pageMaxTextWidth` and its margins. A pre-paginated document or an image
   * fills its page and has none. A user interface drawn over the book, such
   * as a running head, fits in them.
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

    const getPageMargins = (spineItem: SpineItem): PageMargins => {
      if (!isLaidOutInColumns(spineItem)) return { vertical: 0, horizontal: 0 }

      const { pageVerticalMargin, pageHorizontalMargin, pageMaxTextWidth } =
        settings.values
      /**
       * The margin that keeps the text within `pageMaxTextWidth`, rounded
       * down to a whole pixel as the columns are.
       */
      const marginThatCapsTheText =
        pageMaxTextWidth === false || spineItem.isUsingVerticalWriting()
          ? 0
          : Math.floor((reader.viewport.pageSize.width - pageMaxTextWidth) / 2)

      return {
        vertical: pageVerticalMargin,
        horizontal: Math.max(pageHorizontalMargin, marginThatCapsTheText),
      }
    }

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

      const { horizontal: pageHorizontalMargin, vertical: pageVerticalMargin } =
        getPageMargins(spineItem)
      const pageSize = reader.viewport.pageSize

      let columnWidth = pageSize.width - pageHorizontalMargin * 2
      const columnHeight = pageSize.height - pageVerticalMargin * 2
      let width = pageSize.width - pageHorizontalMargin * 2
      let columnGap = pageHorizontalMargin * 2

      if (spineItem.isUsingVerticalWriting()) {
        width = pageSize.width - pageHorizontalMargin * 2
        columnWidth = columnHeight
        columnGap = pageVerticalMargin * 2
      }

      const frame = spineItem.renderer.getDocumentFrame()

      if (frame) {
        upsertCSSToFrame(
          frame,
          `prose-layout-enhancer-css`,
          `
            body {
              width: ${width}px !important;
              margin: ${pageVerticalMargin}px ${pageHorizontalMargin}px !important;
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

    reader.hookManager.register(`item.onBeforeLayout`, ({ item }) => {
      const spineItem = reader.spineItemsManager.get(item.id)

      const element = spineItem?.renderer.documentContainer

      // @todo dont remember why i did this but there should be a reason. If i get time to explain
      if (settings.values.computedPageTurnMode !== `scrollable`) {
        // @todo see what's the impact
        if (element) {
          setAttributeIfChanged(element, `tab-index`, `0`)
        }
      }
    })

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
      .watch([`pageHorizontalMargin`, `pageVerticalMargin`, `pageMaxTextWidth`])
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
