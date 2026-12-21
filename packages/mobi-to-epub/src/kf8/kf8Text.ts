import type { MobiHeader } from "../container/mobiHeader.ts"
import type { MobiEdition } from "../container/openMobiContainer.ts"
import { readTextRange } from "../container/textRange.ts"

/**
 * Reads ranges of the decompressed text of a KF8 edition without a pass over
 * the whole text. The writer cuts the text in records of `textRecordSize`
 * bytes, so record `n` starts at `n × textRecordSize`. The first read checks
 * this once, on the last record: it must hold the rest of the text. If it
 * does not, the reader measures every record once and reads from the
 * measured starts.
 */
export const createKf8TextReader = (
  edition: Pick<MobiEdition, "readTextRecord"> & {
    header: Pick<
      MobiHeader,
      "textLength" | "textRecordCount" | "textRecordSize"
    >
  },
) => {
  const { textLength, textRecordCount, textRecordSize } = edition.header
  const lastRecordStart = (textRecordCount - 1) * textRecordSize

  const measureRecordStarts = async () => {
    const recordStarts = [0]

    for (let index = 0; index < textRecordCount; index++) {
      const { length } = await edition.readTextRecord(index)

      recordStarts.push((recordStarts[index] ?? 0) + length)
    }

    return recordStarts
  }

  const findRecordStarts = async () => {
    if (
      textRecordCount > 0 &&
      textRecordSize > 0 &&
      lastRecordStart < textLength
    ) {
      const lastRecord = await edition.readTextRecord(textRecordCount - 1)

      if (lastRecord.length === textLength - lastRecordStart) {
        return [
          ...Array.from(
            { length: textRecordCount },
            (_, index) => index * textRecordSize,
          ),
          textLength,
        ]
      }
    }

    return measureRecordStarts()
  }

  let recordStarts: Promise<number[]> | undefined

  return async (start: number, end: number) => {
    recordStarts ??= findRecordStarts().catch((error: unknown) => {
      recordStarts = undefined

      throw error
    })

    return readTextRange(edition, await recordStarts, start, end)
  }
}
