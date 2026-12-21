import { concatBytes } from "../container/bytes.ts"

const MOBI_HEADER_LENGTH = 232
const COMPRESSION_NONE = 1
const COMPRESSION_HUFF_CDIC = 17480

/**
 * Builds the smallest MOBI 7 file: text records, no EXTH, no NCX. For the
 * cases the Calibre fixtures do not cover, such as a book in windows-1252,
 * HUFF/CDIC compression or images of each type.
 *
 * Records: the headers, the text records, the HUFF/CDIC records, then the
 * resource records.
 */
export const buildMobi7 = ({
  fullName,
  textRecords,
  encoding = 65001,
  huffCdicRecords = [],
  resourceRecords = [],
}: {
  /** In the encoding of the book. */
  fullName: Uint8Array
  /** Compressed with the HUFF/CDIC records when there are some. */
  textRecords: readonly Uint8Array[]
  encoding?: 1252 | 65001
  /** The HUFF record, then the CDIC records. */
  huffCdicRecords?: readonly Uint8Array[]
  resourceRecords?: readonly Uint8Array[]
}) => {
  const record0 = new Uint8Array(16 + MOBI_HEADER_LENGTH + fullName.length)
  const header = new DataView(record0.buffer)
  const textLength = textRecords.reduce((sum, record) => sum + record.length, 0)
  const huffCdicRecord = 1 + textRecords.length

  header.setUint16(
    0,
    huffCdicRecords.length > 0 ? COMPRESSION_HUFF_CDIC : COMPRESSION_NONE,
  )
  header.setUint32(4, textLength)
  header.setUint16(8, textRecords.length)
  header.setUint16(10, 4096)
  record0.set([0x4d, 0x4f, 0x42, 0x49], 16) // MOBI
  header.setUint32(20, MOBI_HEADER_LENGTH)
  header.setUint32(24, 2)
  header.setUint32(28, encoding)
  header.setUint32(32, 42)
  header.setUint32(36, 6)
  header.setUint32(84, 16 + MOBI_HEADER_LENGTH)
  header.setUint32(88, fullName.length)
  header.setUint32(108, huffCdicRecord + huffCdicRecords.length)
  header.setUint32(112, huffCdicRecord)
  header.setUint32(116, huffCdicRecords.length)
  header.setUint32(244, 0xffffffff) // no NCX
  record0.set(fullName, 16 + MOBI_HEADER_LENGTH)

  const records = [
    record0,
    ...textRecords,
    ...huffCdicRecords,
    ...resourceRecords,
  ]
  const recordListEnd = 78 + records.length * 8 + 2
  const database = new Uint8Array(recordListEnd)
  const view = new DataView(database.buffer)

  database.set(new TextEncoder().encode("BOOKMOBI"), 60)
  view.setUint16(76, records.length)
  records.reduce((offset, record, index) => {
    view.setUint32(78 + index * 8, offset)

    return offset + record.length
  }, recordListEnd)

  return concatBytes([database, ...records])
}
