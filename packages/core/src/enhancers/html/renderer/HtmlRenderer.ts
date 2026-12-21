import { detectMimeTypeFromUrl, parseContentType } from "@prose-reader/shared"
import { filter, from, of, switchMap, tap } from "rxjs"
import { DocumentRenderer } from "../../../spineItem/renderer/DocumentRenderer.ts"
import { isHtmlTagElement, setAttributeIfChanged } from "../../../utils/dom.ts"
import {
  upsertCSSToFrame,
  waitForFrameLoad,
  waitForFrameReady,
} from "../../../utils/frames.ts"
import { waitForSwitch } from "../../../utils/rxjs.ts"
import { loadAssets, unloadAssets } from "./assets.ts"
import { attachFrameSrc, revokeFrameObjectUrl } from "./attachFrameSrc.ts"
import { createFrameElement } from "./createFrameElement.ts"
import {
  createHtmlPageFromResource,
  decodeBytesOfContentType,
  getMediaTypeOfItemResource,
  IMAGE_MEDIA_TYPES_REQUIRING_TRANSFORM,
} from "./createHtmlPageFromResource.ts"
import prePaginatedStyle from "./prePaginated/pre-paginated.css?inline"
import { renderPrePaginated } from "./prePaginated/renderPrePaginated.ts"
// import reflowableImageStyle from "./reflowable/reflowable-image.css?inline"
import { renderReflowable } from "./reflowable/renderReflowable.ts"

/** The media types of a page that is parsed into a headless document. */
const MEDIA_TYPES_OF_PARSABLE_PAGE: DOMParserSupportedType[] = [
  `application/xhtml+xml`,
  `application/xml`,
  `text/html`,
  `text/xml`,
]

export class HtmlRenderer extends DocumentRenderer {
  onCreateDocument() {
    return of(createFrameElement(this.context.document))
  }

  onLoadDocument() {
    const frameElement = this.getFrameElement()

    if (!frameElement) throw new Error(`invalid frame`)

    return of(frameElement).pipe(
      attachFrameSrc({
        item: this.item,
        resourcesHandler: this.resourcesHandler,
        settings: this.settings,
      }),
      /**
       * Preload iframes only when the viewport is stable to avoid competing with
       * navigation/transition work on the main thread.
       */
      waitForSwitch(this.bookContext.bridgeEvent.viewportFree$),
      tap((frameElement) => {
        /**
         * Attach hidden so parsing/layout/asset work can start off-screen.
         * We reveal only once load + assets + fonts are ready.
         */
        this.prepareFrameForAttach(frameElement)
        this.attach()
      }),
      waitForFrameLoad,
      tap((frameElement) => {
        if (this.isPrePaginated()) {
          upsertCSSToFrame(frameElement, `prose-reader-css`, prePaginatedStyle)
        } else {
          if (this.isImageType()) {
            // upsertCSSToFrame(
            //   frameElement,
            //   `prose-reader-css`,
            //   reflowableImageStyle,
            // )
          } else {
            // upsertCSSToFrame(frameElement, `prose-reader-css`, reflowableStyle)
          }
        }
      }),
      loadAssets({
        manifest: this.bookContext.manifest,
        item: this.item,
        settings: this.settings,
      }),
      /**
       * A frame with no layout requests none of its fonts, so its fonts read
       * as ready before they arrive. A document loading while the viewport
       * has no size, its container hidden, waits for one first.
       */
      waitForSwitch(this.viewport.isSized$.pipe(filter((isSized) => isSized))),
      waitForFrameReady,
      tap((frameElement) => {
        this.revealFrameAfterReady(frameElement)
      }),
    )
  }

  onUnload() {
    const frameElement = this.getFrameElement()

    unloadAssets(frameElement)
    revokeFrameObjectUrl(frameElement)
  }

  onLayout({
    minPageSpread,
    blankPagePosition,
    spreadPosition,
  }: {
    minPageSpread: number
    blankPagePosition: `before` | `after` | `none`
    spreadPosition: `none` | `left` | `right`
  }) {
    const { width: pageWidth, height: pageHeight } = this.viewport.pageSize
    const frameElement = this.getFrameElement()

    if (!frameElement) return of(undefined)

    /**
     * When we have scrollable content, we use "native" touch event from the frame instead of
     * our own gestures.
     * @todo move this into scroll navigator
     */
    const isTouchEnabled =
      this.settings.values.computedPageTurnMode === `scrollable`

    if (frameElement.contentDocument?.documentElement) {
      setAttributeIfChanged(
        frameElement.contentDocument.documentElement,
        `data-prose-reader-html-renderer-spread-position`,
        spreadPosition,
      )
      if (isTouchEnabled) {
        frameElement.contentDocument?.documentElement.classList.add(
          `prose-reader-html-renderer-touch-enabled`,
        )
      } else {
        frameElement.contentDocument?.documentElement.classList.remove(
          `prose-reader-html-renderer-touch-enabled`,
        )
      }
    }

    if (this.isPrePaginated()) {
      const dims = renderPrePaginated({
        blankPagePosition,
        frameElement,
        isRTL: this.bookContext.isRTL,
        minPageSpread,
        pageHeight,
        pageWidth,
        spreadPosition,
      })

      return of(dims)
    }

    const isUsingVerticalWriting = !!this.writingMode?.startsWith(`vertical`)
    const isImageType = this.isImageType()

    const measuredSize = renderReflowable({
      pageHeight,
      pageWidth,
      frameElement,
      manifest: this.bookContext.manifest,
      renditionFlow:
        this.item.renditionFlow ?? this.bookContext.manifest.renditionFlow,
      blankPagePosition,
      isUsingVerticalWriting,
      isRTL: this.bookContext.isRTL,
      minPageSpread,
      isImageType,
      enableTouch: isTouchEnabled,
    })

    /**
     * A layout runs in every load status. During a load the frame is in the
     * page: blank at first, then with a document whose assets and fonts are
     * not all in. A blank frame is 0 high in a scrolled book. It stays in the
     * page as it is when an unload cancels the load, until its release. The
     * frame is still laid out then, but what it measures is not the size of
     * the document. The item gets a size from it only while the document is
     * loaded.
     */
    return of(this.value.loadStatus === `loaded` ? measuredSize : undefined)
  }

  onRenderHeadless() {
    // An image has no text, so its resource is not fetched: a book of
    // images, such as a comic, has one for each page.
    if (this.isImageType()) return of(undefined)

    return from(this.resourcesHandler.fetchResource()).pipe(
      switchMap(async (resource) => {
        const mediaTypeOfResource = getMediaTypeOfItemResource(
          resource,
          this.item,
        )

        // An item can be an image without a manifest or an extension that
        // says so. Its page is not built, which would decode the image.
        if (
          IMAGE_MEDIA_TYPES_REQUIRING_TRANSFORM.some(
            (mediaType) => mediaType === mediaTypeOfResource,
          )
        ) {
          return undefined
        }

        // The headless document is the page the frame loads, parsed: a cfi
        // made in one resolves in the other.
        const page = await createHtmlPageFromResource(resource, this.item)
        const mediaTypeOfPage = parseContentType(page.type)
        const parsableMediaType = MEDIA_TYPES_OF_PARSABLE_PAGE.find(
          (mediaType) => mediaType === mediaTypeOfPage,
        )

        if (!parsableMediaType) return undefined

        return new DOMParser().parseFromString(
          decodeBytesOfContentType(await page.arrayBuffer(), page.type),
          parsableMediaType,
        )
      }),
    )
  }

  private isPrePaginated = () => {
    return (
      this.item.renditionLayout === `pre-paginated` ||
      (!this.item.renditionLayout &&
        this.bookContext.manifest.renditionLayout === `pre-paginated`)
    )
  }

  private getMediaTypeOfItem = () =>
    this.item.mediaType ?? detectMimeTypeFromUrl(this.item.href)

  private isImageType = () => !!this.getMediaTypeOfItem()?.startsWith(`image/`)

  private getFrameElement() {
    const frame = this.documentContainer

    if (!isHtmlTagElement(frame, "iframe")) return

    return frame
  }

  private prepareFrameForAttach(frameElement: HTMLIFrameElement) {
    /**
     * Keep the frame out of interaction/paint while it warms up.
     * `contain` limits parent invalidation during this preload phase.
     */
    frameElement.style.setProperty(`visibility`, `hidden`)
    frameElement.style.setProperty(`pointer-events`, `none`)
    frameElement.style.setProperty(`contain`, `layout paint size`)
    frameElement.style.setProperty(`display`, `block`)
  }

  private revealFrameAfterReady(frameElement: HTMLIFrameElement) {
    frameElement.style.removeProperty(`visibility`)
    frameElement.style.removeProperty(`pointer-events`)
    frameElement.style.removeProperty(`contain`)
  }

  // @todo optimize
  public getComputedStyleAfterLoad() {
    const frame = this.getFrameElement()

    const body = frame?.contentDocument?.body

    if (body) {
      return frame?.contentWindow?.getComputedStyle(body)
    }
  }

  get mayContainText() {
    if (!this.isImageType()) return true

    // An SVG image is a document, whose `text` elements hold text.
    return !!this.getMediaTypeOfItem()?.startsWith(`image/svg+xml`)
  }

  get writingMode() {
    if (this.isImageType()) return undefined

    return this.getComputedStyleAfterLoad()?.writingMode as
      | `vertical-rl`
      | `horizontal-tb`
      | undefined
  }

  get readingDirection() {
    const writingMode = this.writingMode

    if (writingMode === `vertical-rl`) {
      return `rtl`
    }

    const direction = this.getComputedStyleAfterLoad()?.direction

    switch (direction) {
      case `ltr`:
      case `inherit`:
      case `initial`: {
        return `ltr`
      }

      case `rtl`:
        return `rtl`

      default:
        return undefined
    }
  }

  getDocumentFrame() {
    return this.getFrameElement()
  }
}
