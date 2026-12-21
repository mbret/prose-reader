import { concatBytes } from "../container/bytes.ts"
import type { RecordSource } from "../container/palmDatabase.ts"

const INDX_HEADER_LENGTH = 56
const ENTRY_RECORD_HEADER_LENGTH = 28

const ascii = (text: string) => new TextEncoder().encode(text)

/**
 * Builds an index of one entry record and no CNCX record, for the cases the
 * Calibre fixtures do not cover. Each entry is its name, then the bytes that
 * follow it: control bytes and values, written by the test. The last entry
 * ends the record.
 */
export const buildIndexTable = ({
  tagDefinitions,
  controlByteCount = 1,
  entries,
  tagxLength = 12 + tagDefinitions.length * 4,
}: {
  /** `[tag, valuesPerEntry, mask, controlByteEnd]` for each tag. */
  tagDefinitions: readonly (readonly [number, number, number, number])[]
  controlByteCount?: number
  entries: readonly { name: string; bytes: readonly number[] }[]
  /** The length the TAGX table declares, to build a broken table. */
  tagxLength?: number
}): RecordSource => {
  const tagx = new Uint8Array(12 + tagDefinitions.length * 4)
  const tagxView = new DataView(tagx.buffer)

  tagx.set(ascii("TAGX"))
  tagxView.setUint32(4, tagxLength)
  tagxView.setUint32(8, controlByteCount)
  tagDefinitions.forEach((definition, index) => {
    tagx.set(definition, 12 + index * 4)
  })

  const header = new Uint8Array(INDX_HEADER_LENGTH)
  const headerView = new DataView(header.buffer)

  header.set(ascii("INDX"))
  headerView.setUint32(4, INDX_HEADER_LENGTH)
  headerView.setUint32(24, 1) // entry records
  headerView.setUint32(28, 65001)
  headerView.setUint32(52, 0) // CNCX records

  const entryBytes = entries.map(({ name, bytes }) =>
    Uint8Array.from([name.length, ...ascii(name), ...bytes]),
  )
  const idxtStart = ENTRY_RECORD_HEADER_LENGTH
  const idxt = new Uint8Array(4 + entries.length * 2)
  const idxtView = new DataView(idxt.buffer)
  const entryRecordHeader = new Uint8Array(ENTRY_RECORD_HEADER_LENGTH)
  const entryRecordHeaderView = new DataView(entryRecordHeader.buffer)

  // The IDXT comes first, so the last entry ends the record.
  idxt.set(ascii("IDXT"))
  entryBytes.reduce((offset, entry, index) => {
    idxtView.setUint16(4 + index * 2, offset)

    return offset + entry.length
  }, idxtStart + idxt.length)
  entryRecordHeader.set(ascii("INDX"))
  entryRecordHeaderView.setUint32(20, idxtStart)
  entryRecordHeaderView.setUint32(24, entries.length)

  const records = [
    concatBytes([header, tagx]),
    concatBytes([entryRecordHeader, idxt, ...entryBytes]),
  ]

  return {
    recordCount: records.length,
    readRecord: async (index) => {
      const record = records[index]

      if (!record) throw new Error(`No record ${index}`)

      return record
    },
  }
}
