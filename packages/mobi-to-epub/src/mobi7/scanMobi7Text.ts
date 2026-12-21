import { bytesToBinaryString } from "../container/bytes.ts"
import { findNextTag, type MarkupTag, readAttributes } from "../markup.ts"
import {
  isPageBreakTag,
  mayHoldMobi7References,
  readMobi7References,
} from "./markup.ts"
import type { Mobi7Part, Mobi7Parts } from "./parts.ts"

/** What the conversion needs to know about the whole text, without its content. */
export type Mobi7TextLayout = {
  /** Start of each text record in the decompressed text, then the text length. */
  recordStarts: number[]
  parts: Mobi7Parts
  /** Every `filepos` a link of the text points to, the guide's included. */
  linkTargets: Set<number>
  /** The image record of each image of the text, as a `recindex`. */
  resourceIndices: Set<number>
  /** The `filepos` of the table of contents named by the guide. */
  guideTocOffset: number | undefined
}

/** The part that the scan is in, until a page break or the end of the body closes it. */
type OpenPart = {
  start: number
  contentStart: number | undefined
  contentEnd: number | undefined
}

const WHITESPACE = new Set([" ", "\t", "\n", "\r", "\f"])

const openPartAt = (start: number): OpenPart => ({
  start,
  contentStart: undefined,
  contentEnd: undefined,
})

/**
 * Reads the whole text once, one record at a time, and keeps only offsets:
 * the parts of the book, and the links and images they hold. A part is the
 * text between two cuts: the start of the body, a page break, the end of the
 * body. A part with no content, text or image, is left out.
 */
export const scanMobi7Text = async ({
  textRecordCount,
  readTextRecord,
}: {
  textRecordCount: number
  readTextRecord: (index: number) => Promise<Uint8Array>
}): Promise<Mobi7TextLayout> => {
  const recordStarts: number[] = []
  const linkTargets = new Set<number>()
  const resourceIndices = new Set<number>()
  let guideTocOffset: number | undefined
  let parts: Mobi7Part[] = []
  /** `undefined` after the end of the body: what follows is not in the book. */
  let openPart: OpenPart | undefined = openPartAt(0)
  let bodyStart: number | undefined
  let bodyEnd: number | undefined

  const closeOpenPart = (end: number) => {
    if (
      openPart?.contentStart !== undefined &&
      openPart.contentEnd !== undefined
    ) {
      parts.push({
        start: openPart.start,
        end,
        contentStart: openPart.contentStart,
        contentEnd: openPart.contentEnd,
      })
    }
  }

  const onContent = (start: number, end: number) => {
    if (!openPart) return

    openPart.contentStart ??= start
    openPart.contentEnd = end
  }

  const onText = (text: string, textStart: number) => {
    let first = 0
    let last = text.length - 1

    while (first <= last && WHITESPACE.has(text[first] ?? "")) first++
    while (last >= first && WHITESPACE.has(text[last] ?? "")) last--

    if (first <= last) onContent(textStart + first, textStart + last + 1)
  }

  const onTag = (tag: MarkupTag, offset: number) => {
    const start = offset + tag.start
    const end = offset + tag.end

    if (isPageBreakTag(tag)) {
      if (tag.isEndTag || !openPart) return

      closeOpenPart(start)
      openPart = openPartAt(end)

      return
    }

    if (tag.name === "body") {
      if (tag.isEndTag) {
        if (!openPart) return

        closeOpenPart(start)
        openPart = undefined
        bodyEnd ??= start
      } else if (bodyStart === undefined) {
        // What came before is the head: it is not in the book.
        bodyStart = end
        parts = []
        openPart = openPartAt(end)
      } else {
        openPart ??= openPartAt(end)
      }

      return
    }

    if (tag.isEndTag || tag.name === "") return

    if (mayHoldMobi7References(tag)) {
      const attributes = readAttributes(tag)
      const { filepos, resourceIndex } = readMobi7References(attributes)

      if (filepos !== undefined) {
        linkTargets.add(filepos)

        if (
          tag.name === "reference" &&
          attributes.get("type")?.toLowerCase() === "toc"
        ) {
          guideTocOffset = filepos
        }
      }

      if (resourceIndex !== undefined) resourceIndices.add(resourceIndex)
    }

    if (tag.name === "img") onContent(start, end)
  }

  /** The start of a tag that the end of a record cuts, read again with the next record. */
  let incompleteTagSource = ""
  let incompleteTagStart = 0
  let textLength = 0

  for (let index = 0; index < textRecordCount; index++) {
    const record = await readTextRecord(index)
    const isLastRecord = index === textRecordCount - 1

    recordStarts.push(textLength)
    textLength += record.length

    const source = incompleteTagSource + bytesToBinaryString(record)
    const sourceStart = incompleteTagStart
    let position = 0

    incompleteTagSource = ""

    while (position < source.length) {
      const found = findNextTag(source, position)

      if (found.kind === "none") {
        onText(source.slice(position), sourceStart + position)
        position = source.length
      } else if (found.kind === "incomplete") {
        if (isLastRecord) {
          // The text ends: its `<` is text, as in `findTags`.
          onText(
            source.slice(position, found.start + 1),
            sourceStart + position,
          )
          position = found.start + 1
        } else {
          onText(source.slice(position, found.start), sourceStart + position)
          incompleteTagSource = source.slice(found.start)
          incompleteTagStart = sourceStart + found.start
          position = source.length
        }
      } else {
        onText(source.slice(position, found.tag.start), sourceStart + position)
        onTag(found.tag, sourceStart)
        position = found.tag.end
      }
    }

    if (!incompleteTagSource) incompleteTagStart = textLength
  }

  recordStarts.push(textLength)

  if (openPart) closeOpenPart(textLength)

  const [
    firstPart = emptyPart(bodyStart ?? 0, bodyEnd ?? textLength),
    ...otherParts
  ] = parts

  return {
    recordStarts,
    parts: [firstPart, ...otherParts],
    linkTargets,
    resourceIndices,
    guideTocOffset,
  }
}

/** The one part of a book without content: an EPUB needs one document. */
const emptyPart = (start: number, end: number): Mobi7Part => ({
  start,
  end: Math.max(start, end),
  contentStart: start,
  contentEnd: start,
})
