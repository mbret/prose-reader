import type { CfiRange, CfiSideBias, ParsedCfi } from "./parse.ts"

/**
 * The characters that a CFI escapes with `^` in a value (EPUB CFI 2.2,
 * `special-chars`): [ ] ^ , ( ) ; =
 */
export const CFI_SPECIAL_CHARS = /[[\]^,();=]/g

/**
 * Escape special characters in a CFI string
 * @param str The string to escape
 * @returns The escaped string
 */
export function cfiEscape(str: string): string {
  return str.replace(CFI_SPECIAL_CHARS, `^$&`)
}

/**
 * Whether a value is a side bias the grammar allows (EPUB CFI 3.1.9).
 */
export const isCfiSideBias = (
  value: string | undefined,
): value is CfiSideBias => value === "a" || value === "b"

/** Both coordinates are percentages of the image or video (EPUB CFI 3.1.6). */
export function assertSpatialOffset(x: number, y: number) {
  if (!(x >= 0 && x <= 100 && y >= 0 && y <= 100)) {
    throw new RangeError(
      "Expected both spatial coordinates to be from 0 to 100",
    )
  }
}

/**
 * Whether a name and its values make a parameter that the grammar allows,
 * once their escapes are read (EPUB CFI 2.2, `parameter`): a name that is
 * not empty and has no space, and values that are not empty.
 */
export const isParameterTheGrammarAllows = (name: string, values: string[]) =>
  name !== "" &&
  !name.includes(" ") &&
  values.length > 0 &&
  !values.includes("")

/**
 * Regular expression to check if a string is a valid CFI. Its values can hold
 * line breaks, such as a text assertion spanning lines, so it matches across
 * them.
 */
export const isCFI = /^epubcfi\(([\s\S]*)\)$/

/**
 * @important Make it non browser runtime specific
 */
export const isElement = (node: Node): node is Element =>
  node.nodeType === Node.ELEMENT_NODE

/**
 * @important Make it non browser runtime specific
 */
// biome-ignore lint/suspicious/noExplicitAny: TODO
export const isNode = (node: any): node is Node =>
  typeof node === "object" &&
  node !== null &&
  "nodeType" in node &&
  (node.nodeType === Node.ELEMENT_NODE ||
    node.nodeType === Node.TEXT_NODE ||
    node.nodeType === Node.CDATA_SECTION_NODE)

/**
 * Text and CDATA nodes: the character data a CFI step can address
 * (EPUB CFI 3.1.1). Comments and processing instructions are ignored.
 */
export const isCharacterData = (node: Node): node is CharacterData =>
  node.nodeType === Node.TEXT_NODE || node.nodeType === Node.CDATA_SECTION_NODE

/**
 * The even step of an element: twice its 1-based position among its parent's
 * element children.
 */
export const getElementStep = (node: Node): number => {
  const parent = node.parentNode
  let elements = 0

  for (let i = 0; parent && i < parent.childNodes.length; i++) {
    const child = parent.childNodes[i]

    if (!child) break
    if (isElement(child)) elements++
    if (child === node) break
  }

  return elements * 2
}

/**
 * The step of the chunk of character data at a boundary between the children
 * of `parent`, before its child `childIndex` as in a DOM range, and the
 * number of characters that chunk holds before the boundary.
 *
 * Character data between two element children forms one chunk with an odd
 * index (1 before the first element, 3 after it, and so on), whatever the
 * number of DOM nodes it spans: adjacent text nodes, CDATA sections and the
 * comments between them all belong to the same chunk, and a character offset
 * counts from its start. A chunk can be empty, such as the one between two
 * elements with nothing between them (EPUB CFI 3.1.1).
 */
export const getCharacterDataStepAt = (
  parent: Node,
  childIndex: number,
): { step: number; charactersBeforeBoundary: number } => {
  let elementsBefore = 0
  let charactersBeforeBoundary = 0

  for (const child of Array.from(parent.childNodes).slice(0, childIndex)) {
    if (isElement(child)) {
      elementsBefore++
      charactersBeforeBoundary = 0
    } else if (isCharacterData(child)) {
      charactersBeforeBoundary += child.data.length
    }
  }

  return { step: elementsBefore * 2 + 1, charactersBeforeBoundary }
}

/**
 * What an odd step addresses under `parent`: the first node of its chunk of
 * character data, or, when that chunk is empty, the boundary it stands for in
 * the parent (the child index right after the preceding element, 0 before
 * the first one). `undefined` when the parent has fewer element children
 * than the step needs.
 */
export type CharacterDataChunk =
  | { kind: "node"; node: CharacterData }
  | { kind: "boundary"; parent: Node; childIndex: number }

export const findCharacterDataChunk = (
  parent: Node,
  step: number,
): CharacterDataChunk | undefined => {
  const chunk = (step - 1) / 2
  let elementsBefore = 0
  let childIndex = 0

  for (let i = 0; i < parent.childNodes.length; i++) {
    const child = parent.childNodes[i]

    if (!child) break

    if (isElement(child)) {
      elementsBefore++
      if (elementsBefore > chunk) break
      childIndex = i + 1
    } else if (elementsBefore === chunk && isCharacterData(child)) {
      return { kind: "node", node: child }
    }
  }

  return elementsBefore < chunk
    ? undefined
    : { kind: "boundary", parent, childIndex }
}

/**
 * The DOM position a chunk offset lands on, counting from `first`, the
 * chunk's first node. A boundary between two nodes lands at the start of the
 * later one: at the start of the next node of character data, or, at the end
 * of the chunk, before the element that ends it, as in a DOM range. An offset
 * past the chunk keeps its excess on the last node.
 */
export const locateInCharacterDataChunk = (
  first: CharacterData,
  offset: number,
): { node: Node; offset: number } => {
  let node = first
  let base = 0
  let sibling: Node | null = first

  while (sibling && !isElement(sibling)) {
    if (isCharacterData(sibling)) {
      node = sibling

      if (offset < base + sibling.data.length) {
        return { node, offset: offset - base }
      }

      base += sibling.data.length
    }

    sibling = sibling.nextSibling
  }

  const parent = node.parentNode

  if (sibling && parent && offset === base) {
    return {
      node: parent,
      offset: Array.prototype.indexOf.call(parent.childNodes, sibling),
    }
  }

  return { node, offset: offset - (base - node.data.length) }
}

/**
 * Whether a parsed CFI points at the resource of an indirection and nothing
 * in it: nothing after its last `!`, such as `epubcfi(/6/2[cover]!)`.
 */
export function isIndirectionOnly(parsed: ParsedCfi): boolean {
  if (isParsedCfiRange(parsed)) return false

  return (
    parsed.steps.length > 1 &&
    parsed.steps.at(-1)?.length === 0 &&
    parsed.offset === undefined
  )
}

/**
 * Check if a parsed CFI is a range
 */
export function isParsedCfiRange(parsed: ParsedCfi): parsed is CfiRange {
  return "parent" in parsed
}
