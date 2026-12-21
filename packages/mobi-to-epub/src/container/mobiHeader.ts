import { MobiError } from "../MobiError.ts"
import {
  bytesToBinaryString,
  createCheckedByteView,
  textEncodingOfCodePage,
} from "./bytes.ts"

/** The value of an absent record number in a MOBI header. */
export const NO_RECORD = 0xffffffff

export const COMPRESSION_NONE = 1
export const COMPRESSION_PALMDOC = 2
export const COMPRESSION_HUFF_CDIC = 17480

const EXTH_FLAG = 0x40

/**
 * The headers of a book's first record: the PalmDOC header, the MOBI header
 * and the EXTH metadata. Record numbers are relative to that first record.
 *
 * @see https://wiki.mobileread.com/wiki/MOBI
 */
export type MobiHeader = {
  compression: number
  /** Length of the decompressed text, in bytes. */
  textLength: number
  textRecordCount: number
  /** Length of a decompressed text record, the last one aside: 4096 in practice. */
  textRecordSize: number
  /** 0 when the book is not encrypted. */
  encryption: number
  /** 6 for a MOBI 7 book, 8 for KF8. */
  version: number
  encoding: "utf-8" | "windows-1252"
  uid: number
  fullName: string
  firstResourceRecord: number
  huffCdicRecord: number
  huffCdicRecordCount: number
  /** Which trailing entries end each text record. */
  extraDataFlags: number
  /** The INDX record of the table of contents, or {@link NO_RECORD}. */
  ncxIndexRecord: number
  /**
   * The tables that lay out the text of a KF8 edition. `undefined` in a
   * MOBI 7 edition, and in a KF8 edition whose header is too short to hold
   * them.
   */
  kf8TableRecords: Kf8TableRecords | undefined
  /** EXTH records by type, in file order. */
  exth: ReadonlyMap<number, Uint8Array[]>
}

/**
 * The records of the tables of a KF8 edition. KF8 splits each document into a
 * skeleton and the fragments that go into it, and moves stylesheets and SVG
 * images out of the documents into flows.
 *
 * @see https://wiki.mobileread.com/wiki/KF8
 */
export type Kf8TableRecords = {
  /** The FDST record: where each flow starts and ends, or {@link NO_RECORD}. */
  flowTableRecord: number
  /** The INDX record of the skeleton table: one entry per document. */
  skeletonIndexRecord: number
  /** The INDX record of the fragment table. */
  fragmentIndexRecord: number
}

const readExth = (record: Uint8Array, start: number) => {
  const exth = new Map<number, Uint8Array[]>()

  if (bytesToBinaryString(record.subarray(start, start + 4)) !== "EXTH") {
    throw new MobiError("corrupt", "The EXTH header is missing")
  }

  const view = createCheckedByteView(record)
  const recordCount = view.uint32(start + 8)
  let offset = start + 12

  for (let index = 0; index < recordCount; index++) {
    const type = view.uint32(offset)
    const length = view.uint32(offset + 4)

    if (length < 8) {
      throw new MobiError("corrupt", `EXTH record ${type} is too short`)
    }

    exth.set(type, [
      ...(exth.get(type) ?? []),
      view.bytes(offset + 8, offset + length),
    ])
    offset += length
  }

  return exth
}

export const readMobiHeader = (record: Uint8Array): MobiHeader => {
  if (
    record.length < 132 ||
    bytesToBinaryString(record.subarray(16, 20)) !== "MOBI"
  ) {
    throw new MobiError("not-mobi", "The MOBI header is missing")
  }

  const view = createCheckedByteView(record)
  const headerLength = view.uint32(20)
  const encoding = textEncodingOfCodePage(view.uint32(28))
  const fullNameOffset = view.uint32(84)
  const hasField = (offset: number, length: number) =>
    offset + length <= 16 + headerLength && offset + length <= record.length
  const version = view.uint32(36)

  return {
    compression: view.uint16(0),
    textLength: view.uint32(4),
    textRecordCount: view.uint16(8),
    textRecordSize: view.uint16(10),
    encryption: view.uint16(12),
    version,
    encoding,
    uid: view.uint32(32),
    // A name that passes the record is cut, as other readers do: a book does
    // not fail on its title.
    fullName: new TextDecoder(encoding).decode(
      record.subarray(fullNameOffset, fullNameOffset + view.uint32(88)),
    ),
    firstResourceRecord: view.uint32(108),
    huffCdicRecord: view.uint32(112),
    huffCdicRecordCount: view.uint32(116),
    extraDataFlags: hasField(242, 2) ? view.uint16(242) : 0,
    ncxIndexRecord: hasField(244, 4) ? view.uint32(244) : NO_RECORD,
    kf8TableRecords:
      version >= 8 && hasField(252, 4)
        ? {
            flowTableRecord: view.uint32(192),
            fragmentIndexRecord: view.uint32(248),
            skeletonIndexRecord: view.uint32(252),
          }
        : undefined,
    exth:
      view.uint32(128) & EXTH_FLAG
        ? readExth(record, 16 + headerLength)
        : new Map(),
  }
}

export const EXTH_CREATOR = 100
export const EXTH_PUBLISHER = 101
export const EXTH_DESCRIPTION = 103
export const EXTH_ISBN = 104
export const EXTH_SUBJECT = 105
export const EXTH_PUBLISHING_DATE = 106
export const EXTH_CONTRIBUTOR = 108
export const EXTH_RIGHTS = 109
export const EXTH_ASIN = 113
/** In a file that holds both formats: the first record of the KF8 book. */
export const EXTH_KF8_BOUNDARY = 121
/** `true` for a fixed-layout book. */
export const EXTH_FIXED_LAYOUT = 122
/** The number of resource records: images, fonts and the like. */
export const EXTH_RESOURCE_COUNT = 125
/** The cover, as an index among the resource records. */
export const EXTH_COVER_OFFSET = 201
export const EXTH_UPDATED_TITLE = 503
export const EXTH_LANGUAGE = 524
/** `rtl` or `ltr`. */
export const EXTH_PAGE_PROGRESSION_DIRECTION = 527

export const getExthStrings = (header: MobiHeader, type: number): string[] => {
  const decoder = new TextDecoder(header.encoding)

  return (header.exth.get(type) ?? []).map((data) => decoder.decode(data))
}

export const getExthNumber = (
  header: MobiHeader,
  type: number,
): number | undefined => {
  const data = header.exth.get(type)?.[0]

  return data?.length === 4 ? createCheckedByteView(data).uint32(0) : undefined
}

/**
 * The index of the cover among the resource records, counted from 1 as a
 * `recindex`, or `undefined` when the book names no cover.
 */
export const getCoverResourceIndex = (header: MobiHeader) => {
  const coverOffset = getExthNumber(header, EXTH_COVER_OFFSET)

  return coverOffset === undefined || coverOffset === NO_RECORD
    ? undefined
    : coverOffset + 1
}

/**
 * What a KF8 edition declares of its layout: `true` for a fixed layout,
 * `false` for a reflowable one, `undefined` when it does not say.
 */
export const getDeclaredFixedLayout = (header: MobiHeader) => {
  const [fixedLayout] = getExthStrings(header, EXTH_FIXED_LAYOUT)

  return fixedLayout === undefined ? undefined : fixedLayout === "true"
}

/** The page progression direction that the book declares, if any. */
export const getPageProgressionDirection = (header: MobiHeader) => {
  const direction = getExthStrings(header, EXTH_PAGE_PROGRESSION_DIRECTION)[0]

  return direction === "rtl" || direction === "ltr" ? direction : undefined
}
