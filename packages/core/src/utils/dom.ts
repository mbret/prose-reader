import type { NodePosition } from "../navigation/types.ts"
import { Report } from "../report.ts"

export function setAttributeIfChanged(
  element: Element,
  name: string,
  value: string | number | boolean,
): void {
  const nextValue = String(value)

  if (element.getAttribute(name) !== nextValue) {
    element.setAttribute(name, nextValue)
  }
}

export function removeAttributeIfPresent(element: Element, name: string): void {
  if (element.hasAttribute(name)) {
    element.removeAttribute(name)
  }
}

export function setPropertyIfChanged<T, K extends keyof T>(
  object: T,
  key: K,
  value: T[K],
): void {
  if (object[key] !== value) {
    object[key] = value
  }
}

export function setStylePropertyIfChanged(
  style: CSSStyleDeclaration,
  property: string,
  value: string,
): void {
  if (style.getPropertyValue(property) !== value) {
    style.setProperty(property, value)
  }
}

export function removeStylePropertyIfPresent(
  style: CSSStyleDeclaration,
  property: string,
): void {
  if (style.getPropertyValue(property) !== ``) {
    style.removeProperty(property)
  }
}

export type Box = { left: number; right: number; top: number; bottom: number }

/**
 * Whether a rect overlaps a box on both axes. One that only touches an edge
 * of the box, such as text at the start of the next page, does not.
 */
const isRectInBox = (rect: DOMRect, box: Box) =>
  rect.right > box.left &&
  rect.left < box.right &&
  rect.bottom > box.top &&
  rect.top < box.bottom

const isElementNode = (node: Node): node is Element =>
  node.nodeType === Node.ELEMENT_NODE

const isTextNode = (node: Node): node is Text =>
  node.nodeType === Node.TEXT_NODE

/**
 * Whether the element has `display: contents`. Its rect is then empty, which
 * is read first: the style is asked for the few elements with no box only.
 */
const hasDisplayContents = (element: Element, elementRect: DOMRect) =>
  elementRect.width === 0 &&
  elementRect.height === 0 &&
  element.ownerDocument.defaultView?.getComputedStyle(element).display ===
    `contents`

/**
 * Whether the element lays out a text of white space only: its `white-space`
 * keeps white space or line feeds, as that of a `pre` does. A value this
 * does not know reads as one that collapses white space.
 */
const keepsWhiteSpace = (element: Element) =>
  /^(?:pre|break-spaces)/.test(
    element.ownerDocument.defaultView?.getComputedStyle(element).whiteSpace ??
      ``,
  )

const hasArea = (rect: DOMRect) => rect.width > 0 && rect.height > 0

/**
 * How many code units before an offset are read to find where its character
 * starts. The time to segment a string grows with its length, and a text can
 * be a whole book.
 */
const CODE_UNITS_READ_BEFORE_OFFSET = 32

const CODE_UNITS_OF_LONGEST_CODE_POINT = 2

/**
 * The offset where the character that holds the code unit at `offset`
 * starts. A character can be several code units: a letter and its accent,
 * or a consonant and its vowel sign.
 *
 * The code point at `offset` is read whole: half of a surrogate pair is a
 * character of its own.
 */
const getStartOfCharacterAt = (text: string, offset: number) => {
  const startOfSearch = Math.max(0, offset - CODE_UNITS_READ_BEFORE_OFFSET)
  const character = new Intl.Segmenter(undefined, { granularity: `grapheme` })
    .segment(
      text.slice(startOfSearch, offset + CODE_UNITS_OF_LONGEST_CODE_POINT),
    )
    .containing(offset - startOfSearch)

  return character ? startOfSearch + character.index : offset
}

/**
 * Where the text of `text` starts in `box`: the offset of its first character
 * there, in the order of the text. `undefined` when none of its text is in
 * `box`. `range` is one the lookup uses again for each text it measures.
 *
 * The offset comes from a search by halves on the rects of the code units.
 * The rects of a line do not show where the line starts. Text that runs
 * against the direction of its element starts at the other edge of its line.
 * A line that holds both directions can start in its middle.
 */
const getOffsetOfFirstCharacterInBox = (text: Text, box: Box, range: Range) => {
  const getRectsInBoxOfCodeUnits = (startOffset: number, endOffset: number) => {
    range.setStart(text, startOffset)
    range.setEnd(text, endOffset)

    return Array.from(range.getClientRects()).filter((rect) =>
      isRectInBox(rect, box),
    )
  }

  const rectsInBox = getRectsInBoxOfCodeUnits(0, text.length)

  if (rectsInBox.length === 0) return undefined

  /**
   * A code unit is in the box when one of its rects there has an area. An
   * empty rect can belong to a code unit that is not there. White space
   * collapsed between two lines has one at the end of the first, and in
   * Chromium one at the start of the second. A text with only empty rects in
   * the box shows empty lines there, as preformatted text does, and starts
   * at the first of them.
   */
  const isRectOfCodeUnitInBox = rectsInBox.some(hasArea) ? hasArea : () => true

  /**
   * The offset of the first code unit in the box, from `startOffset` to
   * before `endOffset`. One of these code units has to be in the box.
   */
  const findOffsetOfFirstCodeUnitInBox = (
    startOffset: number,
    endOffset: number,
  ): number => {
    if (endOffset - startOffset <= 1) return startOffset

    const middleOffset = startOffset + Math.floor((endOffset - startOffset) / 2)

    return getRectsInBoxOfCodeUnits(startOffset, middleOffset).some(
      isRectOfCodeUnitInBox,
    )
      ? findOffsetOfFirstCodeUnitInBox(startOffset, middleOffset)
      : findOffsetOfFirstCodeUnitInBox(middleOffset, endOffset)
  }

  /**
   * Firefox and WebKit give the rect of some characters of several code
   * units to their last code unit. The search can then end inside a
   * character.
   */
  return getStartOfCharacterAt(
    text.data,
    findOffsetOfFirstCodeUnitInBox(0, text.length),
  )
}

/**
 * The next thousandth, never the value itself, so that a place just below a
 * limit stays below it once its percent is turned back into pixels. It is at
 * most a fifth of a pixel lower in an image of 20,000 pixels.
 */
const getNextThousandth = (value: number) => Math.floor(value * 1000 + 1) / 1000

/**
 * The place in an image or a video that is at the top of a box, for one that
 * starts above it. `undefined` for one that starts in the box, to the pixel,
 * and for any other element: the place is then the element itself.
 */
const getSpatialOffsetAtTopOfBox = (
  element: Element,
  rect: DOMRect,
  box: Box,
): NodePosition["spatial"] => {
  const heightAboveBox = box.top - rect.top

  if (heightAboveBox < 1 || !element.matches("img, video, image"))
    return undefined

  return [0, getNextThousandth((heightAboveBox / rect.height) * 100)]
}

/**
 * The first node, in document order, with a box in `box`, and the offset in
 * it of the first character there. `box` is in the coordinates of the
 * document's own viewport, as `getClientRects()` measures them.
 *
 * A text comes before the elements that follow it in its parent: for
 * `<p>One <em>two</em></p>` at the start of the box, the node is `One `.
 *
 * A text has the offset of its first character in `box`, in the order of the
 * text, whatever the direction it is written in. An element has no offset:
 * the place is the element itself. An image or a video that starts above the
 * box, as one taller than a page does, has the place in it that is at the top
 * of the box.
 *
 * @todo optimize
 */
export const getFirstNodeInBox = (
  documentToSearch: Document,
  box: Box,
): NodePosition | undefined => {
  const range = documentToSearch.createRange()

  const getFirstNodeInBoxOfElement = (
    element: Element,
  ): NodePosition | undefined => {
    const elementRect = element.getBoundingClientRect()
    const isElementInBox = isRectInBox(elementRect, box)
    /**
     * A text is laid out in the box of its parent, so the texts of an
     * element that is out of the box are not measured: that is one layout
     * read less for each text before the box. An element with
     * `display: contents` has no box of its own: its text is in the box of
     * an ancestor.
     */
    const canHaveTextInBox =
      isElementInBox || hasDisplayContents(element, elementRect)
    // Worked out once, when the element has a blank text.
    let keepsWhiteSpaceOfElement: boolean | undefined

    for (const childNode of element.childNodes) {
      if (isElementNode(childNode)) {
        /**
         * @important
         * We cannot skip the children of an element that is out of the box:
         * a child can be positioned outside of its parent.
         */
        const nodeInBox = getFirstNodeInBoxOfElement(childNode)

        if (nodeInBox) return nodeInBox

        continue
      }

      if (!canHaveTextInBox || !isTextNode(childNode)) continue

      // Blank text between two elements is most of the texts of a document.
      // It has no box, unless its element keeps white space: a run of blank
      // lines in a `pre` can fill pages.
      if (!/\S/.test(childNode.data)) {
        keepsWhiteSpaceOfElement ??= keepsWhiteSpace(element)

        if (!keepsWhiteSpaceOfElement) continue
      }

      const offset = getOffsetOfFirstCharacterInBox(childNode, box, range)

      if (offset !== undefined) return { node: childNode, offset }
    }

    if (!isElementInBox) return undefined

    const spatial = getSpatialOffsetAtTopOfBox(element, elementRect, box)

    return spatial ? { node: element, spatial } : { node: element }
  }

  return getFirstNodeInBoxOfElement(documentToSearch.body)
}

export const getRangeFromNode = (node: Node, offset: number) => {
  if (
    node.nodeType !== Node.CDATA_SECTION_NODE &&
    node.nodeType !== Node.DOCUMENT_TYPE_NODE
  ) {
    const range = node.ownerDocument?.createRange()
    range?.selectNodeContents(node)

    try {
      if (offset <= (range?.endOffset || 0)) {
        range?.setStart(node, offset || 0)
      }
    } catch (e) {
      Report.error(e)
    }

    return range
  }

  return undefined
}

/**
 * The node after `node` in document order: its first child, or, with
 * `skipDescendants` or when it has none, the next sibling of it or of its
 * closest ancestor that has one. Never one of its ancestors.
 */
export const getNextNodeInDocumentOrder = (
  node: Node,
  { skipDescendants }: { skipDescendants: boolean },
) => {
  if (!skipDescendants && node.firstChild) return node.firstChild

  let nodeOrAncestor: Node | null = node

  while (nodeOrAncestor && !nodeOrAncestor.nextSibling) {
    nodeOrAncestor = nodeOrAncestor.parentNode
  }

  return nodeOrAncestor?.nextSibling ?? null
}

export const noopElement = () => document.createElement("div")

/**
 * Generic structural type checker - checks if an object has the expected properties
 * @param obj The object to check
 * @param requiredProps Array of property names that must exist
 * @param optionalMethods Array of method names that should be functions (optional)
 */
export function hasShape<T>(
  obj: unknown,
  requiredProps: (keyof T)[],
  optionalMethods: (keyof T)[] = [],
): obj is T {
  if (typeof obj !== "object" || obj === null) return false

  // Check required properties exist
  for (const prop of requiredProps) {
    if (!(prop in obj)) return false
  }

  // Check optional methods are functions
  for (const method of optionalMethods) {
    // biome-ignore lint/suspicious/noExplicitAny: TODO
    if (method in obj && typeof (obj as any)[method] !== "function") {
      return false
    }
  }

  return true
}

/**
 * Global env agnostic method to detect if an element is HtmlElement.
 *
 * @example
 * checking instance of element from iframe will not work because
 * `window.HtmlElement` is not the same as iframe.window.HtmlElement
 * element instanceof HtmlElement -> false
 *
 * isHtmlElement(element) -> true
 */
export function isHtmlElement(element: unknown): element is HTMLElement {
  return (
    hasShape<HTMLElement>(
      element,
      ["nodeType"],
      [],
      // biome-ignore lint/suspicious/noExplicitAny: TODO
    ) && (element as any).nodeType === Node.ELEMENT_NODE
  )
}

/**
 * Type guard function to check if an element is a specific HTML tag element
 * @param element The element to check
 * @param tagName The HTML tag name (e.g., 'div', 'span', 'a')
 * @returns True if the element is an HTMLElement of the specified tag
 */
export function isHtmlTagElement<K extends keyof HTMLElementTagNameMap>(
  element: unknown,
  tagName: K,
): element is HTMLElementTagNameMap[K] {
  return (
    isHtmlElement(element) &&
    element.tagName.toLowerCase() === tagName.toLowerCase()
  )
}

export function isHtmlRange(element: unknown): element is Range {
  return hasShape<Range>(
    element,
    [
      "startContainer",
      "endContainer",
      "startOffset",
      "endOffset",
      "collapsed",
      "commonAncestorContainer",
    ],
    ["setStart", "setEnd", "selectNodeContents"],
  )
}

export const injectCSS = (
  doc: Document,
  id: string,
  style: string,
  prepend?: boolean,
) => {
  const userStyle = doc.createElement(`style`)
  userStyle.id = id
  userStyle.textContent = style

  if (prepend) {
    doc.head.prepend(userStyle)
  } else {
    doc.head.appendChild(userStyle)
  }

  return () => {
    removeCSS(doc, id)
  }
}

export const removeCSS = (doc: Document, id: string) => {
  if (doc?.head) {
    const styleElement = doc.getElementById(id)

    if (styleElement) {
      styleElement.remove()
    }
  }
}
