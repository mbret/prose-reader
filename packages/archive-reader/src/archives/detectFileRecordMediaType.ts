import { detectMimeTypeFromName, parseContentType } from "@prose-reader/shared"
import type { FileRecord } from "./types.ts"

/**
 * Best-effort media type of a file record: the archive's own encoding format
 * when known, else detected from the filename.
 */
export const detectFileRecordMediaType = (
  record: FileRecord,
): string | undefined =>
  parseContentType(record.encodingFormat ?? "") ||
  detectMimeTypeFromName(record.basename)
