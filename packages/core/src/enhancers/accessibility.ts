import {
  removeAttributeIfPresent,
  setAttributeIfChanged,
} from "../utils/dom.ts"
import { upsertCSSToFrame } from "../utils/frames.ts"
import { extendReader } from "./extendReader.ts"
import type { EnhancerOutput, RootEnhancer } from "./types/enhancer.ts"

const XLINK_NAMESPACE = `http://www.w3.org/1999/xlink`

/**
 * The elements of a document that can take the focus, and every `a`: the ones
 * a browser puts in the tab order by default, and the ones the document gives
 * a tab index. `isAnchorWithoutTarget` filters out each `a` that cannot.
 *
 * Not the `area` of an image map: it has no box, so an intersection observer
 * reports it off screen even while its image is on screen.
 */
const FOCUSABLE_ELEMENTS_SELECTOR = [
  `a`,
  `button`,
  `input`,
  `select`,
  `textarea`,
  `iframe`,
  `audio[controls]`,
  `video[controls]`,
  `summary`,
  `[contenteditable]`,
  `[tabindex]`,
].join(`,`)

/**
 * Whether an element is an `a` with no target, which cannot take the focus
 * unless the document gives it a tab index. An SVG link can name its target
 * with `xlink:href`, which a selector matches only with a namespace,
 * `a[*|href]`, and not every DOM implementation parses one.
 */
const isAnchorWithoutTarget = (element: Element) =>
  element.localName === `a` &&
  !element.hasAttribute(`href`) &&
  !element.hasAttributeNS(XLINK_NAMESPACE, `href`) &&
  !element.hasAttribute(`tabindex`)

/**
 * Keeps the tab order of the keyboard to what is on screen. The frame of each
 * loaded document, and each focusable element of the document, leaves the tab
 * order while none of it is on screen, and gets its own tab index back once
 * some of it is. Without that, Tab moves the focus to a link on a page
 * that is not shown, or to the frame of a spine item that is not shown, and
 * the reader does not go there. It covers the elements of a document when the
 * document loads, not the ones a script of the book adds later, nor the links
 * of an image map.
 *
 * It also forces a visible focus ring, which some books remove.
 */
export const accessibilityEnhancer =
  <InheritOptions, InheritOutput extends EnhancerOutput<RootEnhancer>>(
    next: (options: InheritOptions) => InheritOutput,
  ) =>
  (options: InheritOptions): InheritOutput => {
    const reader = next(options)

    /**
     * The `tabindex` attribute of each observed element as it was before the
     * element first left the tab order, or `null` when it had none.
     */
    const ownTabIndexByElement = new WeakMap<Element, string | null>()

    const IntersectionObserverCtor =
      reader.context.document.defaultView?.IntersectionObserver ??
      IntersectionObserver

    /**
     * An element counts as on screen once some of its area is: one that only
     * touches the edge of the screen is reported intersecting, with a ratio of
     * 0, as the frame of the next spine item is. The threshold makes the
     * observer report that ratio leaving 0, which its default one, 0, does not
     * for an element that already touched the edge.
     */
    const tabOrderObserver = new IntersectionObserverCtor(
      (entries) => {
        entries.forEach(({ target, intersectionRatio }) => {
          if (intersectionRatio === 0) {
            setAttributeIfChanged(target, `tabindex`, `-1`)

            return
          }

          const ownTabIndex = ownTabIndexByElement.get(target) ?? null

          if (ownTabIndex === null) {
            removeAttributeIfPresent(target, `tabindex`)
          } else {
            setAttributeIfChanged(target, `tabindex`, ownTabIndex)
          }
        })
      },
      { threshold: Number.EPSILON },
    )

    const takeOutOfTabOrderWhileOffScreen = (element: Element) => {
      if (!ownTabIndexByElement.has(element)) {
        ownTabIndexByElement.set(element, element.getAttribute(`tabindex`))
      }

      tabOrderObserver.observe(element)

      return () => tabOrderObserver.unobserve(element)
    }

    const cleanupByItemId = new Map<string, () => void>()

    reader.hookManager.register(`item.onDocumentLoad`, async ({ itemId }) => {
      cleanupByItemId.get(itemId)?.()
      cleanupByItemId.delete(itemId)

      const item = reader.spineItemsManager.get(itemId)

      if (!item) return

      const frame = item.renderer.getDocumentFrame()

      if (!frame) return

      upsertCSSToFrame(
        frame,
        `prose-reader-accessibility`,
        `
              :focus-visible {
                ${
                  /*
                  Some epubs remove the outline, this is not good practice since it reduce accessibility.
                  We will try to restore it by force.
                */ ``
                }
                outline: -webkit-focus-ring-color auto 1px;
              }
            `,
      )

      // A screen reader announces a frame by its name. The title of the
      // document names the spine item it shows. A label, not a `title`, so
      // that no tooltip shows over the page.
      const titleOfDocument = frame.contentDocument?.title

      if (titleOfDocument) {
        setAttributeIfChanged(frame, `aria-label`, titleOfDocument)
      }

      const focusableElements = [
        frame,
        ...Array.from(
          frame.contentDocument?.body.querySelectorAll(
            FOCUSABLE_ELEMENTS_SELECTOR,
          ) ?? [],
        ).filter((element) => !isAnchorWithoutTarget(element)),
      ]
      const stopObserving = focusableElements.map(
        takeOutOfTabOrderWhileOffScreen,
      )

      cleanupByItemId.set(itemId, () => {
        stopObserving.forEach((stop) => {
          stop()
        })
      })
    })

    reader.hookManager.register(`item.onDocumentUnload`, ({ itemId }) => {
      cleanupByItemId.get(itemId)?.()
      cleanupByItemId.delete(itemId)
    })

    return extendReader(reader, {})
  }
