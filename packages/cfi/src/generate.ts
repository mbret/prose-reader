/**
 * EPUB Canonical Fragment Identifier (CFI) utilities
 */

import { EPUB_CFI_PACKAGE_SPINE_STEP_INDEX } from "./constants.ts"
import type {
  CfiExtensions,
  CfiOffset,
  CfiPath,
  CfiRange,
  CfiSideBias,
  CfiStep,
  ParsedCfi,
} from "./parse.ts"
import { serialize } from "./serialize.ts"
import { spineIndexToEpubCfiItemrefStepIndex } from "./spineItemref.ts"
import {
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
   * Whether to write a text assertion after the character offset of a
   * position in character data (EPUB CFI 3.1.8)
   */
  includeTextAssertions?: boolean

  /**
   * The most characters a text assertion holds: half of them before the
   * point, and the rest after it. 10 by default.
   */
  textAssertionLength?: number

  /**
   * The side bias of a point (EPUB CFI 3.1.9). A range has none (EPUB CFI
   * 3.4).
   */
  includeSideBias?: "before" | "after"

  /**
   * Extension parameters, such as `{ "vnd.example.param": ["value"] }`. The
   * name of a vendor parameter starts with `vnd.` and the vendor name. A
   * point has them where it ends, and a range at its start and at its end.
   */
  extensions?: CfiExtensions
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

type CfiPositionInNode = CfiPosition & { node: Node }

/**
 * The text assertion of a point in character data (EPUB CFI 3.1.8): the text
 * of its node before the point, and the text after it.
 */
function getTextAssertion(
  node: CharacterData,
  offset: number,
  length: number,
): CfiOffset["text"] {
  if (node.data.trim() === "") return undefined

  const point = Math.min(Math.max(offset, 0), node.data.length)
  const lengthBefore = Math.floor(length / 2)
  const before = node.data.slice(Math.max(0, point - lengthBefore), point)
  const after = node.data.slice(point, point + length - lengthBefore)

  if (after) return [before, after]

  return before ? [before] : undefined
}

/** A coordinate of a spatial offset, in percent (EPUB CFI 3.1.6) */
const toPercent = (value: number) => Math.max(0, Math.min(100, value))

/**
 * The offset that ends the path to a node (EPUB CFI 2.2): a character offset,
 * or else a temporal offset, a spatial offset or both. A character offset in
 * a chunk of character data counts from the start of the chunk, which `base`
 * gives, and a node of character data always gets one, so that it points at
 * that node and not at the start of its chunk.
 */
function getOffset(
  { node, offset, temporal, spatial }: CfiPositionInNode,
  base: number,
  options: GenerateOptions,
): CfiOffset | undefined {
  const character = isElement(node) ? offset : base + (offset ?? 0)

  if (character !== undefined) {
    const text =
      options.includeTextAssertions && isCharacterData(node)
        ? getTextAssertion(node, offset ?? 0, options.textAssertionLength ?? 10)
        : undefined

    return { character, ...(text && { text }) }
  }

  const spatialInPercent: [number, number] | undefined = spatial && [
    toPercent(spatial[0]),
    toPercent(spatial[1]),
  ]

  if (temporal !== undefined) {
    return {
      temporal,
      ...(spatialInPercent && { spatial: spatialInPercent }),
    }
  }

  return spatialInPercent && { spatial: spatialInPercent }
}

/**
 * The steps from `ancestor` down to a node, without a step for `ancestor`
 * itself. Character data is addressed through the chunk of its parent it
 * belongs to, and `base` is where the node starts in that chunk (EPUB CFI
 * 3.1.1). Any other node that is not an element (a comment) is ignored by
 * the specification, so it gets the step of the chunk it sits in.
 */
function getSteps(
  node: Node,
  ancestor: Node | null,
): { steps: CfiStep[]; base: number } {
  if (!isElement(node) && !node.parentNode) {
    throw new Error("Text node doesn't have a parent")
  }

  const steps: CfiStep[] = []
  let currentNode = node

  while (currentNode !== ancestor && currentNode.parentNode) {
    steps.unshift(
      isElement(currentNode)
        ? {
            index: getElementStep(currentNode),
            ...(currentNode.id && { id: currentNode.id }),
          }
        : { index: getCharacterDataStep(currentNode).step },
    )
    currentNode = currentNode.parentNode
  }

  return {
    steps,
    base: isElement(node) ? 0 : getCharacterDataStep(node).base,
  }
}

/**
 * The steps from the root element of the document of a node down to it. The
 * root element has no step: a path starts at its children (EPUB CFI 3.1.1).
 */
const getStepsFromRoot = (node: Node) =>
  getSteps(node, node.ownerDocument?.documentElement ?? null)

/**
 * The steps to the itemref of a spine item, in the spine of the package
 * document (EPUB CFI 3.1.1)
 */
const getSpineItemrefSteps = (
  spineIndex: number,
  spineId: string | undefined,
): CfiStep[] => [
  { index: EPUB_CFI_PACKAGE_SPINE_STEP_INDEX },
  {
    index: spineIndexToEpubCfiItemrefStepIndex(spineIndex),
    ...(spineId && { id: spineId }),
  },
]

/**
 * A path with a side bias and extension parameters where it ends: on its
 * offset, or else on its last step. A path with neither, such as the empty
 * start of a range, gets none.
 */
function withEndAssertion(
  path: CfiPath,
  side: CfiSideBias | undefined,
  extensions: CfiExtensions | undefined,
): CfiPath {
  const assertion = {
    ...(side && { side }),
    ...(extensions && Object.keys(extensions).length > 0 && { extensions }),
  }

  if (path.offset) {
    return { ...path, offset: { ...path.offset, ...assertion } }
  }

  const lastStepsIndex = path.steps.findLastIndex((steps) => steps.length > 0)
  const lastStep = path.steps[lastStepsIndex]?.at(-1)

  if (!lastStep) return path

  return {
    ...path,
    steps: path.steps.map((steps, index) =>
      index === lastStepsIndex
        ? [...steps.slice(0, -1), { ...lastStep, ...assertion }]
        : steps,
    ),
  }
}

/**
 * A point: the steps to its spine item, if it has one, then the steps to its
 * node and the offset in it
 */
function getPoint(position: CfiPosition, options: GenerateOptions): CfiPath {
  const spineItemrefSteps =
    position.spineIndex === undefined
      ? []
      : [getSpineItemrefSteps(position.spineIndex, position.spineId)]
  const side =
    options.includeSideBias &&
    (options.includeSideBias === "before" ? "b" : "a")
  const { node } = position

  if (!node) {
    return withEndAssertion(
      { steps: [...spineItemrefSteps, []] },
      side,
      options.extensions,
    )
  }

  const { steps, base } = getStepsFromRoot(node)
  const offset = getOffset({ ...position, node }, base, options)

  return withEndAssertion(
    { steps: [...spineItemrefSteps, steps], ...(offset && { offset }) },
    side,
    options.extensions,
  )
}

/**
 * A path from `ancestor` down to the node of a position, for the start or
 * the end of a range
 */
function getPathFromAncestor(
  ancestor: Node,
  position: CfiPositionInNode,
  options: GenerateOptions,
): CfiPath {
  const { steps, base } = getSteps(position.node, ancestor)
  const offset = getOffset(position, base, options)

  return withEndAssertion(
    { steps: [steps], ...(offset && { offset }) },
    undefined,
    options.extensions,
  )
}

/**
 * A range: the steps to the spine item of its start, if it has one, then the
 * steps to the closest common ancestor of its nodes, as its parent path
 */
function getRange(
  start: CfiPositionInNode,
  end: CfiPositionInNode,
  options: GenerateOptions,
): CfiRange {
  const commonAncestor = findCommonAncestor(start.node, end.node)

  if (!commonAncestor) {
    throw new Error("No common ancestor found")
  }

  // Only the start of a range can be empty (EPUB CFI 3.4). An end at the
  // common ancestor itself, without an offset, would be, so the parent path
  // then ends one step higher and the end keeps the step to its node. The
  // parent path cannot be empty either, so it never goes up to the root
  // element: a range that ends at the body element itself keeps an empty end.
  const isEndAtCommonAncestor =
    end.node === commonAncestor && getOffset(end, 0, options) === undefined
  const parentOfCommonAncestor = commonAncestor.parentNode
  const ancestor =
    isEndAtCommonAncestor &&
    parentOfCommonAncestor &&
    isElement(parentOfCommonAncestor) &&
    parentOfCommonAncestor !==
      parentOfCommonAncestor.ownerDocument.documentElement
      ? parentOfCommonAncestor
      : commonAncestor
  const spineItemrefSteps =
    start.spineIndex === undefined
      ? []
      : [getSpineItemrefSteps(start.spineIndex, start.spineId)]

  return {
    parent: [...spineItemrefSteps, getStepsFromRoot(ancestor).steps],
    start: getPathFromAncestor(ancestor, start, options),
    end: getPathFromAncestor(ancestor, end, options),
  }
}

/**
 * The parsed CFI of a node, a position or a range. A range without both of
 * its nodes is the point of the spine item it starts in.
 */
function getParsedCfi(
  position: Node | CfiPosition | { start: CfiPosition; end: CfiPosition },
  options: GenerateOptions,
): ParsedCfi {
  if (isNode(position)) return getPoint({ node: position }, options)

  if (!("start" in position)) return getPoint(position, options)

  const { start, end } = position

  if (!start.node || !end.node) {
    return getPoint(
      { spineIndex: start.spineIndex, spineId: start.spineId },
      options,
    )
  }

  return getRange(
    { ...start, node: start.node },
    { ...end, node: end.node },
    options,
  )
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
  return serialize(getParsedCfi(position, options))
}
