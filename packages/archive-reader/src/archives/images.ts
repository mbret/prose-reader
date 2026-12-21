import { detectFileRecordMediaType } from "./detectFileRecordMediaType.ts"
import type { Archive, ArchiveRecord, FileRecord } from "./types.ts"
import { isFileRecord } from "./types.ts"

/**
 * Whether a record is an image resource — an `image/*` media type by encoding
 * format or filename (the image formats real CBZ/CBR/EPUB producers use).
 * Directories are never images.
 */
export const isImageRecord = (record: ArchiveRecord): boolean =>
  isFileRecord(record) &&
  detectFileRecordMediaType(record)?.startsWith("image/") === true

/**
 * Every image file record of the archive, in record order. The page listing
 * of a comic or image container, and the raster asset inventory of any book.
 */
export const getArchiveImageRecords = (archive: Archive): FileRecord[] =>
  archive.records.filter(isFileRecord).filter(isImageRecord)
