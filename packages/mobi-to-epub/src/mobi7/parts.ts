/** A part of a MOBI 7 book: the text between two cuts, one document of the EPUB. */
export type Mobi7Part = {
  start: number
  end: number
  /** The first content of the part: a target before it opens the part. */
  contentStart: number
  /** The end of the last content: a target after it opens the next part. */
  contentEnd: number
}

/** The parts of a book in text order. A book has at least one. */
export type Mobi7Parts = readonly [Mobi7Part, ...Mobi7Part[]]

/** Where a `filepos` lands. `offset` is undefined at the start of the part. */
type Mobi7TargetLocation = {
  partIndex: number
  offset: number | undefined
}

export const locateMobi7Target = (
  parts: Mobi7Parts,
  target: number,
): Mobi7TargetLocation => {
  let low = 0
  let high = parts.length - 1
  let partIndex = 0

  while (low <= high) {
    const middle = (low + high) >>> 1

    if ((parts[middle]?.start ?? 0) <= target) {
      partIndex = middle
      low = middle + 1
    } else {
      high = middle - 1
    }
  }

  const part = parts[partIndex] ?? parts[0]

  if (target <= part.contentStart) return { partIndex, offset: undefined }

  if (target < part.contentEnd) return { partIndex, offset: target }

  if (partIndex + 1 < parts.length) {
    return { partIndex: partIndex + 1, offset: undefined }
  }

  return { partIndex, offset: Math.min(target, part.end) }
}
