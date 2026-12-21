import { MobiError } from "../MobiError.ts"
import {
  bytesToBinaryString,
  type CheckedByteView,
  createCheckedByteView,
  textEncodingOfCodePage,
} from "./bytes.ts"
import { type RecordSource, readRecordRange } from "./palmDatabase.ts"

/**
 * An index of a MOBI book, such as its table of contents (NCX) or, in KF8,
 * its skeleton, fragment and guide tables. An INDX header record holds the
 * TAGX table, which says how to read the tags of each entry. Entry records
 * follow it, then CNCX records with the strings that tags point to.
 *
 * @see https://wiki.mobileread.com/wiki/MOBI#Index_Records
 */
export type IndexTable = {
  entries: IndexEntry[]
  /** CNCX strings by offset: record number × 0x10000 + offset in record. */
  strings: ReadonlyMap<number, string>
}

export type IndexEntry = {
  name: string
  tags: ReadonlyMap<number, number[]>
}

type TagDefinition = {
  tag: number
  valuesPerEntry: number
  mask: number
  isControlByteEnd: boolean
}

const MAX_VARIABLE_WIDTH_INTEGER_LENGTH = 4

/**
 * Reads a forward variable-width integer: 7 bits per byte, the last byte has
 * its high bit set.
 */
const readForwardVariableWidthInteger = (
  view: CheckedByteView,
  start: number,
) => {
  let value = 0

  for (let length = 1; length <= MAX_VARIABLE_WIDTH_INTEGER_LENGTH; length++) {
    const byte = view.uint8(start + length - 1)

    value = (value << 7) | (byte & 0x7f)

    if (byte & 0x80) return { value, length }
  }

  throw new MobiError("corrupt", `An index number at ${start} does not end`)
}

const countSetBits = (value: number) => {
  let count = 0

  for (let bits = value; bits > 0; bits >>>= 1) count += bits & 1

  return count
}

const countTrailingZeroBits = (value: number) => {
  let count = 0

  for (let bits = value; bits > 0 && (bits & 1) === 0; bits >>>= 1) count++

  return count
}

const assertIndxRecord = (record: Uint8Array) => {
  if (bytesToBinaryString(record.subarray(0, 4)) !== "INDX") {
    throw new MobiError("corrupt", "An INDX record is missing")
  }
}

const TAGX_HEADER_LENGTH = 12
const TAG_DEFINITION_LENGTH = 4

const readTagDefinitions = (header: CheckedByteView) => {
  const tagxStart = header.uint32(4)

  if (bytesToBinaryString(header.bytes(tagxStart, tagxStart + 4)) !== "TAGX") {
    throw new MobiError("corrupt", "The TAGX table is missing")
  }

  const tagxLength = header.uint32(tagxStart + 4)
  const controlByteCount = header.uint32(tagxStart + 8)

  // Checks the whole table before sizing an array from its length.
  header.bytes(tagxStart, tagxStart + tagxLength)

  const definitions = Array.from(
    {
      length: Math.max(
        0,
        Math.floor((tagxLength - TAGX_HEADER_LENGTH) / TAG_DEFINITION_LENGTH),
      ),
    },
    (_, index): TagDefinition => {
      const start =
        tagxStart + TAGX_HEADER_LENGTH + index * TAG_DEFINITION_LENGTH

      return {
        tag: header.uint8(start),
        valuesPerEntry: header.uint8(start + 1),
        mask: header.uint8(start + 2),
        isControlByteEnd: (header.uint8(start + 3) & 1) === 1,
      }
    },
  )

  return { definitions, controlByteCount }
}

const readStrings = (records: readonly Uint8Array[], decoder: TextDecoder) => {
  const strings = new Map<number, string>()

  records.forEach((record, recordIndex) => {
    const view = createCheckedByteView(record)

    // Calibre pads a string record with zero bytes. A length never starts
    // with a zero byte (an empty string is 0x80), so one ends the strings.
    for (
      let position = 0;
      position < record.length && record[position] !== 0;
    ) {
      const { value: length, length: lengthSize } =
        readForwardVariableWidthInteger(view, position)
      const start = position + lengthSize

      strings.set(
        recordIndex * 0x10000 + position,
        decoder.decode(view.bytes(start, start + length)),
      )
      position = start + length
    }
  })

  return strings
}

const readEntry = (
  record: CheckedByteView,
  entryStart: number,
  { definitions, controlByteCount }: ReturnType<typeof readTagDefinitions>,
): IndexEntry => {
  const nameLength = record.uint8(entryStart)
  const controlBytesStart = entryStart + 1 + nameLength
  let position = controlBytesStart + controlByteCount
  let controlByteIndex = 0
  const tagReads: {
    tag: number
    valuesPerEntry: number
    entryCount?: number
    byteCount?: number
  }[] = []

  for (const definition of definitions) {
    if (definition.isControlByteEnd) {
      controlByteIndex++
      continue
    }

    const masked =
      record.uint8(controlBytesStart + controlByteIndex) & definition.mask

    if (masked === 0) continue

    if (masked === definition.mask && countSetBits(definition.mask) > 1) {
      // Every bit of a wide mask set: the byte count of the values follows.
      const { value, length } = readForwardVariableWidthInteger(
        record,
        position,
      )
      position += length
      tagReads.push({ ...definition, byteCount: value })
    } else {
      tagReads.push({
        ...definition,
        entryCount: masked >> countTrailingZeroBits(definition.mask),
      })
    }
  }

  const tags = new Map<number, number[]>()

  for (const { tag, valuesPerEntry, entryCount, byteCount } of tagReads) {
    const values: number[] = []

    if (entryCount !== undefined) {
      for (let read = 0; read < entryCount * valuesPerEntry; read++) {
        const { value, length } = readForwardVariableWidthInteger(
          record,
          position,
        )
        values.push(value)
        position += length
      }
    } else {
      const end = position + (byteCount ?? 0)

      while (position < end) {
        const { value, length } = readForwardVariableWidthInteger(
          record,
          position,
        )
        values.push(value)
        position += length
      }
    }

    tags.set(tag, values)
  }

  return {
    name: bytesToBinaryString(
      record.bytes(entryStart + 1, entryStart + 1 + nameLength),
    ),
    tags,
  }
}

const readEntries = (
  record: Uint8Array,
  tagDefinitions: ReturnType<typeof readTagDefinitions>,
) => {
  assertIndxRecord(record)

  const view = createCheckedByteView(record)
  const idxtStart = view.uint32(20)
  const entryCount = view.uint32(24)

  return Array.from({ length: entryCount }, (_, entry) =>
    readEntry(view, view.uint16(idxtStart + 4 + entry * 2), tagDefinitions),
  )
}

/** Reads the index whose INDX header is the record `headerRecord`. */
export const readIndexTable = async (
  records: RecordSource,
  headerRecord: number,
): Promise<IndexTable> => {
  const header = await records.readRecord(headerRecord)
  assertIndxRecord(header)

  const headerView = createCheckedByteView(header)
  const entryRecordCount = headerView.uint32(24)
  const encoding = textEncodingOfCodePage(headerView.uint32(28))
  const stringRecordCount = headerView.uint32(52)
  const tagDefinitions = readTagDefinitions(headerView)
  const [entryRecords, stringRecords] = await Promise.all([
    readRecordRange(records, headerRecord + 1, entryRecordCount),
    readRecordRange(
      records,
      headerRecord + 1 + entryRecordCount,
      stringRecordCount,
    ),
  ])

  return {
    entries: entryRecords.flatMap((record) =>
      readEntries(record, tagDefinitions),
    ),
    strings: readStrings(stringRecords, new TextDecoder(encoding)),
  }
}
