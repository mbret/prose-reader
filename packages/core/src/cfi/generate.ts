import { generate } from "@prose-reader/cfi"
import type { Manifest } from "@prose-reader/shared"
import type { NodePosition } from "../navigation/types.ts"
import { isHtmlRange } from "../utils/dom.ts"

export const generateRootCfi = (item: Manifest["spineItems"][number]) => {
  return generate({
    spineIndex: item.index,
    spineId: item.id,
  })
}

/**
 * Whether a node is the root element of its document or in it, where a CFI
 * can point. The document node itself is not.
 */
const isInRootElement = (node: Node) =>
  !!node.ownerDocument?.documentElement?.contains(node)

/**
 * The CFI of a node or a range in a spine item. A node or a range boundary
 * outside the root element gets the CFI of the spine item.
 */
const generateCfi = ({
  nodeOrRange,
  offset,
  item,
}: {
  nodeOrRange: Node | Range
  offset?: number
  item: Manifest["spineItems"][number]
}) => {
  const nodes = isHtmlRange(nodeOrRange)
    ? [nodeOrRange.startContainer, nodeOrRange.endContainer]
    : [nodeOrRange]

  if (!nodes.every(isInRootElement)) return generateRootCfi(item)

  if (isHtmlRange(nodeOrRange)) {
    return generate({
      start: {
        node: nodeOrRange.startContainer,
        offset: nodeOrRange.startOffset,
        spineIndex: item.index,
        spineId: item.id,
      },
      end: {
        node: nodeOrRange.endContainer,
        offset: nodeOrRange.endOffset,
        spineIndex: item.index,
        spineId: item.id,
      },
    })
  }

  return generate({
    node: nodeOrRange,
    offset,
    spineIndex: item.index,
    spineId: item.id,
  })
}

/**
 * Heavy cfi hookup. Use it to have a refined, precise cfi anchor. It requires the content to be loaded otherwise
 * it will return a root cfi.
 *
 * @todo optimize
 */
export const generateCfiForSpineItemPage = ({
  spineItem,
  pageNode,
}: {
  spineItem: Manifest["spineItems"][number]
  pageNode: NodePosition
}) => {
  const cfiString = generateCfi({
    nodeOrRange: pageNode.node,
    offset: pageNode.offset,
    item: spineItem,
  })

  return cfiString.trim()
}

export const generateCfiFromRange = (
  range: Range,
  item: Manifest[`spineItems`][number],
) => {
  return generateCfi({
    nodeOrRange: range,
    item,
  })
}

export const getItemAnchor = (item: Manifest["spineItems"][number]) =>
  item.index.toString()
