/** The places a DOM range starts and ends at, to compare two ranges. */
export const boundariesOf = (range: Range | null) =>
  range && {
    start: [range.startContainer, range.startOffset],
    end: [range.endContainer, range.endOffset],
  }

/** The places a DOM range around `node` starts and ends at. */
export const boundariesAround = (node: Node) => {
  const range = (node.ownerDocument ?? document).createRange()

  range.selectNode(node)

  return boundariesOf(range)
}
