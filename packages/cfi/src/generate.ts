/**
 * EPUB Canonical Fragment Identifier (CFI) utilities
 */

import {
  cfiEscape,
  findCommonAncestor,
  getCharacterDataStep,
  getElementStep,
  isCharacterData,
  isElement,
  isNode,
} from "./utils.ts"

/**
 * Options for generating CFIs
 */
export interface GenerateOptions {
  /**
   * Whether to include text assertions for more robust CFIs
   */
  includeTextAssertions?: boolean

  /**
   * The maximum length of text to use for text assertions
   * Default is 10 characters
   */
  textAssertionLength?: number

  /**
   * Whether to include a side bias assertion
   */
  includeSideBias?: "before" | "after"

  /**
   * Whether to include spatial coordinates (for image or video)
   * Values should be in the range 0-100, where (0,0) is top-left and (100,100) is bottom-right
   */
  spatialOffset?: [number, number]

  /**
   * Extension parameters to include in the CFI
   * Keys should be parameter names, values should be the parameter values
   * Vendor-specific parameters should be prefixed with 'vnd.' followed by the vendor name
   */
  extensions?: Record<string, string>
}

/**
 * Position in a document, consisting of a node and optional offset
 */
export interface CfiPosition {
  /**
   * The DOM node
   */
  node?: Node | null

  /**
   * Character offset within the node (for text nodes)
   */
  offset?: number

  /**
   * Temporal position in seconds (for audio/video content). A path ends at
   * one offset (EPUB CFI 2.2), so a position in a text node, or with an
   * `offset`, has no temporal offset.
   */
  temporal?: number

  /**
   * Spatial position as [x,y] coordinates (for image or video), with the same
   * limit as `temporal`.
   * Values should be in the range 0-100, where (0,0) is top-left and (100,100) is bottom-right
   */
  spatial?: [number, number]

  /**
   * Spine index (0-based) for the document containing the node
   */
  spineIndex?: number

  /**
   * ID of the spine item
   */
  spineId?: string
}

/**
 * Extract a suitable text assertion from a text node
 */
function extractTextAssertion(
  textNode: Node,
  offset?: number,
  options: GenerateOptions = {},
): string | null {
  if (!textNode.textContent || textNode.textContent.trim() === "") {
    return null
  }

  const textContent = textNode.textContent
  const maxLength = options.textAssertionLength || 10

  // If we have an offset, use the text around that position
  if (offset !== undefined && offset <= textContent.length) {
    // We'll take a portion before and after the offset
    const halfLength = Math.floor(maxLength / 2)
    const start = Math.max(0, offset - halfLength)
    const end = Math.min(textContent.length, offset + halfLength)
    return textContent.substring(start, end)
  }

  // Otherwise, just take the first part of the text
  return textContent.substring(0, Math.min(textContent.length, maxLength))
}

/**
 * Helper function to format spatial coordinates
 */
function formatSpatialOffset(spatial: [number, number]): string {
  const [x, y] = spatial
  // Ensure values are within 0-100 range
  const safeX = Math.max(0, Math.min(100, x))
  const safeY = Math.max(0, Math.min(100, y))
  return `@${safeX}:${safeY}`
}

/**
 * The offset that ends the path to a node (EPUB CFI 2.2): a character offset,
 * or else a temporal offset, a spatial offset or both. A character offset in
 * a chunk of character data counts from the start of the chunk, which `base`
 * gives, and a node of character data always gets one, so that it points at
 * that node and not at the start of its chunk.
 */
function generateOffset(
  node: Node | null,
  base: number,
  offset: number | undefined,
  temporal: number | undefined,
  spatial: [number, number] | undefined,
): string {
  const character = node && !isElement(node) ? base + (offset ?? 0) : offset

  if (character !== undefined) return `:${character}`

  return `${temporal === undefined ? "" : `~${temporal}`}${spatial === undefined ? "" : formatSpatialOffset(spatial)}`
}

/**
 * Helper function to add text assertion and side bias to a CFI string
 */
function addTextAssertionAndSideBias(
  cfi: string,
  textAssertion: string | null,
  sideBias?: "before" | "after",
): string {
  let result = cfi

  if (textAssertion) {
    result += `[${cfiEscape(textAssertion)}]`
  }

  if (sideBias) {
    const sideBiasChar = sideBias === "before" ? "b" : "a"
    // A step or an offset has one assertion, so the side bias goes in the
    // assertion it already has, such as the ID assertion of an element.
    if (result.endsWith("]")) {
      result = `${result.substring(0, result.length - 1)};s=${sideBiasChar}]`
    } else {
      result += `[;s=${sideBiasChar}]`
    }
  }

  return result
}

/**
 * The steps from the document element to a node. Character data is addressed
 * through the chunk of its parent it belongs to, and `base` is where the node
 * starts in that chunk (EPUB CFI 3.1.1). Any other node that is not an
 * element (a comment) is ignored by the specification, so it gets the step of
 * the chunk it sits in.
 */
function generateSteps(node: Node | null): { steps: string; base: number } {
  let steps = ""
  let base = 0
  let currentNode: Node | null = node

  if (node && !isElement(node)) {
    const parentNode = node.parentNode

    if (!parentNode) {
      throw new Error("Text node doesn't have a parent")
    }

    const characterDataStep = getCharacterDataStep(node)

    steps = `/${characterDataStep.step}`
    base = characterDataStep.base
    currentNode = parentNode
  }

  // Build the CFI path from the current node up to the html element
  while (currentNode?.parentNode) {
    const step = getElementStep(currentNode)

    // If the node has an ID, add it to the CFI
    if (isElement(currentNode) && currentNode.id) {
      steps = `/${step}[${cfiEscape(currentNode.id)}]${steps}`
    } else {
      steps = `/${step}${steps}`
    }

    // If we've reached the html element, stop traversing up
    if (currentNode.parentNode.nodeName.toLowerCase() === "html") {
      break
    }

    currentNode = currentNode.parentNode
  }

  return { steps, base }
}

/**
 * Generate a CFI for a single node in the DOM
 */
function generatePoint(
  node: Node | null,
  offset?: number,
  options: GenerateOptions = {},
  position?: CfiPosition,
): string {
  const { steps, base } = generateSteps(node)
  const textAssertion =
    node && isCharacterData(node) && options.includeTextAssertions
      ? extractTextAssertion(node, offset, options)
      : null

  const cfi = addTextAssertionAndSideBias(
    `${steps}${generateOffset(node, base, offset, position?.temporal, position?.spatial || options.spatialOffset)}`,
    textAssertion,
    options.includeSideBias,
  )

  return addExtensions(cfi, options.extensions)
}

/**
 * Generate a relative path from one node to another
 */
function generateRelativePath(
  fromNode: Node,
  toNode: Node,
  offset?: number,
  options: GenerateOptions = {},
  position?: CfiPosition,
): string {
  // A character offset counts from the start of the chunk the node belongs to
  const base = isElement(toNode) ? 0 : getCharacterDataStep(toNode).base
  const nodeOffset = generateOffset(
    toNode,
    base,
    offset,
    position?.temporal,
    position?.spatial,
  )

  const path: string[] = []
  let currentNode: Node | null = toNode

  // Build path from toNode up to fromNode (exclusive)
  while (currentNode && currentNode !== fromNode) {
    const parentNode: Node | null = currentNode.parentNode
    if (!parentNode) break

    const step = isElement(currentNode)
      ? getElementStep(currentNode)
      : getCharacterDataStep(currentNode).step

    // If the node has an ID, add it
    if (isElement(currentNode) && currentNode.id) {
      path.unshift(`/${step}[${cfiEscape(currentNode.id)}]`)
    } else {
      path.unshift(`/${step}`)
    }

    currentNode = parentNode
  }

  let relativePath = `${path.join("")}${nodeOffset}`

  // Add text assertion and side bias using helper
  if (options.includeTextAssertions && isCharacterData(toNode)) {
    const textAssertion = extractTextAssertion(toNode, offset, options)
    relativePath = addTextAssertionAndSideBias(
      relativePath,
      textAssertion,
      options.includeSideBias,
    )
  }

  // Add extension parameters if specified
  relativePath = addExtensions(relativePath, options.extensions)

  return relativePath
}

const serializeExtensions = (extensions: Record<string, string>) => {
  return Object.entries(extensions)
    .map(([key, value]) => {
      // Properly escape the value according to CFI spec
      const escapedValue = cfiEscape(value)
      // URL encode the value to handle special characters
      return `${key}=${encodeURIComponent(escapedValue)}`
    })
    .join(";")
}

/**
 * Add extension parameters to a CFI path
 */
function addExtensions(
  cfi: string,
  extensions?: Record<string, string>,
): string {
  if (!extensions || Object.keys(extensions).length === 0) {
    return cfi
  }

  const extensionString = serializeExtensions(extensions)

  // If we're dealing with a bracket at end
  if (cfi.endsWith("]")) {
    // Check if there are already parameters
    const lastBracketIndex = cfi.lastIndexOf("[")
    const content = cfi.substring(lastBracketIndex + 1, cfi.length - 1)

    // If content already has these exact extensions, return as is
    if (content.includes(extensionString)) {
      return cfi
    }

    // Add extensions with proper separator
    return `${cfi.substring(0, cfi.length - 1)}${content.includes(";") ? ";" : ";"}${extensionString}]`
  }

  // Special case for spine items with indirection
  if (cfi.endsWith("!")) {
    return cfi
  }

  // No bracket at the end - add with new brackets
  return `${cfi}[;${extensionString}]`
}

/**
 * Generate a range CFI between two points in the document
 */
function generateRange(
  startNode: Node,
  startOffset: number | undefined,
  endNode: Node,
  endOffset: number | undefined,
  options: GenerateOptions = {},
  startPosition?: CfiPosition,
  endPosition?: CfiPosition,
): string {
  const commonAncestor = findCommonAncestor(startNode, endNode)

  if (!commonAncestor) {
    throw new Error("No common ancestor found")
  }

  // Only the start of a range can be empty (EPUB CFI 3.4). An end at the
  // common ancestor itself, without an offset, would be, so the parent path
  // then ends one step higher and the end keeps the step to its node. The
  // parent path cannot be empty either, so it never goes up to the root
  // element: a range that ends at the body element itself keeps an empty end.
  const isEndAtCommonAncestor =
    endNode === commonAncestor &&
    generateOffset(
      endNode,
      0,
      endOffset,
      endPosition?.temporal,
      endPosition?.spatial,
    ) === ""
  const parentOfCommonAncestor = commonAncestor.parentNode
  const ancestor =
    isEndAtCommonAncestor &&
    parentOfCommonAncestor &&
    isElement(parentOfCommonAncestor) &&
    parentOfCommonAncestor !==
      parentOfCommonAncestor.ownerDocument.documentElement
      ? parentOfCommonAncestor
      : commonAncestor

  // The parent path of a range ends at a step (EPUB CFI 3.4), so it holds
  // the steps to the ancestor and no offset or assertion of its own.
  const ancestorCfi = generateSteps(ancestor).steps

  // Generate path from ancestor to start node
  const startPath = generateRelativePath(
    ancestor,
    startNode,
    startOffset,
    options,
    startPosition,
  )

  // Generate path from ancestor to end node
  const endPath = generateRelativePath(
    ancestor,
    endNode,
    endOffset,
    options,
    endPosition,
  )

  // For range CFIs, add extensions to each part separately
  if (options.extensions && Object.keys(options.extensions).length > 0) {
    // Add extensions to each part
    const ancestorWithExt = addExtensions(ancestorCfi, options.extensions)
    const startWithExt = addExtensions(startPath, options.extensions)
    const endWithExt = addExtensions(endPath, options.extensions)

    return `${ancestorWithExt},${startWithExt},${endWithExt}`
  }

  // Combine into a regular range CFI without extensions
  return `${ancestorCfi},${startPath},${endPath}`
}

const generateSpineCfi = (
  spineIndex: number,
  spineId?: string,
  options: GenerateOptions = {},
  isFinal?: boolean,
) => {
  const bracket = ""
  const cfiIndex = (spineIndex + 1) * 2
  let cfi = `/6/${cfiIndex}`

  if (spineId) {
    cfi += `[${cfiEscape(spineId)}]`
  }

  cfi = isFinal ? addExtensions(cfi, options.extensions) : cfi

  return `${cfi}${bracket}!`
}

/**
 * Generate a CFI from a DOM node or position
 *
 * @example
 * // Generate CFI for a single node
 * const cfi = generate(node);
 *
 * @example
 * // Generate CFI for a text node with offset
 * const cfi = generate({ node: textNode, offset: 5 });
 *
 * @example
 * // Generate CFI for a video with temporal offset
 * const cfi = generate({ node: videoElement, temporal: 45.5 });
 *
 * @example
 * // Generate CFI for an image with spatial coordinates
 * const cfi = generate({ node: imageElement, spatial: [50, 75] });
 *
 * @example
 * // Generate a range CFI
 * const cfi = generate({
 *   start: { node: startNode, offset: 0 },
 *   end: { node: endNode, offset: 10 }
 * });
 *
 * @example
 * // Generate a CFI with spine itemref reference
 * const cfi = generate({
 *   node: chapterNode,
 *   spineIndex: 1,
 *   spineId: 'chap01ref'
 * });
 *
 * @example
 * // Generate a CFI for a spine item without a node
 * const cfi = generate({
 *   spineIndex: 1,
 *   spineId: 'chap01ref'
 * });
 *
 * @example
 * // Generate a robust CFI with text assertions
 * const cfi = generate(node, {
 *   includeTextAssertions: true,
 *   textAssertionLength: 15
 * });
 */
export function generate(
  position: Node | CfiPosition | { start: CfiPosition; end: CfiPosition },
  options: GenerateOptions = {},
): string {
  // Case 1: Simple Node
  if (isNode(position)) {
    return `epubcfi(${generatePoint(position, undefined, options)})`
  }

  let cfi = ""

  // Non Range case
  if (!("start" in position)) {
    // Add spine itemref reference if specified
    if (position.spineIndex !== undefined) {
      cfi = generateSpineCfi(
        position.spineIndex,
        position.spineId,
        options,
        !position.node,
      )

      if (!position.node) {
        return `epubcfi(${cfi})`
      }
    }

    // Add the node path
    cfi += generatePoint(
      position.node ?? null,
      position.offset,
      options,
      position,
    )

    return `epubcfi(${cfi})`
  }

  // Range case
  const { start, end } = position

  // Add spine itemref reference if specified (use start position's spine info)
  if (start.spineIndex !== undefined) {
    cfi = generateSpineCfi(
      start.spineIndex,
      start.spineId,
      options,
      !start.node,
    )
  }

  if (start.node && end.node) {
    // Add the range path
    cfi += generateRange(
      start.node,
      start.offset,
      end.node,
      end.offset,
      options,
      start,
      end,
    )
  }

  return `epubcfi(${cfi})`
}
