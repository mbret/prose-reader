import {
  type Archive,
  type FileRecord,
  isFileRecord,
} from "../../archives/types.ts"

/**
 * A file of the `META-INF` folder of the archive, which EPUB reserves for the
 * files that describe the container. Its path is matched ASCII
 * case-insensitively.
 */
export const getMetaInfRecord = (
  archive: Archive,
  filename: `container.xml` | `encryption.xml`,
): FileRecord | undefined =>
  archive.records
    .filter(isFileRecord)
    .find((record) => record.uri.toLowerCase() === `meta-inf/${filename}`)
