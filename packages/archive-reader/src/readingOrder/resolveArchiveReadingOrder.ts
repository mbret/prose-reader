import {
  isMediaContentMimeType,
  sortByTitleComparator,
} from "@prose-reader/shared"
import { detectFileRecordMediaType } from "../archives/detectFileRecordMediaType.ts"
import { isImageRecord } from "../archives/images.ts"
import type {
  Archive,
  ArchiveStructure,
  FileRecord,
} from "../archives/types.ts"
import { getArchiveFileRecordByUri, isFileRecord } from "../archives/types.ts"
import { APPLE_IBOOKS_DISPLAY_OPTIONS_FILENAME } from "../metadata/apple/parse.ts"
import { COMIC_INFO_FILENAME } from "../metadata/comicInfo/parse.ts"
import { KOBO_DISPLAY_OPTIONS_FILENAME } from "../metadata/kobo/parse.ts"
import type { ArchiveOpfParsed } from "../metadata/opf/readArchiveOpf.ts"
import { readArchiveOpf } from "../metadata/opf/readArchiveOpf.ts"
import { omitUndefined } from "../utils/omitUndefined.ts"
import { toContainerHref, toContainerUri } from "../utils/toContainerUri.ts"

/**
 * One resource of the publication's default reading sequence, in the
 * container's coordinate space: `uri` addresses the archive record (no
 * serving base baked in — consumers rebase into their own space), except
 * for remote resources authored as absolute http(s) URLs, which pass
 * through as-is.
 */
export type ArchiveReadingOrderItem = {
  readonly uri: string
  /**
   * The reference the package document makes to the resource, rebased onto
   * the container and still escaped, to join onto a base URL: the book's own
   * navigation and links reference it the same way. Absent without a package
   * document, where the record's `uri` is all there is.
   */
  readonly containerHref?: string
  /** OPF manifest item id, when the container has a package document. */
  readonly id?: string
  readonly mediaType?: string
  /** The `size` of the archive record, when known. */
  readonly size?: number
  /**
   * Resolved per-item layout: the itemref override when authored, else the
   * package-level `rendition:layout`, else (non-EPUB) `pre-paginated` for
   * discrete media (images, audio, video). Container sidecars (Apple/Kobo
   * display options) deliberately do not contribute here — they only inform
   * the publication-level layout in the resolved metadata.
   */
  readonly renditionLayout?: "reflowable" | "pre-paginated"
  readonly renditionFlow?:
    | "scrolled-continuous"
    | "scrolled-doc"
    | "paginated"
    | "auto"
  readonly pageSpreadLeft?: true
  readonly pageSpreadRight?: true
  /**
   * Share of the publication's total progression, in [0, 1], summing to ~1:
   * size-proportional for EPUBs (document length is a fair pagination
   * proxy), an equal split otherwise (an image's byte size says nothing
   * about its reading time).
   */
  readonly progressionWeight: number
}

const validatedPackageLayout = (
  raw: string | undefined,
): "reflowable" | "pre-paginated" | undefined => {
  const v = raw?.trim().toLowerCase()
  return v === "reflowable" || v === "pre-paginated" ? v : undefined
}

const readingOrderFromOpf = (
  archive: Archive,
  { opf, basePath }: ArchiveOpfParsed,
): ArchiveReadingOrderItem[] => {
  const packageLayout = validatedPackageLayout(opf.renditionLayoutMeta)

  const rows = opf.spineRows.map((row) => {
    const uri = toContainerUri(row.href, basePath)
    const record = getArchiveFileRecordByUri(archive, uri)

    return { row, uri, record }
  })

  const totalSize = rows.reduce(
    (total, { record }) => total + (record?.size ?? 0),
    0,
  )

  return rows.map(({ row, uri, record }) =>
    omitUndefined({
      uri,
      containerHref: toContainerHref(row.href, basePath),
      id: row.id,
      mediaType: row.mediaType ?? record?.encodingFormat,
      size: record?.size,
      renditionLayout: row.renditionLayout ?? packageLayout,
      renditionFlow: row.renditionFlow,
      pageSpreadLeft: row.pageSpreadLeft,
      pageSpreadRight: row.pageSpreadRight,
      progressionWeight:
        totalSize > 0
          ? (record?.size ?? 0) / totalSize
          : 1 / opf.spineRows.length,
    }),
  )
}

const comicInfoBasenameLower = COMIC_INFO_FILENAME.toLowerCase()
const appleDisplayOptionsBasenameLower =
  APPLE_IBOOKS_DISPLAY_OPTIONS_FILENAME.toLowerCase()

/**
 * Container sidecars describe the publication, they are not content: they
 * never belong to the reading order of a sidecar-driven archive (CBZ with
 * ComicInfo.xml, Kobo/Apple-flagged containers), and neither do OS litter
 * files such as `Thumbs.db`.
 */
const isSidecarOrLitterRecord = (record: FileRecord): boolean => {
  const basenameLower = record.basename.toLowerCase()

  return (
    basenameLower === comicInfoBasenameLower ||
    basenameLower === appleDisplayOptionsBasenameLower ||
    record.uri.endsWith(KOBO_DISPLAY_OPTIONS_FILENAME) ||
    basenameLower.endsWith(`.db`)
  )
}

const isAudioRecord = (record: FileRecord): boolean =>
  detectFileRecordMediaType(record)?.startsWith("audio/") === true

/**
 * Splits the files of an archive, sidecars and OS litter excluded, into the
 * ones to read and the cover of an audiobook.
 *
 * People store an audiobook as its tracks with a `cover.jpg` or `folder.jpg`
 * next to them, so an archive of audio tracks and one image has that image as
 * its cover. With several images, or a file of another type, nothing tells a
 * cover from a page, so every file is one to read. A package document is such
 * a file: an archive that holds one never gets its cover from here.
 */
export const splitContentRecords = (
  archive: Archive,
): {
  readingOrderRecords: FileRecord[]
  audiobookCoverRecord?: FileRecord
} => {
  const contentRecords = archive.records
    .filter(isFileRecord)
    .filter((record) => !isSidecarOrLitterRecord(record))
  const audioRecords = contentRecords.filter(isAudioRecord)
  const imageRecords = contentRecords.filter(isImageRecord)

  const isAudiobookWithOneImage =
    audioRecords.length > 0 &&
    imageRecords.length === 1 &&
    contentRecords.length === audioRecords.length + imageRecords.length

  return isAudiobookWithOneImage
    ? {
        readingOrderRecords: audioRecords,
        audiobookCoverRecord: imageRecords[0],
      }
    : { readingOrderRecords: contentRecords }
}

/**
 * The layout of a record no package document describes: an image, an audio or
 * a video is a page of its own.
 */
const inferRecordLayout = (mediaType: string | undefined) =>
  mediaType !== undefined && isMediaContentMimeType(mediaType)
    ? ("pre-paginated" as const)
    : undefined

const readingOrderFromStructure = (
  archive: Archive,
  structure: ArchiveStructure,
): ArchiveReadingOrderItem[] =>
  structure.readingOrder.map(({ uri, id }) => {
    const record = getArchiveFileRecordByUri(archive, uri)
    const mediaType = record && detectFileRecordMediaType(record)

    return omitUndefined({
      uri,
      id,
      mediaType,
      size: record?.size,
      renditionLayout:
        structure.renditionLayout ?? inferRecordLayout(mediaType),
      renditionFlow: structure.renditionFlow,
      progressionWeight: 1 / structure.readingOrder.length,
    })
  })

const readingOrderFromRecords = (
  archive: Archive,
): ArchiveReadingOrderItem[] => {
  // a container holds its files in whatever order the tool that wrote it
  // chose: pages read in the natural order of their paths, page2 before page10
  const files = splitContentRecords(archive).readingOrderRecords.sort((a, b) =>
    sortByTitleComparator(a.uri, b.uri),
  )

  return files.map((record) => {
    const mediaType = detectFileRecordMediaType(record)

    return omitUndefined({
      uri: record.uri,
      mediaType,
      size: record.size,
      renditionLayout: inferRecordLayout(mediaType),
      progressionWeight: 1 / files.length,
    })
  })
}

/**
 * Resolves the publication's default reading sequence from the container:
 * the reading order its creator gives in `archive.structure`, else the OPF
 * spine when a package document exists, else the archive's files in the
 * natural order of their paths (`page2` before `page10`), without sidecars, OS
 * litter and the only image of an archive of audio tracks, which is its cover.
 * Costs one OPF read at most — pass `opf` (an already parsed `readArchiveOpf`
 * result) to skip the internal lookup, e.g. alongside `resolveArchiveToc`.
 */
export const resolveArchiveReadingOrder = async (
  archive: Archive,
  { opf }: { opf?: ArchiveOpfParsed } = {},
): Promise<ArchiveReadingOrderItem[]> => {
  if (archive.structure) {
    return readingOrderFromStructure(archive, archive.structure)
  }

  // A malformed package document is treated as no package document: the
  // reading order always degrades to the archive's file listing rather than
  // throwing (books in the wild are dirty). `resolveArchive` reads and
  // reports the OPF once, then threads it here — passing `undefined` when
  // that read failed — so this fallback read must swallow the same parse
  // error too, otherwise it would re-surface and escape the lenient resolve.
  const archiveOpf =
    opf ?? (await readArchiveOpf(archive).catch(() => undefined))

  if (archiveOpf) return readingOrderFromOpf(archive, archiveOpf)

  return readingOrderFromRecords(archive)
}
