import {
  bytesToBinaryString,
  createCheckedByteView,
} from "../container/bytes.ts"
import { type IndexEntry, readIndexTable } from "../container/indexTable.ts"
import {
  type Kf8TableRecords,
  type MobiHeader,
  NO_RECORD,
} from "../container/mobiHeader.ts"
import type { RecordSource } from "../container/palmDatabase.ts"
import { MobiError } from "../MobiError.ts"

/**
 * A piece of a document that goes into its skeleton. KF8 positions, such as
 * those of `kindle:pos` links, count in the text with each document put
 * together: the skeleton with its fragments inserted.
 */
export type Kf8Fragment = {
  /** Where the fragment goes: a position in the text put together. */
  insertPosition: number
  /** Where the bytes of the fragment start, after those of its skeleton. */
  offsetAfterSkeleton: number
  length: number
  partIndex: number
}

/**
 * A document of the book: its skeleton, then the bytes of its fragments.
 * Put together, it covers the positions from `start` to `start + length`.
 */
export type Kf8Part = {
  /** Where the skeleton starts in the text, and the first position of the part. */
  start: number
  skeletonLength: number
  /** In the order they go into the skeleton. */
  fragments: Kf8Fragment[]
  /** Skeleton and fragments. */
  length: number
}

/** A range of the text that holds a stylesheet or an SVG image. */
export type Kf8Flow = { start: number; end: number }

export type Kf8Layout = {
  parts: [Kf8Part, ...Kf8Part[]]
  /** Every fragment, in the order of the fragment table: a `kindle:pos` link names one by its index. */
  fragments: Kf8Fragment[]
  /**
   * The flows after the first, by flow index, as a `kindle:flow` URI names
   * them. The first flow holds the documents.
   */
  flows: ReadonlyMap<number, Kf8Flow>
}

const SKELETON_TAG_FRAGMENT_COUNT = 1
const TAG_POSITION_AND_LENGTH = 6

const readPositionAndLength = (entry: IndexEntry) => {
  const [position, length] = entry.tags.get(TAG_POSITION_AND_LENGTH) ?? []

  if (position === undefined || length === undefined) {
    throw new MobiError(
      "corrupt",
      `The KF8 table entry ${entry.name} has no position`,
    )
  }

  return { position, length }
}

const readFlowsAfterDocuments = async (
  records: RecordSource,
  flowTableRecord: number,
  textLength: number,
) => {
  const flows = new Map<number, Kf8Flow>()

  if (flowTableRecord === NO_RECORD) return flows

  const record = createCheckedByteView(
    await records.readRecord(flowTableRecord),
  )

  if (bytesToBinaryString(record.bytes(0, 4)) !== "FDST") {
    throw new MobiError("corrupt", "The FDST record is missing")
  }

  const entriesStart = record.uint32(4)
  const flowCount = record.uint32(8)

  for (let flowIndex = 1; flowIndex < flowCount; flowIndex++) {
    const start = record.uint32(entriesStart + flowIndex * 8)
    const end = record.uint32(entriesStart + flowIndex * 8 + 4)

    if (start > end || end > textLength) {
      throw new MobiError(
        "corrupt",
        `The KF8 flow ${flowIndex} is outside the text`,
      )
    }

    flows.set(flowIndex, { start, end })
  }

  return flows
}

/**
 * Reads the skeleton, fragment and flow tables of a KF8 edition: where each
 * document and each flow is in the text. It reads no text. Rejects with a
 * corrupt {@link MobiError} when a document or a fragment is outside the
 * text, so that a combined file falls back to its MOBI 7 edition.
 */
export const readKf8Layout = async (
  edition: RecordSource & { header: Pick<MobiHeader, "textLength"> },
  tableRecords: Kf8TableRecords,
): Promise<Kf8Layout> => {
  const { textLength } = edition.header
  const [skeletonTable, fragmentTable, flows] = await Promise.all([
    readIndexTable(edition, tableRecords.skeletonIndexRecord),
    readIndexTable(edition, tableRecords.fragmentIndexRecord),
    readFlowsAfterDocuments(edition, tableRecords.flowTableRecord, textLength),
  ])
  const fragments: Kf8Fragment[] = []
  const parts: Kf8Part[] = []

  for (const [partIndex, skeletonEntry] of skeletonTable.entries.entries()) {
    const { position: start, length: skeletonLength } =
      readPositionAndLength(skeletonEntry)
    const fragmentCount =
      skeletonEntry.tags.get(SKELETON_TAG_FRAGMENT_COUNT)?.[0] ?? 0
    const fragmentEntries = fragmentTable.entries.slice(
      fragments.length,
      fragments.length + fragmentCount,
    )
    const partFragments: Kf8Fragment[] = []
    let length = skeletonLength

    if (fragmentEntries.length < fragmentCount) {
      throw new MobiError(
        "corrupt",
        `The KF8 skeleton ${skeletonEntry.name} names fragments that do not exist`,
      )
    }

    for (const fragmentEntry of fragmentEntries) {
      const insertPosition = Number.parseInt(fragmentEntry.name, 10)
      const { position: offsetAfterSkeleton, length: fragmentLength } =
        readPositionAndLength(fragmentEntry)

      // A fragment goes into what the skeleton and the earlier fragments
      // already put together.
      if (!(insertPosition >= start && insertPosition <= start + length)) {
        throw new MobiError(
          "corrupt",
          `The KF8 fragment ${fragmentEntry.name} goes outside its document`,
        )
      }

      partFragments.push({
        insertPosition,
        offsetAfterSkeleton,
        length: fragmentLength,
        partIndex,
      })
      length += fragmentLength
    }

    const hasFragmentBytesOutsidePart = partFragments.some(
      (fragment) =>
        fragment.offsetAfterSkeleton + fragment.length >
        length - skeletonLength,
    )

    if (hasFragmentBytesOutsidePart || start + length > textLength) {
      throw new MobiError(
        "corrupt",
        `The bytes of the KF8 document ${partIndex} are outside the text`,
      )
    }

    fragments.push(...partFragments)
    parts.push({ start, skeletonLength, fragments: partFragments, length })
  }

  const [firstPart, ...otherParts] = parts

  if (!firstPart) throw new MobiError("corrupt", "The KF8 book has no document")

  return { parts: [firstPart, ...otherParts], fragments, flows }
}

/**
 * Puts a document together from the bytes of its skeleton then of its
 * fragments, as a binary string: each fragment goes into the document at its
 * insert position.
 */
export const assembleKf8Part = (
  part: Kf8Part,
  skeletonAndFragmentsText: string,
) => {
  let assembled = skeletonAndFragmentsText.slice(0, part.skeletonLength)

  for (const fragment of part.fragments) {
    const insertOffset = fragment.insertPosition - part.start
    const fragmentStart = part.skeletonLength + fragment.offsetAfterSkeleton

    assembled =
      assembled.slice(0, insertOffset) +
      skeletonAndFragmentsText.slice(
        fragmentStart,
        fragmentStart + fragment.length,
      ) +
      assembled.slice(insertOffset)
  }

  return assembled
}

/**
 * Puts each document together, in the order of `parts`, from one read of
 * the text that holds them all: a text record that several documents share
 * is read once.
 */
export const readKf8PartMarkups = async (
  parts: readonly Kf8Part[],
  /** Reads a range of the decompressed text as a binary string. */
  readBinaryText: (start: number, end: number) => Promise<string>,
) => {
  const textStart = parts.reduce(
    (start, part) => Math.min(start, part.start),
    Number.POSITIVE_INFINITY,
  )
  const textEnd = parts.reduce(
    (end, part) => Math.max(end, part.start + part.length),
    0,
  )

  if (textStart >= textEnd) return parts.map(() => "")

  const text = await readBinaryText(textStart, textEnd)

  return parts.map((part) =>
    assembleKf8Part(
      part,
      text.slice(part.start - textStart, part.start - textStart + part.length),
    ),
  )
}

/** The part that holds a position, or `undefined` when no part does. */
export const findKf8PartAtPosition = (layout: Kf8Layout, position: number) => {
  const partIndex = layout.parts.findIndex(
    ({ start, length }) => position >= start && position < start + length,
  )
  const part = layout.parts[partIndex]

  return part && { part, partIndex }
}

/**
 * The fragment whose own bytes hold a position, with the offset of the
 * position in them, or `undefined` when the position is in the skeleton or
 * when a fragment inserted later moved it. A link target is often found in
 * these bytes alone, without putting the whole document together.
 */
export const findKf8FragmentBytesAtPosition = (
  part: Kf8Part,
  position: number,
) => {
  // The fragment with the greatest insert position at or before the
  // position, the later one on a tie.
  const candidate = part.fragments.reduce<
    { fragment: Kf8Fragment; index: number } | undefined
  >(
    (found, fragment, index) =>
      fragment.insertPosition <= position &&
      (found === undefined ||
        fragment.insertPosition >= found.fragment.insertPosition)
        ? { fragment, index }
        : found,
    undefined,
  )

  if (candidate === undefined) return undefined

  const { fragment, index } = candidate
  const offset = position - fragment.insertPosition
  const isMovedByLaterFragment = part.fragments
    .slice(index + 1)
    .some(({ insertPosition }) => insertPosition <= position)

  return offset < fragment.length && !isMovedByLaterFragment
    ? { fragment, offset }
    : undefined
}
