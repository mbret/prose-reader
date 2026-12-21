import { afterEach, describe, expect, it, vi } from "vitest"
import { concatBytes } from "../container/bytes.ts"
import { decodeFontRecord, readFontType } from "./fontRecords.ts"

const FONT_RECORD_HEADER_LENGTH = 24

/** A font file: its magic, then bytes that do not compress well. */
const createFont = (magic: string, length: number) => {
  const font = new Uint8Array(length)
  let seed = 7

  for (let index = 0; index < length; index++) {
    seed = (seed * 1103515245 + 12345) % 0x80000000
    font[index] = seed >> 16
  }

  font.set(new TextEncoder().encode(magic))

  return font
}

const deflate = async (data: Uint8Array<ArrayBuffer>) =>
  new Uint8Array(
    await new Response(
      new Blob([data]).stream().pipeThrough(new CompressionStream("deflate")),
    ).arrayBuffer(),
  )

/**
 * A FONT record as Kindle writes it: the key after the header, then the data,
 * its first `obfuscatedLength` bytes XORed with the key. The header gives
 * `fontLength`, the length of the font by default.
 */
const createFontRecord = async (
  font: Uint8Array<ArrayBuffer>,
  {
    compress,
    key,
    obfuscatedLength = 1040,
    fontLength = font.length,
  }: {
    compress: boolean
    key?: Uint8Array
    obfuscatedLength?: number
    fontLength?: number
  },
) => {
  const data = compress ? await deflate(font) : font.slice()
  const keyLength = key?.length ?? 0

  if (key) {
    for (
      let index = 0;
      index < Math.min(data.length, obfuscatedLength);
      index++
    ) {
      data[index] = (data[index] ?? 0) ^ (key[index % keyLength] ?? 0)
    }
  }

  const header = new Uint8Array(FONT_RECORD_HEADER_LENGTH)
  const view = new DataView(header.buffer)

  header.set(new TextEncoder().encode("FONT"))
  view.setUint32(4, fontLength)
  view.setUint32(8, (compress ? 0b1 : 0) | (key ? 0b10 : 0))
  view.setUint32(12, FONT_RECORD_HEADER_LENGTH + keyLength)
  view.setUint32(16, keyLength)
  view.setUint32(20, FONT_RECORD_HEADER_LENGTH)

  return concatBytes([header, key ?? new Uint8Array(), data])
}

const KEY_16 = Uint8Array.from({ length: 16 }, (_, index) => index * 17 + 3)
const KEY_5 = Uint8Array.of(0x21, 0x52, 0x83, 0xb4, 0xe5)

/** Reads the type of the font of a record, from the start of the record only. */
const readFontTypeOfRecord = (record: Uint8Array) =>
  readFontType(async (length) => record.slice(0, length))

describe("FONT records", () => {
  it.each([
    {
      key: KEY_16,
      obfuscatedLength: 1024,
      description: "a 16 bytes key, over 1024 bytes",
    },
    {
      key: KEY_16,
      obfuscatedLength: 1040,
      description: "a 16 bytes key, over 1040 bytes",
    },
    {
      key: KEY_5,
      obfuscatedLength: 1040,
      description: "another key, over 1040 bytes",
    },
  ])(
    "decodes a compressed font obfuscated with $description",
    async ({ key, obfuscatedLength }) => {
      const font = createFont("OTTO", 5000)
      const record = await createFontRecord(font, {
        compress: true,
        key,
        obfuscatedLength,
      })

      expect(await decodeFontRecord(record)).toEqual(font)
      expect(await readFontTypeOfRecord(record)).toEqual({
        mediaType: "font/otf",
        extension: "otf",
      })
    },
  )

  it.each([
    ["wOF2", "font/woff2", "woff2"],
    ["wOFF", "font/woff", "woff"],
    ["true", "font/ttf", "ttf"],
    ["\u0000\u0001\u0000\u0000", "font/ttf", "ttf"],
    ["????", "font/ttf", "ttf"],
  ])(
    "reads the type of a %j font that is stored as is",
    async (magic, mediaType, extension) => {
      const font = createFont(magic, 64)
      const record = await createFontRecord(font, { compress: false })

      expect(await decodeFontRecord(record)).toEqual(font)
      expect(await readFontTypeOfRecord(record)).toEqual({
        mediaType,
        extension,
      })
    },
  )

  describe("a compressed font whose data does not inflate", () => {
    const createBrokenFontRecord = async () => {
      const record = await createFontRecord(createFont("OTTO", 64), {
        compress: false,
      })

      // Marks the data as compressed.
      new DataView(record.buffer).setUint32(8, 0b1)

      return record
    }

    it("has no type", async () => {
      expect(await readFontTypeOfRecord(await createBrokenFontRecord())).toBe(
        undefined,
      )
    })

    it("does not decode", async () => {
      await expect(
        decodeFontRecord(await createBrokenFontRecord()),
      ).rejects.toMatchObject({ reason: "corrupt" })
    })
  })

  it.each([
    ["shorter", 4999],
    ["longer", 5001],
  ])(
    "does not decode a font that inflates to a length %s than its header gives",
    async (_, fontLength) => {
      const record = await createFontRecord(createFont("OTTO", 5000), {
        compress: true,
        fontLength,
      })

      await expect(decodeFontRecord(record)).rejects.toMatchObject({
        reason: "corrupt",
      })
    },
  )

  it("has no type when its header is cut", async () => {
    const record = await createFontRecord(createFont("OTTO", 64), {
      compress: false,
    })

    expect(await readFontTypeOfRecord(record.subarray(0, 12))).toBe(undefined)
  })

  describe("without DecompressionStream", () => {
    afterEach(() => {
      vi.unstubAllGlobals()
    })

    it("has no type for a compressed font", async () => {
      const record = await createFontRecord(createFont("OTTO", 5000), {
        compress: true,
      })

      vi.stubGlobal("DecompressionStream", undefined)

      expect(await readFontTypeOfRecord(record)).toBe(undefined)
    })

    it("reads the type of a font stored as is", async () => {
      const record = await createFontRecord(createFont("OTTO", 64), {
        compress: false,
      })

      vi.stubGlobal("DecompressionStream", undefined)

      expect(await readFontTypeOfRecord(record)).toEqual({
        mediaType: "font/otf",
        extension: "otf",
      })
    })
  })
})
