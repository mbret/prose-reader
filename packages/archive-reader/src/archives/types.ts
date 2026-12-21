import type { ArchiveReadingOrderItem } from "../readingOrder/resolveArchiveReadingOrder.ts"
import type { ArchiveTocItem } from "../toc/types.ts"

export type FileRecord = {
  dir: false
  basename: string
  uri: string
  /**
   * Uncompressed byte length of the record, or `0` when unknown. A record
   * that is converted when it is read, such as a chapter of a MOBI book,
   * gives an estimate: the reading order weighs its documents by it.
   */
  size: number
  // @see https://developer.mozilla.org/en-US/docs/Web/HTTP/Basics_of_HTTP/MIME_types
  encodingFormat?: string
  blob: () => Promise<Blob>
  arrayBuffer: () => Promise<ArrayBuffer>
}

export type DirectoryRecord = {
  dir: true
  basename: string
  uri: string
}

export type ArchiveRecord = FileRecord | DirectoryRecord

/**
 * What the creator of an archive knows about the book that its records cannot
 * tell, such as the order of a list of urls or the outline of a PDF.
 * `resolveArchive` takes it over what it would read from a package
 * document or guess from the records.
 */
export type ArchiveStructure = {
  /**
   * The content records of the book, in reading order. `id` names the item
   * in the manifest of the book, and in the cfis of its positions, so it has
   * to stay the same from one opening to the next.
   */
  readingOrder: ReadonlyArray<{ uri: string; id: string }>
  /** The layout of every item of the reading order. */
  renditionLayout?: `reflowable` | `pre-paginated`
  /** The flow of every item of the reading order. */
  renditionFlow?: NonNullable<ArchiveReadingOrderItem["renditionFlow"]>
  readingDirection?: `ltr` | `rtl`
  toc?: ArchiveTocItem[]
}

export type Archive = {
  /**
   * Container-level filename when known (e.g. the originating `.cbz`/`.epub`
   * file name). Absent for synthetic archives that have no real source file
   * (URL lists, raw array buffers). Consumers use it as a detection signal, so
   * it must never be fabricated.
   */
  filename?: string
  /**
   * Archive-level media type when known (e.g. `application/vnd.comicbook+zip`
   * for a CBZ). This is the mime type of the container itself, not of any
   * individual record; record-level mime types live on {@link FileRecord}.
   */
  encodingFormat?: string
  records: ArchiveRecord[]
  structure?: ArchiveStructure
  /**
   * `uri` → record index built once at construction (see `createArchive`).
   * Resource resolution is a per-fetched-file hot path, so prefer this (or
   * {@link getArchiveFileRecordByUri}) over scanning {@link Archive.records}.
   */
  recordsByUri: ReadonlyMap<string, ArchiveRecord>
  close: () => Promise<void>
}

export const isFileRecord = (record: ArchiveRecord): record is FileRecord =>
  !record.dir

export const isDirectoryRecord = (
  record: ArchiveRecord,
): record is DirectoryRecord => record.dir

export const getArchiveFileRecordByUri = (
  archive: Pick<Archive, "recordsByUri">,
  uri: string,
): FileRecord | undefined => {
  const record = archive.recordsByUri.get(uri)

  return record && isFileRecord(record) ? record : undefined
}
