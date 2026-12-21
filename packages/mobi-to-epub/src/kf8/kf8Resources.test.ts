import { describe, expect, it, vi } from "vitest"
import { concatBytes } from "../container/bytes.ts"
import type { PalmDatabase } from "../container/palmDatabase.ts"
import { readKf8Resources } from "./kf8Resources.ts"

const encode = (text: string) => new TextEncoder().encode(text)

const PNG = Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0)
const JPEG = Uint8Array.of(0xff, 0xd8, 0xff, 0xe0, 0)

/** A FONT record that holds a WOFF2 font as is: no compression, no key. */
const createWoff2FontRecord = () => {
  const header = new Uint8Array(24)
  const view = new DataView(header.buffer)

  header.set(encode("FONT"))
  view.setUint32(4, 8)
  view.setUint32(12, 24)

  return concatBytes([header, encode("wOF2font")])
}

/**
 * A FONT record that holds an OpenType font compressed with zlib, whose
 * checksum, in the last byte, is wrong: its start inflates, the whole font
 * does not.
 */
const createBrokenCompressedFontRecord = async () => {
  // Bytes that do not compress well, so that the start of the record holds
  // the start of the font only.
  let seed = 7
  const font = Uint8Array.from({ length: 5000 }, () => {
    seed = (seed * 1103515245 + 12345) % 0x80000000

    return seed >> 16
  })

  font.set(encode("OTTO"))

  const compressed = new Uint8Array(
    await new Response(
      new Blob([font]).stream().pipeThrough(new CompressionStream("deflate")),
    ).arrayBuffer(),
  )
  const header = new Uint8Array(24)
  const view = new DataView(header.buffer)

  compressed[compressed.length - 1] = (compressed.at(-1) ?? 0) ^ 0xff
  header.set(encode("FONT"))
  view.setUint32(4, font.length)
  view.setUint32(8, 0b1)
  view.setUint32(12, 24)

  return concatBytes([header, compressed])
}

/** A database whose record 0 holds the headers, then `resourceRecords`. */
const createDatabase = (resourceRecords: Uint8Array[]) => {
  const records = [new Uint8Array(), ...resourceRecords]
  const readRecordStart = vi.fn(async (index: number, length: number) =>
    (records[index] ?? new Uint8Array()).subarray(0, length),
  )
  const database: PalmDatabase = {
    modificationTime: 0,
    recordCount: records.length,
    readRecord: async (index) => records[index] ?? new Uint8Array(),
    readRecordStart,
  }

  return { database, readRecordStart }
}

const RECORDS = [
  PNG,
  encode("RESC0000"),
  createWoff2FontRecord(),
  JPEG,
  // A FONT record too short to hold its header.
  encode("FONT?"),
  encode("BOUNDARY"),
  PNG,
]

describe("readKf8Resources", () => {
  it("finds the images and fonts up to the first record after the resources", async () => {
    const { database, readRecordStart } = createDatabase(RECORDS)
    const resources = await readKf8Resources(database, {
      first: 1,
      count: undefined,
    })

    expect(
      resources.map(({ kind, resourceIndex, mediaType }) => ({
        kind,
        resourceIndex,
        mediaType,
      })),
    ).toEqual([
      { kind: "image", resourceIndex: 1, mediaType: "image/png" },
      { kind: "font", resourceIndex: 3, mediaType: "font/woff2" },
      { kind: "image", resourceIndex: 4, mediaType: "image/jpeg" },
    ])
    expect(await resources[1]?.read()).toEqual(encode("wOF2font"))
    // Record 7, after the BOUNDARY record, is not read.
    expect(readRecordStart.mock.calls.map(([index]) => index)).not.toContain(7)
  })

  it("reads as many resource records as the book counts", async () => {
    const { database, readRecordStart } = createDatabase(RECORDS)
    const resources = await readKf8Resources(database, { first: 1, count: 2 })

    expect(resources.map(({ resourceIndex }) => resourceIndex)).toEqual([1])
    expect(readRecordStart.mock.calls.map(([index]) => index)).toEqual([1, 2])
  })

  it("gives an empty file for a font that breaks after its start", async () => {
    const { database } = createDatabase([
      await createBrokenCompressedFontRecord(),
    ])
    const [font] = await readKf8Resources(database, { first: 1, count: 1 })

    expect(font).toMatchObject({ kind: "font", mediaType: "font/otf" })
    expect(await font?.read()).toEqual(new Uint8Array())
  })
})
