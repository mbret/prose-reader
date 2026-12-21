import { MobiError } from "../MobiError.ts"
import type { RandomAccessReader } from "../RandomAccessReader.ts"
import { bytesToBinaryString, createCheckedByteView } from "./bytes.ts"

const HEADER_LENGTH = 78
const RECORD_ENTRY_LENGTH = 8

/**
 * A Palm Database (PDB), the container of a MOBI file: a 78 bytes header,
 * then the offset of each record. A record is read only when asked for.
 * A MOBI book has the type `BOOK` and the creator `MOBI`.
 */
export type PalmDatabase = RecordSource & {
  /** Seconds since 1970-01-01. */
  modificationTime: number
  /** Reads the first `length` bytes of a record, such as its magic number. */
  readRecordStart: (index: number, length: number) => Promise<Uint8Array>
}

/** Records that can be read by number, such as a database or an edition. */
export type RecordSource = {
  recordCount: number
  readRecord: (index: number) => Promise<Uint8Array>
}

/**
 * Reads `count` records from `firstRecord`, all at once. A count from the file
 * that passes the last record throws before any read.
 */
export const readRecordRange = async (
  records: RecordSource,
  firstRecord: number,
  count: number,
) => {
  if (firstRecord + count > records.recordCount) {
    throw new MobiError(
      "corrupt",
      `Records ${firstRecord} to ${firstRecord + count - 1} pass the end of the file`,
    )
  }

  return Promise.all(
    Array.from({ length: count }, (_, index) =>
      records.readRecord(firstRecord + index),
    ),
  )
}

/**
 * Palm dates count seconds from 1904 when their high bit is set, from 1970
 * otherwise.
 */
const SECONDS_FROM_1904_TO_1970 = 2_082_844_800
const palmTimeToUnixTime = (palmTime: number) =>
  palmTime >= 0x80000000 ? palmTime - SECONDS_FROM_1904_TO_1970 : palmTime

export const openPalmDatabase = async (
  reader: RandomAccessReader,
): Promise<PalmDatabase> => {
  const header = await reader.read(0, HEADER_LENGTH)

  if (header.length < HEADER_LENGTH) {
    throw new MobiError("not-mobi", "The file is too small to be a MOBI book")
  }

  // Checked before the record list, which another format fills with values
  // that are not offsets.
  const typeAndCreator = bytesToBinaryString(header.subarray(60, 68))

  if (typeAndCreator !== "BOOKMOBI") {
    throw new MobiError(
      "not-mobi",
      `The file is not a MOBI book (type and creator ${JSON.stringify(typeAndCreator)})`,
    )
  }

  const headerView = createCheckedByteView(header)
  const recordCount = headerView.uint16(76)
  const recordList = createCheckedByteView(
    await reader.read(HEADER_LENGTH, recordCount * RECORD_ENTRY_LENGTH),
  )
  const recordOffsets = Array.from({ length: recordCount }, (_, index) =>
    recordList.uint32(index * RECORD_ENTRY_LENGTH),
  )
  const recordEnd = (index: number) => recordOffsets[index + 1] ?? reader.size

  recordOffsets.forEach((offset, index) => {
    if (offset > recordEnd(index) || recordEnd(index) > reader.size) {
      throw new MobiError("corrupt", `Record ${index} has an invalid offset`)
    }
  })

  const readRecordStart = async (index: number, maxLength: number) => {
    const start = recordOffsets[index]

    if (start === undefined) {
      throw new MobiError("corrupt", `Record ${index} does not exist`)
    }

    return reader.read(start, Math.min(maxLength, recordEnd(index) - start))
  }

  return {
    modificationTime: palmTimeToUnixTime(headerView.uint32(40)),
    recordCount,
    readRecord: (index) => readRecordStart(index, Number.POSITIVE_INFINITY),
    readRecordStart,
  }
}
