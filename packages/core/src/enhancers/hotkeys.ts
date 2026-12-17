import {
  EMPTY,
  filter,
  fromEvent,
  merge,
  type Observable,
  share,
  switchMap,
  takeUntil,
} from "rxjs"
import type { ExtendedSettings } from "../settings/SettingsInterface.ts"
import { isHtmlElement } from "../utils/dom.ts"
import type { PageTurnSide } from "./navigation/resolvers/getNavigationForPageTurn.ts"
import type { NavigationEnhancerOutput } from "./navigation/types.ts"
import type { EnhancerOutput, RootEnhancer } from "./types/enhancer.ts"

export type EnhancerHotkeysInputSettings = {
  /**
   * The page turn of each key, by its `KeyboardEvent.key`. `{}` turns the
   * keyboard off.
   *
   * - `left`, `right`: the page on that side of the screen, when pages turn
   *   horizontally.
   * - `top`, `bottom`: the page on that side of the screen, when pages turn
   *   vertically.
   * - `previous`, `next`: the page before or after in the reading order, in
   *   either direction. In a right-to-left book, `next` turns to the left.
   *
   * A key turns the page only in controlled mode, when it is pressed alone,
   * outside an element that takes keyboard input, and when no handler before
   * the document's prevented its default. When it turns the page, it prevents
   * its default.
   */
  pageTurnKeys: Partial<
    Record<string, `left` | `right` | `top` | `bottom` | `previous` | `next`>
  >
}

export type HotkeysEnhancerOutput = {
  hotkeys: {
    /**
     * The key downs of the document the reader is in and of the document of
     * each loaded spine item, except those in an element that takes keyboard
     * input: a text field, a select or an editable element. A key pressed in
     * a spine item does not reach the reader's document, so this is where an
     * app listens for its shortcuts.
     */
    keyDown$: Observable<KeyboardEvent>
  }
}

const defaultHotkeysSettings: EnhancerHotkeysInputSettings = {
  pageTurnKeys: {
    ArrowLeft: `left`,
    ArrowRight: `right`,
    ArrowUp: `top`,
    ArrowDown: `bottom`,
    PageUp: `previous`,
    PageDown: `next`,
  },
}

const elementNamesTakingKeyboardInput = new Set(["input", "select", "textarea"])

/**
 * Whether the element does something of its own with the keys: moves the
 * caret of a form field or of an element the user can edit, or the value of a
 * slider or a list.
 */
const isElementTakingKeyboardInput = (element: EventTarget | null) =>
  isHtmlElement(element) &&
  (elementNamesTakingKeyboardInput.has(element.localName) ||
    element.isContentEditable)

/**
 * Whether the key down can turn the page: one press of a key alone, that no
 * handler before the document's took. A widget of the app that handles an
 * arrow key, such as a slider, prevents its default, as it must to keep the
 * page from scrolling.
 */
const isKeyDownForPageTurn = (event: KeyboardEvent) =>
  !event.defaultPrevented &&
  !event.repeat &&
  !event.altKey &&
  !event.ctrlKey &&
  !event.metaKey &&
  !event.shiftKey

export const hotkeysEnhancer =
  <
    InheritOptions,
    InheritOutput extends EnhancerOutput<RootEnhancer> &
      NavigationEnhancerOutput,
  >(
    next: (options: InheritOptions) => InheritOutput,
  ) =>
  (
    options: InheritOptions & Partial<EnhancerHotkeysInputSettings>,
  ): Omit<InheritOutput, "settings"> &
    HotkeysEnhancerOutput & {
      settings: ExtendedSettings<
        InheritOutput["settings"],
        EnhancerHotkeysInputSettings
      >
    } => {
    const reader = next(options)
    const inheritedSettings: InheritOutput["settings"] = reader.settings
    const settings = inheritedSettings.extend(defaultHotkeysSettings, options)

    const observeKeyDownOutsideKeyboardInput = (document: Document) =>
      fromEvent<KeyboardEvent>(document, "keydown").pipe(
        filter((event) => !isElementTakingKeyboardInput(event.target)),
      )

    const keyDown$ = merge(
      observeKeyDownOutsideKeyboardInput(reader.context.document),
      ...reader.spineItemsManager.items.map((item) =>
        item.watch("loadStatus").pipe(
          switchMap(() => {
            const loadedDocument = item.loadedDocument

            return loadedDocument
              ? observeKeyDownOutsideKeyboardInput(loadedDocument)
              : EMPTY
          }),
        ),
      ),
    ).pipe(takeUntil(reader.$.destroy$), share())

    /** The side of the screen the key turns the page to, if it turns it. */
    const getPageTurnSideOfKey = (key: string): PageTurnSide | undefined => {
      const { computedPageTurnDirection, computedPageTurnMode, pageTurnKeys } =
        settings.values
      const pageTurnOfKey = pageTurnKeys[key]

      if (!pageTurnOfKey || computedPageTurnMode === "scrollable") {
        return undefined
      }

      const isTurningHorizontally = computedPageTurnDirection === "horizontal"
      const isNextPageOnTheLeft =
        isTurningHorizontally && reader.context.isRTL()

      switch (pageTurnOfKey) {
        case `left`:
          return isTurningHorizontally ? `leftOrTop` : undefined
        case `right`:
          return isTurningHorizontally ? `rightOrBottom` : undefined
        case `top`:
          return isTurningHorizontally ? undefined : `leftOrTop`
        case `bottom`:
          return isTurningHorizontally ? undefined : `rightOrBottom`
        case `previous`:
          return isNextPageOnTheLeft ? `rightOrBottom` : `leftOrTop`
        case `next`:
          return isNextPageOnTheLeft ? `leftOrTop` : `rightOrBottom`
      }
    }

    keyDown$.subscribe((event) => {
      if (!isKeyDownForPageTurn(event)) return

      const pageTurnSide = getPageTurnSideOfKey(event.key)

      if (!pageTurnSide) return

      // The key turns the page, so it does not also scroll the document.
      event.preventDefault()

      if (pageTurnSide === `leftOrTop`) {
        reader.navigation.turnLeftOrTop()
      } else {
        reader.navigation.turnRightOrBottom()
      }
    })

    return {
      ...reader,
      settings,
      hotkeys: {
        keyDown$,
      },
    }
  }
