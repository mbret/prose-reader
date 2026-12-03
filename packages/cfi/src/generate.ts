/**
 * EPUB Canonical Fragment Identifier (CFI) utilities
 */

import { rangeBetweenPoints } from "./collapse.ts"
import type {
  CfiExtensions,
  CfiOffset,
  CfiPath,
  CfiRange,
  CfiStep,
  ParsedCfi,
} from "./parse.ts"
import { serialize } from "./serialize.ts"
import { getStepsToSpineItemref } from "./spineItemref.ts"
import {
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
   * The side bias of a point at a node: before or after the position (EPUB
   * CFI 3.1.9). None by default, and never in a range (EPUB CFI 3.4).
   */
  sideBias?: "before" | "after"

  /**
   * Extension parameters, such as `{ "vnd.example.param": ["value"] }`: the
   * values of each parameter, by its name. The name of a vendor parameter
   * starts with `vnd.` and the vendor name. No name is `s`, the side bias,
   * and no value is empty. A point has them where it ends: on its offset, or
   * else on its last step. A range has them at its start and at its end,
   * unless one of them is empty.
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

/** What `generate` writes a CFI for: a node, a position or a range */
type GenerateTarget =
  | Node
  | CfiPosition
  | { start: CfiPosition; end: CfiPosition }

type CfiPositionInNode = CfiPosition & { node: Node }

const isPositionInNode = (
  position: CfiPosition,
): position is CfiPositionInNode => !!position.node

/** A run of white space, which a text assertion holds as one space */
const WHITE_SPACE = /[ \t\n\r]+/g

/**
 * The text assertion of a point in character data (EPUB CFI 3.1.8): the text
 * of its node before the point, and the text after it, with each run of white
 * space collapsed to one space. A point inside a run is after its space. It
 * counts characters, not UTF-16 units, so that it never cuts one in two.
 */
function getTextAssertion(
  node: CharacterData,
  offset: number,
  length: number,
): CfiOffset["text"] {
  if (node.data.trim() === "") return undefined

  const point = Math.min(Math.max(offset, 0), node.data.length)
  const textBefore = node.data.slice(0, point).replace(WHITE_SPACE, " ")
  const textAfter = node.data.slice(point).replace(WHITE_SPACE, " ")
  const charactersBefore = Array.from(textBefore)
  const charactersAfter = Array.from(
    textBefore.endsWith(" ") && textAfter.startsWith(" ")
      ? textAfter.slice(1)
      : textAfter,
  )
  const lengthBefore = Math.floor(length / 2)
  const before = charactersBefore
    .slice(Math.max(0, charactersBefore.length - lengthBefore))
    .join("")
  const after = charactersAfter.slice(0, length - lengthBefore).join("")

  if (after) return [before, after]

  return before ? [before] : undefined
}

const clampToPercent = (value: number) => Math.max(0, Math.min(100, value))

/**
 * The offset that ends the path to the node of a position (EPUB CFI 2.2): a
 * character offset, or else a temporal offset, a spatial offset or both. A
 * character offset in a chunk of character data counts from the start of the
 * chunk, and a node of character data always gets one, so that it points at
 * that node and not at the start of its chunk.
 */
function positionToCfiOffset(
  { node, offset, temporal, spatial }: CfiPositionInNode,
  options: GenerateOptions,
): CfiOffset | undefined {
  const character = isElement(node)
    ? offset
    : getCharacterDataStep(node).base + (offset ?? 0)

  if (character !== undefined) {
    const text =
      options.includeTextAssertions && isCharacterData(node)
        ? getTextAssertion(node, offset ?? 0, options.textAssertionLength ?? 10)
        : undefined

    return { character, ...(text && { text }) }
  }

  // In percent of the width and the height (EPUB CFI 3.1.6)
  const spatialInPercent: [number, number] | undefined = spatial && [
    clampToPercent(spatial[0]),
    clampToPercent(spatial[1]),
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
 * The steps from the root element of the document of a node down to the
 * node. The root element has no step: a path starts at its children (EPUB
 * CFI 3.1.1). Character data is addressed through the chunk of its parent it
 * belongs to. Any other node that is not an element (a comment) is ignored by
 * the specification, so it gets the step of the chunk it sits in.
 */
function getStepsToNode(node: Node): CfiStep[] {
  if (!isElement(node) && !node.parentNode) {
    throw new Error("Text node doesn't have a parent")
  }

  const rootElement = node.ownerDocument?.documentElement
  const steps: CfiStep[] = []

  for (
    let currentNode: Node = node;
    currentNode !== rootElement && currentNode.parentNode;
    currentNode = currentNode.parentNode
  ) {
    steps.unshift(
      isElement(currentNode)
        ? {
            index: getElementStep(currentNode),
            ...(currentNode.id && { id: currentNode.id }),
          }
        : { index: getCharacterDataStep(currentNode).step },
    )
  }

  return steps
}

/**
 * The path to a position: the steps to its spine item, if it has one, then
 * the steps to its node and the offset in it. It throws for an offset in the
 * root element: a path with no step in its document points at the resource
 * itself, and `resolve` finds no node there.
 */
function positionToCfiPath(
  position: CfiPosition,
  options: GenerateOptions,
): CfiPath {
  const stepsToSpineItemref = getStepsToSpineItemref(position)

  if (!isPositionInNode(position)) {
    return { steps: [...stepsToSpineItemref, []] }
  }

  const stepsToNode = getStepsToNode(position.node)
  const offset = positionToCfiOffset(position, options)

  if (stepsToNode.length === 0 && offset) {
    throw new Error(
      "Expected a position with an offset to be in a node below the root element",
    )
  }

  return {
    steps: [...stepsToSpineItemref, stepsToNode],
    ...(offset && { offset }),
  }
}

/**
 * A path with a side bias and extension parameters where it ends: on its
 * offset, or else on its last step. A path with no offset and no step, such
 * as the empty start of a range, gets none.
 */
function withEndAssertion(
  path: CfiPath,
  { side, extensions }: Pick<CfiStep, "side" | "extensions">,
): CfiPath {
  const assertion = {
    ...(side && { side }),
    ...(extensions && Object.keys(extensions).length > 0 && { extensions }),
  }

  if (path.offset) {
    return { ...path, offset: { ...path.offset, ...assertion } }
  }

  const lastStep = path.steps.flat().at(-1)

  return {
    ...path,
    steps: path.steps.map((stepsBetweenIndirections) =>
      stepsBetweenIndirections.map((step) =>
        step === lastStep ? { ...step, ...assertion } : step,
      ),
    ),
  }
}

/**
 * Whether a point can have a side bias (EPUB CFI 3.1.9): it is in a
 * document, at a step or a character or temporal offset after its last
 * indirection. A point at a resource, such as a spine item, is not between
 * two pieces of content, and a spatial offset has no side.
 */
const canHaveSideBias = ({ steps, offset }: CfiPath) =>
  offset ? offset.spatial === undefined : (steps.at(-1)?.length ?? 0) > 0

/**
 * The point of a position
 */
function positionToCfiPoint(
  position: CfiPosition,
  options: GenerateOptions,
): CfiPath {
  const point = positionToCfiPath(position, options)

  if (point.steps[0]?.length === 0) {
    throw new Error(
      "Expected a position to have a spine index, or a node other than the root element",
    )
  }

  return withEndAssertion(point, {
    side:
      options.sideBias && canHaveSideBias(point)
        ? options.sideBias === "before"
          ? "b"
          : "a"
        : undefined,
    extensions: options.extensions,
  })
}

/**
 * The range between two positions, with no side bias (EPUB CFI 3.4). The end
 * is in the spine item of the start.
 */
function positionsToCfiRange(
  start: CfiPositionInNode,
  end: CfiPositionInNode,
  options: GenerateOptions,
): CfiRange {
  if (start.node.getRootNode() !== end.node.getRootNode()) {
    throw new Error("Expected the start and the end of a range in one document")
  }

  const range = rangeBetweenPoints(
    positionToCfiPath(start, options),
    positionToCfiPath(
      { ...end, spineIndex: start.spineIndex, spineId: start.spineId },
      options,
    ),
  )

  if (range.parent.at(-1)?.length === 0) {
    throw new Error(
      "Expected a range to have a spine index, or a start and an end that share an element below the root element",
    )
  }

  return {
    ...range,
    start: withEndAssertion(range.start, { extensions: options.extensions }),
    end: withEndAssertion(range.end, { extensions: options.extensions }),
  }
}

/**
 * The parsed CFI of a node, a position or a range. A range without both of
 * its nodes is the point of the spine item it starts in.
 */
function toParsedCfi(
  target: GenerateTarget,
  options: GenerateOptions,
): ParsedCfi {
  const position = isNode(target) ? { node: target } : target

  if (!("start" in position)) return positionToCfiPoint(position, options)

  const { start, end } = position

  if (isPositionInNode(start) && isPositionInNode(end)) {
    return positionsToCfiRange(start, end, options)
  }

  return positionToCfiPoint(
    { spineIndex: start.spineIndex, spineId: start.spineId },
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
  target: GenerateTarget,
  options: GenerateOptions = {},
): string {
  return serialize(toParsedCfi(target, options))
}
