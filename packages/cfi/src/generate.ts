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
  getCharacterDataStepAt,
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
 * A position in a DOM document: a node, and an offset in it as in a DOM range
 */
export type DomPosition = {
  node: Node

  /**
   * In a text node, the number of UTF-16 code units before the position. In
   * an element, the index of the child the position is before, or the number
   * of children for its end. Without an offset, the position is the start of
   * the text node, or the element itself.
   */
  offset?: number
}

/**
 * A point that `generate` writes a CFI for: a DOM position, a spine item or
 * both
 */
export interface CfiPosition extends Pick<DomPosition, "offset"> {
  /**
   * The DOM node
   */
  node?: Node | null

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
  Node | CfiPosition | { start: CfiPosition; end: CfiPosition }

type CfiPositionInNode = CfiPosition & DomPosition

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
 * The temporal offset, the spatial offset or both of an element (EPUB CFI
 * 3.1.5 and 3.1.6), with the spatial offset in percent of the width and the
 * height.
 */
function getTemporalOrSpatialOffset({
  temporal,
  spatial,
}: CfiPosition): CfiOffset | undefined {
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
 * The steps from the root element of the document of an element down to the
 * element. The root element has no step: a path starts at its children (EPUB
 * CFI 3.1.1). It throws for a node outside the root element, such as a
 * detached one, which no path can reach.
 */
function getStepsToElement(element: Node): CfiStep[] {
  const rootElement = element.ownerDocument?.documentElement
  const steps: CfiStep[] = []

  let currentNode = element

  while (currentNode !== rootElement) {
    const parent = currentNode.parentNode

    if (!parent || !isElement(currentNode)) {
      throw new Error("Expected a node in the root element of its document")
    }

    steps.unshift({
      index: getElementStep(currentNode),
      ...(currentNode.id && { id: currentNode.id }),
    })
    currentNode = parent
  }

  return steps
}

/**
 * The character data at a boundary between the children of a parent, and the
 * offset of the boundary in it: the first node after the boundary in its
 * chunk, or else the last one before it. A comment between them is in the
 * chunk too (EPUB CFI 3.1.1).
 */
function getCharacterDataAtBoundary(
  parent: Node,
  childIndex: number,
): { node: CharacterData; offset: number } | undefined {
  for (let index = childIndex; index < parent.childNodes.length; index++) {
    const child = parent.childNodes[index]

    if (!child || isElement(child)) break
    if (isCharacterData(child)) return { node: child, offset: 0 }
  }

  for (let index = childIndex - 1; index >= 0; index--) {
    const child = parent.childNodes[index]

    if (!child || isElement(child)) break
    if (isCharacterData(child)) {
      return { node: child, offset: child.data.length }
    }
  }

  return undefined
}

/**
 * A position in the character data of a parent (EPUB CFI 3.1.1): a boundary
 * between the children of the parent, as in a DOM range, the number of
 * characters after that boundary, and the character data that holds the
 * position, which gives its text assertion.
 */
type PositionInCharacterData = {
  parent: Node
  childIndex: number
  charactersAfterBoundary: number
  characterData: { node: CharacterData; offset: number } | undefined
}

const isOffsetInRange = (offset: number, length: number) =>
  Number.isInteger(offset) && offset >= 0 && offset <= length

/**
 * Where a position is in the character data of a parent. A position in an
 * element with an `offset` is at that boundary between its children. A
 * position in character data is `offset` characters after the boundary before
 * its node. Any other node, such as a comment, is at the boundary before it.
 * `undefined` for an element without an `offset`, which is the element
 * itself.
 */
function toPositionInCharacterData({
  node,
  offset,
}: DomPosition): PositionInCharacterData | undefined {
  if (isElement(node)) {
    if (offset === undefined) return undefined

    if (!isOffsetInRange(offset, node.childNodes.length)) {
      throw new Error(
        `Expected the offset of a position in an element to be a child index from 0 to ${node.childNodes.length}`,
      )
    }

    return {
      parent: node,
      childIndex: offset,
      charactersAfterBoundary: 0,
      characterData: getCharacterDataAtBoundary(node, offset),
    }
  }

  const parent = node.parentNode

  if (!parent) {
    throw new Error("Expected a node in the root element of its document")
  }

  const childIndex = Array.prototype.indexOf.call(parent.childNodes, node)

  if (!isCharacterData(node)) {
    return {
      parent,
      childIndex,
      charactersAfterBoundary: 0,
      characterData: undefined,
    }
  }

  const characters = offset ?? 0

  if (!isOffsetInRange(characters, node.data.length)) {
    throw new Error(
      `Expected the offset of a position in character data to be from 0 to ${node.data.length}`,
    )
  }

  return {
    parent,
    childIndex,
    charactersAfterBoundary: characters,
    characterData: { node, offset: characters },
  }
}

/**
 * The path to a position: the steps to its spine item, if it has one, then
 * the steps in its document. A position in character data ends at the step of
 * its chunk, which can be empty, and the characters of the chunk before it
 * (EPUB CFI 3.1.1). An element ends at its own step, and its temporal or
 * spatial offset. It throws for a temporal or a spatial offset on the root
 * element: a path with no step in its document points at the resource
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

  const positionInCharacterData = toPositionInCharacterData(position)

  if (!positionInCharacterData) {
    const stepsToElement = getStepsToElement(position.node)
    const offset = getTemporalOrSpatialOffset(position)

    if (stepsToElement.length === 0 && offset) {
      throw new Error(
        "Expected a position with a temporal or a spatial offset to be in a node below the root element",
      )
    }

    return {
      steps: [...stepsToSpineItemref, stepsToElement],
      ...(offset && { offset }),
    }
  }

  const { parent, childIndex, charactersAfterBoundary, characterData } =
    positionInCharacterData
  const { step, charactersBeforeBoundary } = getCharacterDataStepAt(
    parent,
    childIndex,
  )
  const text =
    options.includeTextAssertions && characterData
      ? getTextAssertion(
          characterData.node,
          characterData.offset,
          options.textAssertionLength ?? 10,
        )
      : undefined

  return {
    steps: [
      ...stepsToSpineItemref,
      [...getStepsToElement(parent), { index: step }],
    ],
    offset: {
      character: charactersBeforeBoundary + charactersAfterBoundary,
      ...(text && { text }),
    },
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
