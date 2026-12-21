import {
  EXTH_ASIN,
  EXTH_CONTRIBUTOR,
  EXTH_CREATOR,
  EXTH_DESCRIPTION,
  EXTH_ISBN,
  EXTH_LANGUAGE,
  EXTH_PUBLISHER,
  EXTH_PUBLISHING_DATE,
  EXTH_RIGHTS,
  EXTH_SUBJECT,
  EXTH_UPDATED_TITLE,
  getExthStrings,
  getPageProgressionDirection,
  isFixedLayout,
  type MobiHeader,
} from "../container/mobiHeader.ts"
import type { EpubMetadata } from "./epubFiles.ts"

/** Seconds since 1970 to `YYYY-MM-DDThh:mm:ssZ`. */
const toW3cDateTime = (seconds: number) =>
  new Date(seconds * 1000).toISOString().replace(/\.\d{3}Z$/, "Z")

/**
 * The metadata of the package document, from the EXTH records. The file's
 * modification time, from its Palm database header, keeps `dcterms:modified`
 * the same each time the file is converted.
 */
export const epubMetadataFromMobiHeader = (
  header: MobiHeader,
  modificationTime: number,
): EpubMetadata => {
  const firstExthString = (type: number) => getExthStrings(header, type)[0]
  const isbn = firstExthString(EXTH_ISBN)
  const asin = firstExthString(EXTH_ASIN)

  return {
    identifier: isbn ? `urn:isbn:${isbn}` : asin || `mobi-uid:${header.uid}`,
    title: firstExthString(EXTH_UPDATED_TITLE) || header.fullName || "Untitled",
    language: firstExthString(EXTH_LANGUAGE) || "und",
    creators: getExthStrings(header, EXTH_CREATOR),
    contributors: getExthStrings(header, EXTH_CONTRIBUTOR),
    publisher: firstExthString(EXTH_PUBLISHER),
    description: firstExthString(EXTH_DESCRIPTION),
    subjects: getExthStrings(header, EXTH_SUBJECT),
    date: firstExthString(EXTH_PUBLISHING_DATE),
    rights: firstExthString(EXTH_RIGHTS),
    modified: toW3cDateTime(modificationTime),
    pageProgressionDirection: getPageProgressionDirection(header),
    renditionLayout: isFixedLayout(header) ? "pre-paginated" : undefined,
  }
}
