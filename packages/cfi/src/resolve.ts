import { collapse } from "./collapse.ts"
import {
  type CfiPath,
  type CfiRange,
  type CfiStep,
  type ParsedCfi,
  parse,
} from "./parse.ts"
import {
  findCharacterDataChunk,
  isCharacterData,
  isElement,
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
   * The offset of the point in `node`, as in a DOM range. In a text node, it
   * counts the characters before the point in that node. In an element, it is
   * the index of the child the point is before: the place of an empty chunk
   * of character data, or of the end of a chunk that an element ends. A
   * character offset on an element step counts in the `alt` text of an image
   * (EPUB CFI 3.1.4), where no DOM position is: the result is the element,
   * without an offset. For a range, the offset it starts at.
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

  return resolvePoint(parsed, document, options)
}

/**
 * Resolves a CFI range to a DOM range, from the point the range starts at and
 * the point it ends at (EPUB CFI 3.4)
 */
function resolveRange(range: CfiRange, document: Document): ResolveRangeResult {
  const start = resolveRangeBoundary(collapse(range), document, "start")
  const end = resolveRangeBoundary(
    collapse(range, { to: "end" }),
    document,
    "end",
  )

  const domRange = document.createRange()
  domRange.setStart(start.node, start.offset)
  domRange.setEnd(end.node, end.offset)

  return { node: domRange, isRange: true, offset: start.offset }
}

/**
 * The DOM boundary at the point a range starts or ends at. A point without
 * an offset is its node itself: the range starts before the node, or ends
 * after it.
 */
function resolveRangeBoundary(
  point: CfiPath,
  document: Document,
  side: "start" | "end",
): { node: Node; offset: number } {
  const { node, offset } = resolvePoint(point, document, {
    throwOnError: true,
  })

  if (!isNode(node)) {
    throw new Error("Failed to resolve the start or end of the CFI range")
  }

  if (offset !== undefined) return { node, offset }

  const parent = node.parentNode

  if (!parent) {
    return { node, offset: side === "start" ? 0 : node.childNodes.length }
  }

  const index = Array.prototype.indexOf.call(parent.childNodes, node)

  return { node: parent, offset: side === "start" ? index : index + 1 }
}

/**
 * Whether a step addresses a chunk of character data: per the CFI spec,
 * element steps are even and character data steps odd.
 */
function isCharacterDataStep(step: CfiStep): boolean {
  return step.index % 2 !== 0
}

/**
 * A DOM range at a point: collapsed at a boundary between the children of an
 * element, from the offset of a point in character data to the end of its
 * node, or around the contents of a node without an offset.
 */
function createRangeForPoint(
  document: Document,
  { node, offset }: { node: Node; offset: number | undefined },
): Range {
  const range = document.createRange()

  if (offset !== undefined && isElement(node)) {
    range.setStart(node, offset)
    range.collapse(true)

    return range
  }

  range.selectNodeContents(node)

  if (offset !== undefined && isCharacterData(node)) {
    range.setStart(node, offset)
  }

  return range
}

/**
 * The DOM position a character offset lands on. An offset on a chunk step
 * counts across the whole chunk, so it can fall in a node after the first
 * one, or before the element that ends the chunk. An offset on an element
 * step has no DOM position (see `ResolveResultBase.offset`).
 */
function locate(
  node: Node,
  offset: number | undefined,
): { node: Node; offset: number | undefined } {
  if (offset === undefined || !isCharacterData(node)) {
    return { node, offset: undefined }
  }

  return locateInCharacterDataChunk(node, offset)
}

/**
 * Where a path lands: a node, or, for a step into an empty chunk of character
 * data, the boundary that chunk stands for in its parent (a child index).
 */
type PathTarget = { node: Node; childIndex?: number }

function traverseNodePath(
  currentNode: Node | null,
  steps: CfiStep[],
  startIndex: number,
  throwOnError: boolean,
): PathTarget | null {
  let _currentNode = currentNode

  for (let i = startIndex; i < steps.length; i++) {
    const step = steps[i]
    if (!_currentNode || !step) break

    if (isCharacterDataStep(step)) {
      const chunk = findCharacterDataChunk(_currentNode, step.index)

      if (!chunk) {
        if (throwOnError) {
          throw new Error(`No character data chunk: ${step.index}`)
        }
        _currentNode = null
        break
      }

      if (chunk.kind === "boundary") {
        // Nothing lies below an empty chunk
        if (i < steps.length - 1) {
          if (throwOnError) {
            throw new Error(`Empty character data chunk: ${step.index}`)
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
      const index = Math.floor(step.index / 2) - 1

      if (index >= 0 && index < childElements.length) {
        const nextNode = childElements[index]
        if (nextNode) {
          _currentNode = nextNode
        }
      } else {
        if (throwOnError) {
          throw new Error(`Invalid element step index: ${step.index}`)
        }
        _currentNode = null
        break
      }
    }
  }

  return _currentNode ? { node: _currentNode } : null
}

/**
 * Resolves a point to a DOM node or range, from the steps after its last
 * indirection, which are the path inside `document`
 */
function resolvePoint(
  point: CfiPath,
  document: Document,
  options: ResolveOptions = {},
): ResolveResult {
  const { throwOnError = false, asRange = false } = options
  const steps = point.steps.at(-1) ?? []
  const character = point.offset?.character

  if (!document) {
    if (throwOnError) {
      throw new Error("Document is not available")
    }
    return { node: null, isRange: false }
  }

  // Without steps after the last indirection, such as in
  // "epubcfi(/6/2[cover]!)", the CFI points at the resource itself, and at no
  // node in it.
  if (steps.length === 0) return { node: null, isRange: false }

  // Look for an element with an ID first
  const { node: nodeById, remainingPathIndex } = findNodeById(document, steps)

  // If there's no remaining path to process after the ID node, return the ID node
  if (nodeById && remainingPathIndex >= steps.length) {
    const located = locate(nodeById, character)

    if (asRange) {
      return {
        node: createRangeForPoint(document, located),
        isRange: true,
        offset: located.offset,
      }
    }

    return { node: located.node, isRange: false, offset: located.offset }
  }

  // Start traversal from the ID node if found, otherwise start from the document root
  const currentNode: Node | null = nodeById || document.documentElement
  const startIndex = nodeById ? remainingPathIndex : 0

  // Handle virtual positions
  if (asRange && steps.length > 0) {
    const lastStep = steps[steps.length - 1]
    if (lastStep && !isCharacterDataStep(lastStep)) {
      // Handle position before first element (index 0)
      if (lastStep.index === 0 && currentNode) {
        const range = document.createRange()
        range.setStart(currentNode, 0)
        range.setEnd(currentNode, 0)
        return { node: range, isRange: true, offset: character }
      }

      // Handle position after last element
      const parentNode = traverseNodePath(
        currentNode,
        steps.slice(0, -1),
        startIndex,
        throwOnError,
      )?.node
      if (parentNode) {
        const childElements: Node[] = Array.from(parentNode.childNodes).filter(
          (node) => node.nodeType === Node.ELEMENT_NODE,
        )
        const index = Math.floor(lastStep.index / 2) - 1

        // If the index is equal to the number of child elements, it's a position after the last element
        if (index === childElements.length) {
          const range = document.createRange()
          range.selectNodeContents(parentNode)
          range.collapse(false) // Collapse to end
          return { node: range, isRange: true, offset: character }
        }
      }
    }
  }

  const target = traverseNodePath(currentNode, steps, startIndex, throwOnError)

  if (!target) {
    if (throwOnError) {
      throw new Error("Failed to resolve CFI path")
    }
    return { node: null, isRange: false }
  }

  const located =
    target.childIndex === undefined
      ? locate(target.node, character)
      : { node: target.node, offset: target.childIndex }

  if (asRange) {
    return {
      node: createRangeForPoint(document, located),
      isRange: true,
      offset: located.offset,
    }
  }

  return { node: located.node, isRange: false, offset: located.offset }
}

/**
 * Find a node by ID from the steps of a CFI path, starting from the last step
 * and working backwards. Only an element step has an ID: an assertion after a
 * character data step is not one.
 * Returns the node and the index of the first step left to process.
 */
function findNodeById(
  document: Document,
  steps: CfiStep[],
): { node: Node | null; remainingPathIndex: number } {
  for (let i = steps.length - 1; i >= 0; i--) {
    const step = steps[i]
    if (step?.id && !isCharacterDataStep(step)) {
      const node = document.getElementById(step.id)
      if (node) return { node, remainingPathIndex: i + 1 }
    }
  }

  return { node: null, remainingPathIndex: 0 }
}
