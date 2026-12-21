import {
  type ProseParsedCfi,
  type Reader,
  type ReaderBook,
  removeStylePropertyIfPresent,
  type SpineItem,
  setStylePropertyIfChanged,
} from "@prose-reader/core"
import {
  combineLatest,
  defer,
  distinctUntilChanged,
  EMPTY,
  finalize,
  ignoreElements,
  map,
  merge,
  type Observable,
  pairwise,
  ReplaySubject,
  share,
  startWith,
  switchMap,
  takeUntil,
  tap,
} from "rxjs"
import {
  getHighlightBoxesOfRange,
  type HighlightBox,
} from "./getHighlightBoxesOfRange.ts"

/** A highlight of a range of the book, as `paintHighlight` takes it. */
export type Highlight = {
  /**
   * The range, as `reader.book.cfi.parseCfi()` parses its cfi. The highlight is
   * painted in the spine item that the cfi names. A cfi that is not a range
   * resolves to no range: the highlight then has its container and no box.
   */
  parsedCfi: ProseParsedCfi
  /**
   * The color of the boxes, as a CSS color. The boxes paint it at 40%
   * opacity, so the content under them shows through.
   */
  color: string
  /**
   * Whether the boxes take the pointer events over them, with a pointer
   * cursor: a tap there reaches a box, not the content under it. A link
   * under the highlight then cannot be tapped, and a selection cannot start
   * there. When `false`, the default, the events go through the boxes.
   */
  isTappable?: boolean
}

/** The elements of a highlight, as `paintHighlight` draws them. */
export type HighlightElements = {
  /**
   * The element of the highlight, in the element of its spine item, over the
   * document of the spine item. It stays the same until the document unloads.
   * It takes no pointer event. Its inline style takes, after each layout, the
   * properties of the inline style of the element of the document, `position`
   * and `top` when that style has no `position`, `opacity` and
   * `pointer-events`: those belong to the highlight. A property or an
   * attribute that the caller sets on it otherwise stays, such as `z-index`
   * to choose which highlight is on top.
   */
  container: HTMLElement
  /**
   * One element per box, in the container, in the order of the content. The
   * first child of a box paints the color. The box itself is opaque: a
   * border, or a child added after the first, shows as it is. Each draw makes
   * new boxes: mark them again at each emission.
   */
  boxes: readonly HTMLElement[]
}

type HighlightAppearance = Required<Pick<Highlight, "color" | "isTappable">>

type DrawnBox = { boxElement: HTMLElement; colorElement: HTMLElement }

const OPACITY_OF_COLOR = "40%"

const isSameAppearance = (
  previous: HighlightAppearance,
  next: HighlightAppearance,
) => previous.color === next.color && previous.isTappable === next.isTappable

/** The inline style of an element, by property. */
type InlineStyle = ReadonlyMap<string, string>

const readInlineStyle = ({ style }: HTMLElement) =>
  new Map(
    Array.from(style, (property) => [
      property,
      style.getPropertyValue(property),
    ]),
  )

/**
 * The style that places the container over the document: the inline style of
 * the element of the document, which gives its position and its size, and
 * keeps a transform, such as the scale of a pre-paginated document, which the
 * boxes need too.
 */
const getStyleOverDocument = (
  documentContainer: HTMLElement | undefined,
): InlineStyle => {
  const style = documentContainer
    ? readInlineStyle(documentContainer)
    : new Map<string, string>()

  if (!style.get("position")) {
    style.set("position", "absolute")
    style.set("top", "0")
  }

  style.set("opacity", "1")
  style.set("pointer-events", "none")

  return style
}

/**
 * Sets the properties of `style` on the container, and removes those of
 * `previousStyle` that `style` no longer has. It leaves the other properties
 * as they are: the caller can set them.
 */
const placeContainerOverDocument = (
  container: HTMLElement,
  previousStyle: InlineStyle,
  style: InlineStyle,
) => {
  for (const property of previousStyle.keys()) {
    if (!style.has(property)) {
      removeStylePropertyIfPresent(container.style, property)
    }
  }

  for (const [property, value] of style) {
    setStylePropertyIfChanged(container.style, property, value)
  }
}

const createBox = (
  ownerDocument: Document,
  { left, top, right, bottom }: HighlightBox,
): DrawnBox => {
  const boxElement = ownerDocument.createElement("div")
  const colorElement = ownerDocument.createElement("div")

  boxElement.style.cssText = `position: absolute; left: ${left}px; top: ${top}px; width: ${right - left}px; height: ${bottom - top}px;`
  colorElement.style.cssText = `width: 100%; height: 100%; opacity: ${OPACITY_OF_COLOR};`
  boxElement.appendChild(colorElement)

  return { boxElement, colorElement }
}

const applyAppearanceToBoxes = (
  drawnBoxes: readonly DrawnBox[],
  { color, isTappable }: HighlightAppearance,
) => {
  for (const { boxElement, colorElement } of drawnBoxes) {
    setStylePropertyIfChanged(colorElement.style, "background-color", color)
    // An empty value removes the property: the box then takes the
    // `pointer-events: none` of its container.
    setStylePropertyIfChanged(
      boxElement.style,
      "pointer-events",
      isTappable ? "auto" : "",
    )
    setStylePropertyIfChanged(
      boxElement.style,
      "cursor",
      isTappable ? "pointer" : "",
    )
  }
}

/**
 * Paints the highlight in a spine item while its document stays loaded and
 * laid out: it resolves the cfi once for each cfi, and measures and draws the
 * boxes again after each layout of the item.
 */
const paintInReadySpineItem = (
  book: ReaderBook,
  spineItem: SpineItem,
  highlight$: Observable<Highlight>,
) =>
  defer(() => {
    const ownerDocument = spineItem.containerElement.ownerDocument
    const documentContainer = spineItem.renderer.documentContainer
    const container = ownerDocument.createElement("div")

    spineItem.containerElement.appendChild(container)

    const rangeOfHighlight$ = highlight$.pipe(
      map(({ parsedCfi }) => parsedCfi),
      distinctUntilChanged(),
      map((parsedCfi) => book.cfi.resolveCfi(parsedCfi).range ?? undefined),
    )

    const layoutOfSpineItem$ = spineItem.didLayout$.pipe(startWith(undefined))

    /**
     * The boxes are measured in the document, so where the container is
     * does not change them, and it is placed apart from them.
     */
    const containerPlacedOverDocument$ = layoutOfSpineItem$.pipe(
      map(() => getStyleOverDocument(documentContainer)),
      startWith<InlineStyle>(new Map()),
      pairwise(),
      tap(([previousStyle, style]) => {
        placeContainerOverDocument(container, previousStyle, style)
      }),
      ignoreElements(),
    )

    const drawnBoxes$ = combineLatest([
      rangeOfHighlight$,
      layoutOfSpineItem$,
    ]).pipe(
      map(([range]) => {
        const drawnBoxes = range
          ? getHighlightBoxesOfRange(range, {
              isUsingVerticalWriting: spineItem.isUsingVerticalWriting(),
            }).map((box) => createBox(ownerDocument, box))
          : []

        if (container.firstChild || drawnBoxes.length > 0) {
          container.replaceChildren(
            ...drawnBoxes.map(({ boxElement }) => boxElement),
          )
        }

        return drawnBoxes
      }),
    )

    const appearance$ = highlight$.pipe(
      map(
        ({ color, isTappable = false }): HighlightAppearance => ({
          color,
          isTappable,
        }),
      ),
      distinctUntilChanged(isSameAppearance),
    )

    /**
     * Each draw takes the appearance of the latest highlight before it emits,
     * so it emits boxes styled as the highlight that caused it. A change of
     * the appearance alone restyles the boxes and emits nothing.
     */
    const drawnElements$ = drawnBoxes$.pipe(
      switchMap((drawnBoxes) => {
        const drawnElements: HighlightElements = {
          container,
          boxes: drawnBoxes.map(({ boxElement }) => boxElement),
        }

        return appearance$.pipe(
          tap((appearance) => {
            applyAppearanceToBoxes(drawnBoxes, appearance)
          }),
          map(() => drawnElements),
          distinctUntilChanged(),
        )
      }),
    )

    return merge(containerPlacedOverDocument$, drawnElements$).pipe(
      finalize(() => {
        container.remove()
      }),
    )
  })

/**
 * Paints the latest highlight of `highlight$` for as long as the returned
 * observable is subscribed to, in the spine item that its cfi names in the
 * book the reader shows, while the document of that spine item is loaded and
 * laid out.
 *
 * - It paints when the document loads, and again each time it loads, once
 *   it is laid out.
 * - It measures and draws the boxes again after each layout of the spine
 *   item, and when the cfi changes. It draws nothing else again: another
 *   highlight keeps its boxes.
 * - A change of `color` or `isTappable` alone restyles the boxes it drew.
 * - It removes the highlight when the document unloads, when the
 *   subscription ends, and when the reader is destroyed. The observable then
 *   completes.
 *
 * It paints at once when the document is already laid out, and emits the
 * elements it drew, in the same call. It emits the elements again after each
 * draw. `highlight$` can complete: the latest highlight stays painted.
 */
export const paintHighlight = (
  reader: Reader,
  highlight$: Observable<Highlight>,
): Observable<HighlightElements> =>
  defer(() => {
    /**
     * Keeps the latest highlight once `highlight$` completes: a document that
     * loads later still paints it.
     */
    const latestHighlight$ = highlight$.pipe(
      share({
        connector: () => new ReplaySubject<Highlight>(1),
        resetOnComplete: false,
      }),
    )

    return reader.book$.pipe(
      switchMap((book) =>
        latestHighlight$.pipe(
          map(({ parsedCfi }) =>
            book.spineItemsManager.get(parsedCfi.itemIndex),
          ),
          distinctUntilChanged(),
          switchMap((spineItem) =>
            spineItem
              ? spineItem.isReady$.pipe(
                  switchMap((isReady) =>
                    isReady
                      ? paintInReadySpineItem(book, spineItem, latestHighlight$)
                      : EMPTY,
                  ),
                )
              : EMPTY,
          ),
        ),
      ),
      takeUntil(reader.$.destroy$),
    )
  })
