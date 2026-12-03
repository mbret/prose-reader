import { collapse } from "./collapse.ts"
import { type CfiPart, type CfiRange, type ParsedCfi, parse } from "./parse.ts"
import {
  findCharacterDataChunk,
  isCharacterData,
  isIndirectionOnly,
  isNode,
  isParsedCfiRange,
  locateInCharacterDataChunk,
} from "./utils.ts"

/**
 * Options for resolving a CFI
 */
interface ResolveOptions {
  /**
   * Whether to throw an error if the CFI cannot be resolved
   * @default false
   */
  throwOnError?: boolean

  /**
   * Whether to return a range instead of a single node
   * @default false
   */
  asRange?: boolean
}

/**
 * Result of resolving a CFI
 */
interface ResolveRangeResult extends ResolveResultBase {
  node: Range | null
  isRange: true
}

interface ResolveResultBase {
  /**
   * The offset of the point in `node`. In a text node, it counts the
   * characters before the point in that node. In an element, it is the child
   * index of an empty chunk of character data, or else the character offset of
   * the CFI. For a range, the offset it starts at.
   */
  offset?: number
}

interface ResolveNodeResult extends ResolveResultBase {
  node: Node | null
  isRange: false
}

type ResolveResult = ResolveNodeResult | ResolveRangeResult

/**
 * Resolves a CFI string to a DOM node or range
 */
export function resolve(
  cfi: string | ParsedCfi,
  document: Document,
  options: Omit<ResolveOptions, "asRange"> & { asRange: true },
): ResolveRangeResult
export function resolve(
  cfi: string | ParsedCfi,
  document: Document,
  options?: ResolveOptions,
): ResolveResult
export function resolve(
  cfi: string | ParsedCfi,
  document: Document,
  options: ResolveOptions = {},
): ResolveResult {
  try {
    const parsedCfi = typeof cfi !== "string" ? cfi : parse(cfi)

    const result = resolveParsed(parsedCfi, document, options)

    return result
  } catch (error) {
    if (options.throwOnError) {
      throw error
    }

    return { node: null, isRange: false }
  }
}

/**
 * Resolves a parsed CFI to a DOM node or range
 */
function resolveParsed(
  parsed: ParsedCfi,
  document: Document,
  options: { asRange?: boolean } = { asRange: false },
): ResolveResult {
  if (isParsedCfiRange(parsed)) {
    // If it's a range CFI, always return a Range
    return resolveRange(parsed, document)
  }

  // Check if this is a CFI with only indirection (e.g., "epubcfi(/6/2[cover]!)")
  if (isIndirectionOnly(parsed)) {
    // According to the spec, we cannot resolve beyond the indirection point
    // so we return null for the node
    return { node: null, isRange: false }
  }

  const nonIndirectionPart = parsed.at(-1)

  // Handle path CFI (indirection)
  if (nonIndirectionPart) {
    return resolvePath(nonIndirectionPart, document, options)
  }

  throw new Error("Invalid CFI structure")
}

/**
 * Resolves a CFI range to a DOM range, from the point the range starts at and
 * the point it ends at (EPUB CFI 3.4)
 */
function resolveRange(range: CfiRange, document: Document): ResolveRangeResult {
  const start = resolveRangeBoundary(collapse(range), document)
  const end = resolveRangeBoundary(collapse(range, { to: "end" }), document)

  const domRange = document.createRange()
  domRange.setStart(start.node, start.offset)
  domRange.setEnd(end.node, end.offset)

  return { node: domRange, isRange: true, offset: start.offset }
}

/**
 * The DOM boundary at the point a range starts or ends at. It resolves only
 * the last path of the point, which is the path inside `document`.
 */
function resolveRangeBoundary(
  point: CfiPart[][],
  document: Document,
): { node: Node; offset: number } {
  const resolved = resolvePath(point.at(-1) ?? [], document, {
    throwOnError: true,
  })

  if (!isNode(resolved.node)) {
    throw new Error("Failed to resolve the start or end of the CFI range")
  }

  return { node: resolved.node, offset: resolved.offset ?? 0 }
}

/**
 * Whether a step addresses a chunk of character data: per the CFI spec,
 * element steps are even and character data steps odd.
 */
function isCharacterDataStep(part: CfiPart): boolean {
  return part.index % 2 !== 0
}

/**
 * Creates a DOM range for a given node with optional offset
 */
function createRangeForNode(
  document: Document,
  node: Node,
  offset?: number,
): Range {
  const range = document.createRange()
  range.selectNodeContents(node)

  if (offset !== undefined && isCharacterData(node)) {
    range.setStart(node, offset)
  }

  return range
}

/**
 * The node and offset a character offset lands on. An offset on a chunk step
 * counts across the whole chunk, so it can fall in a node after the first one.
 */
function locate(
  node: Node,
  offset: number | undefined,
): { node: Node; offset: number | undefined } {
  if (offset === undefined || !isCharacterData(node)) {
    return { node, offset }
  }

  return locateInCharacterDataChunk(node, offset)
}

/**
 * Where a path lands: a node, or, for a step into an empty chunk of character
 * data, the boundary that chunk stands for in its parent (a child index).
 */
type PathTarget = { node: Node; childIndex?: number }

/**
 * Traverses the DOM tree based on CFI path parts
 */
function traverseNodePath(
  currentNode: Node | null,
  path: CfiPart[],
  startIndex: number,
  throwOnError: boolean,
): PathTarget | null {
  let _currentNode = currentNode

  for (let i = startIndex; i < path.length; i++) {
    const part = path[i]
    if (!_currentNode || !part) break

    if (isCharacterDataStep(part)) {
      const chunk = findCharacterDataChunk(_currentNode, part.index)

      if (!chunk) {
        if (throwOnError) {
          throw new Error(`No character data chunk: ${part.index}`)
        }
        _currentNode = null
        break
      }

      if (chunk.kind === "boundary") {
        // Nothing lies below an empty chunk
        if (i < path.length - 1) {
          if (throwOnError) {
            throw new Error(`Empty character data chunk: ${part.index}`)
          }
          _currentNode = null
          break
        }

        return { node: chunk.parent, childIndex: chunk.childIndex }
      }

      _currentNode = chunk.node
    } else {
      const childElements: Node[] = Array.from(_currentNode.childNodes).filter(
        (node) => node.nodeType === Node.ELEMENT_NODE,
      )
      const index = Math.floor(part.index / 2) - 1

      if (index >= 0 && index < childElements.length) {
        const nextNode = childElements[index]
        if (nextNode) {
          _currentNode = nextNode
        }
      } else {
        if (throwOnError) {
          throw new Error(`Invalid element step index: ${part.index}`)
        }
        _currentNode = null
        break
      }
    }
  }

  return _currentNode ? { node: _currentNode } : null
}

/**
 * Resolves a CFI path to a DOM node
 */
function resolvePath(
  path: CfiPart[],
  document: Document,
  options: ResolveOptions = {},
): ResolveResult {
  const { throwOnError = false, asRange = false } = options

  if (!document) {
    if (throwOnError) {
      throw new Error("Document is not available")
    }
    return { node: null, isRange: false }
  }

  // Look for an element with an ID first
  const { node: nodeById, remainingPathIndex } = findNodeById(document, path)

  // If there's no remaining path to process after the ID node, return the ID node
  if (nodeById && remainingPathIndex >= path.length) {
    const lastPart = path.at(-1)

    if (asRange) {
      const range = createRangeForNode(document, nodeById, lastPart?.offset)
      return { node: range, isRange: true, offset: lastPart?.offset }
    }

    return { node: nodeById, isRange: false, offset: lastPart?.offset }
  }

  // Start traversal from the ID node if found, otherwise start from the document root
  const currentNode: Node | null = nodeById || document.documentElement
  const startIndex = nodeById ? remainingPathIndex : 0

  // Handle virtual positions
  if (asRange && path.length > 0) {
    const lastPart = path[path.length - 1]
    if (lastPart && !isCharacterDataStep(lastPart)) {
      // Handle position before first element (index 0)
      if (lastPart.index === 0 && currentNode) {
        const range = document.createRange()
        range.setStart(currentNode, 0)
        range.setEnd(currentNode, 0)
        return { node: range, isRange: true, offset: lastPart.offset }
      }

      // Handle position after last element
      const parentNode = traverseNodePath(
        currentNode,
        path.slice(0, -1),
        startIndex,
        throwOnError,
      )?.node
      if (parentNode) {
        const childElements: Node[] = Array.from(parentNode.childNodes).filter(
          (node) => node.nodeType === Node.ELEMENT_NODE,
        )
        const index = Math.floor(lastPart.index / 2) - 1

        // If the index is equal to the number of child elements, it's a position after the last element
        if (index === childElements.length) {
          const range = document.createRange()
          range.selectNodeContents(parentNode)
          range.collapse(false) // Collapse to end
          return { node: range, isRange: true, offset: lastPart.offset }
        }
      }
    }
  }

  const target = traverseNodePath(currentNode, path, startIndex, throwOnError)

  if (!target) {
    if (throwOnError) {
      throw new Error("Failed to resolve CFI path")
    }
    return { node: null, isRange: false }
  }

  const lastPart = path.at(-1)
  const located =
    target.childIndex === undefined
      ? locate(target.node, lastPart?.offset)
      : { node: target.node, offset: target.childIndex }

  if (asRange) {
    const range =
      target.childIndex === undefined
        ? createRangeForNode(document, located.node, located.offset)
        : createCollapsedRange(document, target.node, target.childIndex)

    return { node: range, isRange: true, offset: located.offset }
  }

  return { node: located.node, isRange: false, offset: located.offset }
}

/**
 * A range collapsed on a boundary of a node's children
 */
function createCollapsedRange(
  document: Document,
  node: Node,
  childIndex: number,
): Range {
  const range = document.createRange()
  range.setStart(node, childIndex)
  range.setEnd(node, childIndex)
  return range
}

/**
 * Find a node by ID from a CFI path.
 * Starting from the last part and working backwards.
 * Returns the node and the remaining path that needs to be processed.
 */
function findNodeById(
  document: Document,
  parts: CfiPart[],
): { node: Node | null; remainingPathIndex: number } {
  for (let i = parts.length - 1; i >= 0; i--) {
    const part = parts[i]
    if (part?.id) {
      const node = document.getElementById(part.id)
      if (node) return { node, remainingPathIndex: i + 1 }
    }
  }

  return { node: null, remainingPathIndex: 0 }
}
