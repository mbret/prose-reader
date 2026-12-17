import { EMPTY, fromEvent, merge, switchMap, takeUntil, tap } from "rxjs"
import { isHtmlElement } from "../utils/dom.ts"
import type { NavigationEnhancerOutput } from "./navigation/types.ts"
import type { EnhancerOutput, RootEnhancer } from "./types/enhancer.ts"

const elementNamesUsingArrowKeys = new Set(["input", "select", "textarea"])

/**
 * Whether the element moves something of its own with the arrow keys: the
 * caret of a form field or of an element the user can edit, or the value of a
 * slider or a list.
 */
const isElementUsingArrowKeys = (element: EventTarget | null) =>
  isHtmlElement(element) &&
  (elementNamesUsingArrowKeys.has(element.localName) ||
    element.isContentEditable)

/**
 * Whether the key down is the reader's to handle: one press of a key alone,
 * on an element that does not use it, and that no handler before the
 * document's took. A widget of the app that handles an arrow key, such as a
 * slider, prevents its default, as it must to keep the page from scrolling.
 */
const isKeyDownForReader = (event: KeyboardEvent) =>
  !event.defaultPrevented &&
  !event.repeat &&
  !event.altKey &&
  !event.ctrlKey &&
  !event.metaKey &&
  !event.shiftKey &&
  !isElementUsingArrowKeys(event.target)

export const hotkeysEnhancer =
  <
    InheritOptions,
    InheritOutput extends EnhancerOutput<RootEnhancer> &
      NavigationEnhancerOutput,
  >(
    next: (options: InheritOptions) => InheritOutput,
  ) =>
  (options: InheritOptions): InheritOutput => {
    const reader = next(options)

    /** The side the key turns the page to, if it turns the page. */
    const getPageTurnSideOfKey = (key: string) => {
      const { computedPageTurnDirection, computedPageTurnMode } =
        reader.settings.values

      if (computedPageTurnMode === "scrollable") return undefined

      const [keyOfLeftTurn, keyOfRightTurn] =
        computedPageTurnDirection === "horizontal"
          ? [`ArrowLeft`, `ArrowRight`]
          : [`ArrowUp`, `ArrowDown`]

      if (key === keyOfLeftTurn) return `left`
      if (key === keyOfRightTurn) return `right`

      return undefined
    }

    const turnPageOnKeyDown = (document: Document) =>
      fromEvent<KeyboardEvent>(document, "keydown").pipe(
        tap((event) => {
          if (!isKeyDownForReader(event)) return

          const pageTurnSide = getPageTurnSideOfKey(event.key)

          if (!pageTurnSide) return

          // The key turns the page, so it does not also scroll the document.
          event.preventDefault()

          if (pageTurnSide === `left`) {
            reader.navigation.turnLeft()
          } else {
            reader.navigation.turnRight()
          }
        }),
      )

    merge(
      turnPageOnKeyDown(reader.context.document),
      ...reader.spineItemsManager.items.map((item) =>
        item.watch("loadStatus").pipe(
          switchMap(() => {
            const loadedDocument = item.loadedDocument

            return loadedDocument ? turnPageOnKeyDown(loadedDocument) : EMPTY
          }),
        ),
      ),
    )
      .pipe(takeUntil(reader.$.destroy$))
      .subscribe()

    return reader
  }
