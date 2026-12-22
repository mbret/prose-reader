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
 * The character data between two element children of `parent`, before the
 * first one or after the last one (EPUB CFI 3.1.1). It starts at the child
 * index `startChildIndex` and ends before `endChildIndex`: the index of the
 * element that ends it, or the number of children. A chunk is empty when
 * `nodes` is, even if it holds a comment.
 */
export type CharacterDataChunk = {
  parent: Node
  step: number
  startChildIndex: number
  endChildIndex: number
  nodes: {
    node: CharacterData
    childIndex: number
    charactersBefore: number
  }[]
}

/**
 * The chunks of character data of `parent`, in order: one more than its element
 * children. Only an element ends a chunk. Adjacent text nodes, CDATA sections
 * and the comments between them are in the same one, and its character offsets
 * count from its start (EPUB CFI 3.1.1).
 */
export const listCharacterDataChunks = (parent: Node): CharacterDataChunk[] => {
  const children = Array.from(parent.childNodes)
  const chunks: CharacterDataChunk[] = []
  let nodes: CharacterDataChunk["nodes"] = []
  let startChildIndex = 0
  let charactersBefore = 0

  const endChunkAt = (endChildIndex: number) => {
    chunks.push({
      parent,
      step: chunks.length * 2 + 1,
      startChildIndex,
      endChildIndex,
      nodes,
    })
    nodes = []
    startChildIndex = endChildIndex + 1
    charactersBefore = 0
  }

  for (const [childIndex, child] of children.entries()) {
    if (isElement(child)) {
      endChunkAt(childIndex)
    } else if (isCharacterData(child)) {
      nodes.push({ node: child, childIndex, charactersBefore })
      charactersBefore += child.data.length
    }
  }

  endChunkAt(children.length)

  return chunks
}

/**
 * The DOM position a chunk offset lands on. A boundary between two nodes lands
 * at the start of the later one. The end of the chunk lands before the element
 * that ends it, as in a DOM range, or at the end of the last node when no
 * element does. An offset past the chunk keeps its excess on the last node.
 * Without an offset, the position is the first node, with no offset. In an
 * empty chunk, it is always the start of the chunk in `parent`.
 */
export const locateInCharacterDataChunk = (
  { parent, startChildIndex, endChildIndex, nodes }: CharacterDataChunk,
  offset: number | undefined,
): { node: Node; offset: number | undefined } => {
  const first = nodes[0]
  const last = nodes.at(-1)

  if (!first || !last) return { node: parent, offset: startChildIndex }
  if (offset === undefined) return { node: first.node, offset }

  const isEndedByElement = endChildIndex < parent.childNodes.length

  if (
    isEndedByElement &&
    offset === last.charactersBefore + last.node.data.length
  ) {
    return { node: parent, offset: endChildIndex }
  }

  const { node, charactersBefore } =
    nodes.find(
      ({ node, charactersBefore }) =>
        offset < charactersBefore + node.data.length,
    ) ?? last

  return { node, offset: offset - charactersBefore }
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
