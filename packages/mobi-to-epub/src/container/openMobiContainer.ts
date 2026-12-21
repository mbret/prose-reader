import { MobiError } from "../MobiError.ts"
import type { RandomAccessReader } from "../RandomAccessReader.ts"
import { createHuffCdicDecompressor } from "./huffCdic.ts"
import {
  COMPRESSION_HUFF_CDIC,
  COMPRESSION_NONE,
  COMPRESSION_PALMDOC,
  EXTH_KF8_BOUNDARY,
  EXTH_RESOURCE_COUNT,
  getExthNumber,
  type MobiHeader,
  NO_RECORD,
  readMobiHeader,
} from "./mobiHeader.ts"
import {
  openPalmDatabase,
  type PalmDatabase,
  type RecordSource,
  readRecordRange,
} from "./palmDatabase.ts"
import { decompressPalmDoc } from "./palmDoc.ts"
import { removeTrailingEntries } from "./trailingEntries.ts"

/**
 * The editions of the book in a MOBI file, by the record that holds the
 * headers of each. A file holds a MOBI 7 edition, a KF8 edition, or both:
 * KindleGen writes both, KF8 after the MOBI 7 one. An edition is read only
 * when {@link openMobiEdition} opens it, so a broken edition does not stop
 * the other one.
 */
export type MobiContainer = {
  database: PalmDatabase
  /**
   * The resource records, such as images and fonts: the record number of the
   * first one, and how many there are, `undefined` when the file does not
   * say. The KF8 edition of a combined file has none of its own: it uses
   * those of the MOBI 7 edition.
   */
  resourceRecords: { first: number; count: number | undefined }
} & (
  | { mobi7HeaderRecord: number; kf8HeaderRecord: number | undefined }
  | { mobi7HeaderRecord: undefined; kf8HeaderRecord: number }
)

/**
 * One edition of the book. Its record numbers, such as those of its header,
 * count from the record of its headers.
 */
export type MobiEdition = RecordSource & {
  header: MobiHeader
  readRecordStart: (index: number, length: number) => Promise<Uint8Array>
  /** The text record `index`, counted from 0, decompressed. */
  readTextRecord: (index: number) => Promise<Uint8Array>
}

const assertNotEncrypted = (header: MobiHeader) => {
  if (header.encryption !== 0) {
    throw new MobiError("drm", "The book is encrypted (DRM)")
  }
}

const createDecompressor = async (
  records: RecordSource,
  header: MobiHeader,
): Promise<(data: Uint8Array) => Uint8Array> => {
  switch (header.compression) {
    case COMPRESSION_NONE:
      return (data) => data
    case COMPRESSION_PALMDOC:
      return decompressPalmDoc
    case COMPRESSION_HUFF_CDIC: {
      const [huff, ...cdicRecords] = await readRecordRange(
        records,
        header.huffCdicRecord,
        header.huffCdicRecordCount,
      )

      if (!huff) throw new MobiError("corrupt", "The HUFF record is missing")

      return createHuffCdicDecompressor(huff, cdicRecords)
    }
    default:
      throw new MobiError(
        "unsupported-compression",
        `The text uses an unknown compression (${header.compression})`,
      )
  }
}

/** Opens the edition whose headers are in the record `headerRecord`. */
export const openMobiEdition = async (
  database: PalmDatabase,
  headerRecord: number,
): Promise<MobiEdition> => {
  const header = readMobiHeader(await database.readRecord(headerRecord))

  assertNotEncrypted(header)

  const records: RecordSource = {
    recordCount: database.recordCount - headerRecord,
    readRecord: (index) => database.readRecord(headerRecord + index),
  }
  const decompress = await createDecompressor(records, header)

  return {
    ...records,
    header,
    readRecordStart: (index, length) =>
      database.readRecordStart(headerRecord + index, length),
    readTextRecord: async (index) => {
      if (index < 0 || index >= header.textRecordCount) {
        throw new MobiError("corrupt", `Text record ${index} does not exist`)
      }

      return decompress(
        removeTrailingEntries(
          await records.readRecord(1 + index),
          header.extraDataFlags,
        ),
      )
    },
  }
}

/** Reads the headers of the first record and finds the editions of the file. */
export const openMobiContainer = async (
  reader: RandomAccessReader,
): Promise<MobiContainer> => {
  const database = await openPalmDatabase(reader)

  const firstHeader = readMobiHeader(await database.readRecord(0))

  // A DRM file is reported as such, also when its format is not supported.
  assertNotEncrypted(firstHeader)

  const resourceRecords = {
    first: firstHeader.firstResourceRecord,
    count: getExthNumber(firstHeader, EXTH_RESOURCE_COUNT),
  }

  if (firstHeader.version >= 8) {
    return {
      database,
      mobi7HeaderRecord: undefined,
      kf8HeaderRecord: 0,
      resourceRecords,
    }
  }

  const kf8Boundary = getExthNumber(firstHeader, EXTH_KF8_BOUNDARY)

  return {
    database,
    mobi7HeaderRecord: 0,
    kf8HeaderRecord:
      kf8Boundary === undefined || kf8Boundary === NO_RECORD
        ? undefined
        : kf8Boundary,
    resourceRecords,
  }
}
