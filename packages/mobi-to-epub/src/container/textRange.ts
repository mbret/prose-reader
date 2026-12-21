import { concatBytes } from "./bytes.ts"
import type { MobiEdition } from "./openMobiContainer.ts"

/**
 * Reads the decompressed text of an edition from `start` to `end`, from the
 * text records that hold it. `recordStarts` holds the offset in the text where
 * each text record starts, then the length of the text.
 */
export const readTextRange = async (
  edition: Pick<MobiEdition, "readTextRecord">,
  recordStarts: readonly number[],
  start: number,
  end: number,
) => {
  const recordIndices: number[] = []

  for (let index = 0; index + 1 < recordStarts.length; index++) {
    const recordStart = recordStarts[index] ?? 0
    const recordEnd = recordStarts[index + 1] ?? 0

    if (recordStart >= end) break

    if (recordEnd > start) recordIndices.push(index)
  }

  const firstRecordStart = recordStarts[recordIndices[0] ?? 0] ?? 0
  const text = concatBytes(
    await Promise.all(
      recordIndices.map((index) => edition.readTextRecord(index)),
    ),
  )

  return text.subarray(start - firstRecordStart, end - firstRecordStart)
}
