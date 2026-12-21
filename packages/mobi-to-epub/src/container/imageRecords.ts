import type { MobiEdition } from "./openMobiContainer.ts"

type ImageRecord = {
  /** Counted from the record of the edition's headers. */
  record: number
  mediaType: string
  extension: string
}

const SIGNATURES: { bytes: number[]; mediaType: string; extension: string }[] =
  [
    { bytes: [0xff, 0xd8, 0xff], mediaType: "image/jpeg", extension: "jpg" },
    {
      bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
      mediaType: "image/png",
      extension: "png",
    },
    {
      bytes: [0x47, 0x49, 0x46, 0x38],
      mediaType: "image/gif",
      extension: "gif",
    },
    { bytes: [0x42, 0x4d], mediaType: "image/bmp", extension: "bmp" },
  ]
const LONGEST_SIGNATURE_LENGTH = 8

/**
 * Finds the image record of each resource index, read from the first bytes
 * of the record. Index 1 is the edition's first resource record, as in a
 * `recindex`. An index with no image record is left out.
 */
export const readImageRecords = async (
  edition: Pick<MobiEdition, "header" | "recordCount" | "readRecordStart">,
  resourceIndices: Iterable<number>,
) => {
  const foundImageRecords = await Promise.all(
    [...new Set(resourceIndices)]
      .sort((a, b) => a - b)
      .map(async (index) => {
        const record = edition.header.firstResourceRecord + index - 1

        if (index < 1 || record >= edition.recordCount) return undefined

        const start = await edition.readRecordStart(
          record,
          LONGEST_SIGNATURE_LENGTH,
        )
        const signature = SIGNATURES.find(({ bytes }) =>
          bytes.every((byte, position) => start[position] === byte),
        )

        return signature && { index, record, ...signature }
      }),
  )
  const imageRecords = new Map<number, ImageRecord>()

  for (const found of foundImageRecords) {
    if (found) {
      imageRecords.set(found.index, {
        record: found.record,
        mediaType: found.mediaType,
        extension: found.extension,
      })
    }
  }

  return imageRecords
}
