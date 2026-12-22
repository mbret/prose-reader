import { detectMimeTypeFromUrl, isShallowEqual } from "@prose-reader/shared"
import {
  BehaviorSubject,
  debounceTime,
  distinctUntilChanged,
  EMPTY,
  filter,
  map,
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
import { extendReader } from "../extendReader.ts"
import type { EnhancerOutput, RootEnhancer } from "../types/enhancer.ts"
import { createCoordinatesApi } from "./coordinates.ts"
import { createMovingSafePan$ } from "./createMovingSafePan$.ts"
import { createPlaceholderPages } from "./createPlaceholderPages.ts"
import { fixIframeScrollbar } from "./fixIframeScrollbar.ts"
import { fixReflowable } from "./fixReflowable.ts"
import { flagSpineItems } from "./flagSpineItems.ts"
import {
  measureSafeAreaInsetsOverReader,
  NO_SAFE_AREA_INSETS,
  observeScreenOrientationChange,
} from "./safeAreaInsets.ts"
import type { EnhancerLayoutInputSettings, SafeAreaInsets } from "./types.ts"

const defaultLayoutSettings: EnhancerLayoutInputSettings = {
  layoutAutoResize: `container`,
  // Room above and below the text for a line of interface, such as a running
  // head.
  pageMarginTop: 48,
  pageMarginBottom: 48,
  pageMarginRight: 24,
  pageMarginLeft: 24,
  pageMaxTextWidth: 520,
  safeAreaInsets: `auto`,
  layoutLayerTransition: true,
}

/**
 * The space the layout leaves between each edge of a page and its text, in
 * pixels. The sides are those of the page on screen, whatever the direction
 * of the text.
 */
export type PageMargins = {
  top: number
  right: number
  bottom: number
  left: number
  /**
   * The part of each margin that keeps the text clear of what covers the
   * edges of the screen, such as a notch, from the edge of the page inwards.
   * A user interface drawn in a margin, such as a running head, goes in the
   * rest of it.
   */
  safeAreaInsets: SafeAreaInsets
}

const NO_PAGE_MARGINS: PageMargins = {
  top: 0,
  right: 0,
  bottom: 0,
  left: 0,
  safeAreaInsets: NO_SAFE_AREA_INSETS,
}

export type LayoutEnhancerOutput = {
  layout$: Observable<ObservedValueOf<Pages>>
  layoutInfo$: Observable<ObservedValueOf<Pages>>
  coordinates: ReturnType<typeof createCoordinatesApi>
  /**
   * The margins of the pages of `spineItem`. For a reflowable document, each
   * is the `pageMarginTop`, `pageMarginRight`, `pageMarginBottom` or
   * `pageMarginLeft` setting, grown by the inset on its side that the
   * `safeAreaInsets` setting gives. The left and right margins are each at
   * least what centers text of `pageMaxTextWidth` on the page. None for a
   * pre-paginated document or an image, which fill their page.
   *
   * The margins follow the page size and the insets of the last layout: read
   * them again on `layout$`. Every page of a document has the same margins. A
   * user interface drawn over the book, such as a running head, fits in them.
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
     * The safe area insets of the screen over the reader, or none while it is
     * not mounted.
     */
    const measureSafeAreaInsetsOfScreen = (): SafeAreaInsets => {
      const { rootElement } = reader.context.value

      return rootElement
        ? measureSafeAreaInsetsOverReader({
            viewportElement: reader.viewport.value.element,
            readerRootElement: rootElement,
          })
        : NO_SAFE_AREA_INSETS
    }

    /**
     * The safe area insets of the screen as the last layout read them. With
     * the setting at "auto", each layout of the reader reads them as it
     * measures the viewport, before it lays out any item.
     */
    const safeAreaInsetsOfScreenAtLayout = new BehaviorSubject(
      NO_SAFE_AREA_INSETS,
    )

    reader.viewport.layout$
      .pipe(
        filter(() => settings.values.safeAreaInsets === `auto`),
        map(measureSafeAreaInsetsOfScreen),
        takeUntil(reader.$.destroy$),
      )
      .subscribe(safeAreaInsetsOfScreenAtLayout)

    const getPageMargins = (spineItem: SpineItem): PageMargins => {
      if (!isLaidOutInColumns(spineItem)) return NO_PAGE_MARGINS

      const {
        pageMarginTop,
        pageMarginRight,
        pageMarginBottom,
        pageMarginLeft,
        pageMaxTextWidth,
        safeAreaInsets: safeAreaInsetsSetting,
      } = settings.values
      const safeAreaInsets =
        safeAreaInsetsSetting === `auto`
          ? safeAreaInsetsOfScreenAtLayout.value
          : safeAreaInsetsSetting || NO_SAFE_AREA_INSETS
      /**
       * The left and right margin that centers text of `pageMaxTextWidth` on
       * the page, rounded down to a whole pixel. A side whose own margin is
       * larger, as over a notch, keeps it.
       */
      const sideMarginThatCentersMaxTextWidth =
        pageMaxTextWidth === false || spineItem.isUsingVerticalWriting()
          ? 0
          : Math.floor((reader.viewport.pageSize.width - pageMaxTextWidth) / 2)

      return {
        top: pageMarginTop + safeAreaInsets.top,
        right: Math.max(
          sideMarginThatCentersMaxTextWidth,
          pageMarginRight + safeAreaInsets.right,
        ),
        bottom: pageMarginBottom + safeAreaInsets.bottom,
        left: Math.max(
          sideMarginThatCentersMaxTextWidth,
          pageMarginLeft + safeAreaInsets.left,
        ),
        safeAreaInsets,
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

      const margins = getPageMargins(spineItem)
      const pageSize = reader.viewport.pageSize
      const width = pageSize.width - margins.left - margins.right
      const columnHeight = pageSize.height - margins.top - margins.bottom
      const isUsingVerticalWriting = spineItem.isUsingVerticalWriting()
      const columnWidth = isUsingVerticalWriting ? columnHeight : width
      /**
       * A column and the gap after it fill a page: the gap holds the end
       * margin of the column's page and the start margin of the next one.
       */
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

    /**
     * Turned from one landscape to the other, a phone moves its notch to the
     * other side without resizing anything, so no layout would follow. With
     * the insets read from the screen, a turn that changes them lays out
     * again.
     */
    const layoutOnScreenTurnThatMovesSafeArea$ = settings
      .watch([`safeAreaInsets`])
      .pipe(
        switchMap(({ safeAreaInsets }) => {
          const window = reader.context.document.defaultView

          return safeAreaInsets === `auto` && window
            ? observeScreenOrientationChange(window)
            : EMPTY
        }),
        filter(
          () =>
            !isShallowEqual(
              measureSafeAreaInsetsOfScreen(),
              safeAreaInsetsOfScreenAtLayout.value,
            ),
        ),
        tap(() => {
          reader.layout()
        }),
      )

    const movingSafePan$ = createMovingSafePan$(reader)

    settings
      .watch([
        `pageMarginTop`,
        `pageMarginRight`,
        `pageMarginBottom`,
        `pageMarginLeft`,
        `pageMaxTextWidth`,
        `safeAreaInsets`,
      ])
      .pipe(
        // An app that gives new insets equal to the last ones changes nothing.
        distinctUntilChanged((previous, current) =>
          isShallowEqual(previous, current, { customEqual: isShallowEqual }),
        ),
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
      layoutOnScreenTurnThatMovesSafeArea$,
      layoutInfo$,
      flagSpineItems$,
      placeholderPages$,
    )
      .pipe(takeUntil(reader.$.destroy$))
      .subscribe()

    return extendReader(reader, {
      settings,
      layout$: reader.spine.layout$,
      layoutInfo$,
      coordinates: createCoordinatesApi(reader),
      getPageMargins,
    })
  }
