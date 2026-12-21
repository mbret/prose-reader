import { describe, expect, it, vi } from "vitest"
import { concatBytes } from "../container/bytes.ts"
import { createKf8TextReader } from "./kf8Text.ts"

/** Text records of these lengths, each filled with its own index. */
const createEdition = (recordLengths: number[], textRecordSize = 8) => {
  const records = recordLengths.map((length, index) =>
    new Uint8Array(length).fill(index),
  )

  return {
    text: concatBytes(records),
    edition: {
      header: {
        textLength: recordLengths.reduce((total, length) => total + length, 0),
        textRecordCount: records.length,
        textRecordSize,
      },
      readTextRecord: vi.fn(async (index: number) => {
        const record = records[index]

        if (!record) throw new Error(`No text record ${index}`)

        return record
      }),
    },
  }
}

describe("createKf8TextReader", () => {
  it("reads a range from the records that hold it alone", async () => {
    const { text, edition } = createEdition([8, 8, 8, 3])
    const readText = createKf8TextReader(edition)

    expect(await readText(10, 20)).toEqual(text.subarray(10, 20))
    expect(await readText(0, 4)).toEqual(text.subarray(0, 4))
    // The last record once, to check the record size, then the reads.
    expect(edition.readTextRecord.mock.calls.flat()).toEqual([3, 1, 2, 0])
  })

  it("measures every record once when a record is shorter than the record size", async () => {
    // Record 1 holds 6 bytes, not 8: from there, the assumed starts are wrong.
    const { text, edition } = createEdition([8, 6, 8, 5])
    const readText = createKf8TextReader(edition)

    // The range is in record 2, after the short record, which it does not read.
    expect(await readText(17, 21)).toEqual(text.subarray(17, 21))
    expect(await readText(20, 27)).toEqual(text.subarray(20, 27))
    // The last record to check, 0 to 3 to measure, then the reads.
    expect(edition.readTextRecord.mock.calls.flat()).toEqual([
      3, 0, 1, 2, 3, 2, 2, 3,
    ])
  })

  it("checks the record size again after a read that failed", async () => {
    const { text, edition } = createEdition([8, 8, 8, 3])
    const readText = createKf8TextReader(edition)

    edition.readTextRecord.mockRejectedValueOnce(new Error("read failed"))

    await expect(readText(0, 4)).rejects.toThrow("read failed")
    expect(await readText(0, 4)).toEqual(text.subarray(0, 4))
  })

  it("measures the records when their count and size cannot give the text length", async () => {
    const { text, edition } = createEdition([8, 8, 8, 3], 4)
    const readText = createKf8TextReader(edition)

    expect(await readText(0, 27)).toEqual(text)
  })
})
