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
 * The CFI of a position or a range in a spine item. A position or a range
 * boundary outside the root element gets the CFI of the spine item.
 */
const generateCfi = (
  positionOrRange: NodePosition | Range,
  item: Manifest["spineItems"][number],
) => {
  const spineItemref = { spineIndex: item.index, spineId: item.id }

  if (!isHtmlRange(positionOrRange)) {
    return isInRootElement(positionOrRange.node)
      ? generate({ ...positionOrRange, ...spineItemref })
      : generateRootCfi(item)
  }

  const { startContainer, startOffset, endContainer, endOffset } =
    positionOrRange

  return isInRootElement(startContainer) && isInRootElement(endContainer)
    ? generate({
        start: { node: startContainer, offset: startOffset, ...spineItemref },
        end: { node: endContainer, offset: endOffset, ...spineItemref },
      })
    : generateRootCfi(item)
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
}) => generateCfi(pageNode, spineItem)

export const generateCfiFromRange = (
  range: Range,
  item: Manifest[`spineItems`][number],
) => generateCfi(range, item)

export const getItemAnchor = (item: Manifest["spineItems"][number]) =>
  item.index.toString()
