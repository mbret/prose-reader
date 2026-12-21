import { concatBytes, createCheckedByteView } from "../container/bytes.ts"
import { MobiError } from "../MobiError.ts"

/**
 * A FONT record holds an embedded font, compressed with zlib and its start
 * obfuscated with a XOR key. The header is 24 bytes: the magic `FONT`, the
 * font's length, the flags, where the data starts, then the length and start
 * of the key.
 */
const FONT_RECORD_HEADER_LENGTH = 24

const FLAG_ZLIB = 0b1
const FLAG_XOR = 0b10

/**
 * How many bytes of the data the XOR key covers. Calibre writes a 20-byte key
 * over 1040 bytes. foliate-js reads a 16-byte key over 1024 bytes, as Adobe's
 * EPUB font obfuscation does, and Calibre reads any key over 1040 bytes.
 */
const OBFUSCATED_LENGTH = 1040
const OBFUSCATED_LENGTH_WITH_16_BYTE_KEY = 1024

const FONT_TYPES: { magic: number[]; mediaType: string; extension: string }[] =
  [
    {
      magic: [0x4f, 0x54, 0x54, 0x4f],
      mediaType: "font/otf",
      extension: "otf",
    },
    {
      magic: [0x00, 0x01, 0x00, 0x00],
      mediaType: "font/ttf",
      extension: "ttf",
    },
    {
      magic: [0x74, 0x72, 0x75, 0x65],
      mediaType: "font/ttf",
      extension: "ttf",
    },
    {
      magic: [0x77, 0x4f, 0x46, 0x46],
      mediaType: "font/woff",
      extension: "woff",
    },
    {
      magic: [0x77, 0x4f, 0x46, 0x32],
      mediaType: "font/woff2",
      extension: "woff2",
    },
  ]
/** Most Kindle fonts are TrueType. */
const DEFAULT_FONT_TYPE = { mediaType: "font/ttf", extension: "ttf" }
const FONT_MAGIC_LENGTH = 4

/** Enough zlib input to inflate the first bytes of a font. */
const COMPRESSED_LENGTH_FOR_FONT_TYPE = 1024

const readFontRecordHeader = (record: Uint8Array) => {
  const view = createCheckedByteView(record)

  return {
    fontLength: view.uint32(4),
    flags: view.uint32(8),
    dataStart: view.uint32(12),
    keyLength: view.uint32(16),
    keyStart: view.uint32(20),
  }
}

/**
 * A copy of the data of the font, without the XOR obfuscation over its first
 * `obfuscatedLength` bytes, still compressed.
 */
const readFontData = (record: Uint8Array, obfuscatedLength: number) => {
  const { flags, dataStart, keyLength, keyStart } = readFontRecordHeader(record)
  const view = createCheckedByteView(record)
  const data = view
    .bytes(Math.min(dataStart, record.length), record.length)
    .slice()

  if (flags & FLAG_XOR && keyLength > 0) {
    const key = view.bytes(keyStart, keyStart + keyLength)

    for (
      let index = 0;
      index < Math.min(data.length, obfuscatedLength);
      index++
    ) {
      data[index] = (data[index] ?? 0) ^ (key[index % keyLength] ?? 0)
    }
  }

  return { data, isCompressed: (flags & FLAG_ZLIB) !== 0 }
}

/**
 * Inflates zlib data with the platform's `DecompressionStream`, up to about
 * `maxLength` bytes. At an error, such as input that is cut, it returns what
 * was inflated before. `isComplete` tells whether the data ended before
 * `maxLength` bytes, without an error.
 */
const inflateUpTo = async (
  compressed: Uint8Array<ArrayBuffer>,
  maxLength: number,
) => {
  const reader = new ReadableStream<BufferSource>({
    start: (controller) => {
      controller.enqueue(compressed)
      controller.close()
    },
  })
    .pipeThrough(new DecompressionStream("deflate"))
    .getReader()
  const chunks: Uint8Array[] = []
  let length = 0
  let isComplete = false

  try {
    while (length < maxLength) {
      const { done, value } = await reader.read()

      if (done) {
        isComplete = true
        break
      }

      chunks.push(value)
      length += value.length
    }
  } catch {
    // The bytes inflated before the error are returned.
  } finally {
    reader.cancel().catch(() => {})
  }

  return { bytes: concatBytes(chunks), isComplete }
}

/**
 * The font of a FONT record, as the bytes of a font file. A compressed font
 * must inflate to the length that its header gives. With a 16-byte key, the
 * XOR obfuscation covers 1024 or 1040 bytes: the decoder tries both.
 */
export const decodeFontRecord = async (record: Uint8Array) => {
  const { fontLength, keyLength } = readFontRecordHeader(record)
  const obfuscatedLengths =
    keyLength === 16
      ? [OBFUSCATED_LENGTH_WITH_16_BYTE_KEY, OBFUSCATED_LENGTH]
      : [OBFUSCATED_LENGTH]

  for (const obfuscatedLength of obfuscatedLengths) {
    const { data, isCompressed } = readFontData(record, obfuscatedLength)

    if (!isCompressed) return data

    const { bytes, isComplete } = await inflateUpTo(data, fontLength + 1)

    if (isComplete && bytes.length === fontLength) return bytes
  }

  throw new MobiError(
    "corrupt",
    `A font does not inflate to its length, ${fontLength} bytes`,
  )
}

/**
 * The type of the font of a FONT record, from the start of the record that
 * `readRecordStart` reads. `undefined` when the font cannot be read: its
 * header is cut, its start does not inflate, or the platform has no
 * `DecompressionStream` for a compressed font.
 */
export const readFontType = async (
  readRecordStart: (length: number) => Promise<Uint8Array>,
) => {
  try {
    const { dataStart, keyLength, keyStart } = readFontRecordHeader(
      await readRecordStart(FONT_RECORD_HEADER_LENGTH),
    )
    // The first bytes are the same whatever the XOR covers.
    const { data, isCompressed } = readFontData(
      await readRecordStart(
        Math.max(dataStart, keyStart + keyLength) +
          COMPRESSED_LENGTH_FOR_FONT_TYPE,
      ),
      OBFUSCATED_LENGTH,
    )

    if (isCompressed && typeof DecompressionStream === "undefined") {
      return undefined
    }

    const fontStart = isCompressed
      ? (await inflateUpTo(data, FONT_MAGIC_LENGTH)).bytes
      : data

    if (fontStart.length < FONT_MAGIC_LENGTH) return undefined

    const { mediaType, extension } =
      FONT_TYPES.find(({ magic }) =>
        magic.every((byte, position) => fontStart[position] === byte),
      ) ?? DEFAULT_FONT_TYPE

    return { mediaType, extension }
  } catch (error) {
    if (error instanceof MobiError && error.reason === "corrupt") {
      return undefined
    }

    throw error
  }
}
