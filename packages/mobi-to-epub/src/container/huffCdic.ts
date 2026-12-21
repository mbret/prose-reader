import { MobiError } from "../MobiError.ts"
import {
  bytesToBinaryString,
  concatBytes,
  createCheckedByteView,
} from "./bytes.ts"

/** A phrase can itself be compressed: it is expanded the first time it is used. */
type Phrase = {
  data: Uint8Array
  state: "compressed" | "expanding" | "expanded"
}

/** Reads the 32 bits that start at `bitOffset`, past the end as zeros. */
const read32Bits = (data: Uint8Array, bitOffset: number) => {
  const byteOffset = bitOffset >>> 3
  let value = 0

  for (let index = 0; index < 5; index++) {
    value = value * 256 + (data[byteOffset + index] ?? 0)
  }

  // 40 bits do not fit a 32 bits integer: stay in floating point.
  return Math.floor(value / 2 ** (8 - (bitOffset & 7))) % 2 ** 32
}

const readCodeTables = (huff: Uint8Array) => {
  if (bytesToBinaryString(huff.subarray(0, 4)) !== "HUFF") {
    throw new MobiError("corrupt", "The HUFF record is missing")
  }

  const view = createCheckedByteView(huff)
  const byPrefixOffset = view.uint32(8)
  const byLengthOffset = view.uint32(12)
  /** Indexed by the first 8 bits of a code. */
  const codesByPrefix = Array.from({ length: 256 }, (_, prefix) => {
    const entry = view.uint32(byPrefixOffset + prefix * 4)

    return {
      isLengthKnown: (entry & 0x80) !== 0,
      codeLength: entry & 0x1f,
      maxCode: entry >>> 8,
    }
  })
  /** Indexed by code length, from 1 to 32. */
  const codesByLength = Array.from({ length: 33 }, (_, codeLength) => {
    const offset = byLengthOffset + (codeLength - 1) * 8

    return codeLength === 0
      ? { minCode: 0, maxCode: 0 }
      : { minCode: view.uint32(offset), maxCode: view.uint32(offset + 4) }
  })

  return { codesByPrefix, codesByLength }
}

const readPhrases = (cdicRecords: readonly Uint8Array[]) => {
  const phrases: Phrase[] = []

  for (const cdic of cdicRecords) {
    if (bytesToBinaryString(cdic.subarray(0, 4)) !== "CDIC") {
      throw new MobiError("corrupt", "A CDIC record is missing")
    }

    const view = createCheckedByteView(cdic)
    const headerLength = view.uint32(4)
    const phraseCount = view.uint32(8)
    const codeLength = view.uint32(12)
    const phraseCountInRecord = Math.min(
      2 ** codeLength,
      phraseCount - phrases.length,
    )

    for (let index = 0; index < phraseCountInRecord; index++) {
      const offset = headerLength + view.uint16(headerLength + index * 2)
      const lengthAndFlag = view.uint16(offset)

      phrases.push({
        data: view.bytes(offset + 2, offset + 2 + (lengthAndFlag & 0x7fff)),
        state: lengthAndFlag & 0x8000 ? "expanded" : "compressed",
      })
    }
  }

  return phrases
}

/**
 * HUFF/CDIC: the Huffman compression of the text of Kindle store books and of
 * Mobipocket Creator output. The HUFF record holds the code tables, the CDIC
 * records after it the dictionary of phrases.
 *
 * @see https://wiki.mobileread.com/wiki/MOBI#HUFF
 */
export const createHuffCdicDecompressor = (
  huff: Uint8Array,
  cdicRecords: readonly Uint8Array[],
) => {
  const { codesByPrefix, codesByLength } = readCodeTables(huff)
  const phrases = readPhrases(cdicRecords)

  const decompress = (data: Uint8Array): Uint8Array => {
    const chunks: Uint8Array[] = []
    const bitLength = data.length * 8

    for (let bitOffset = 0; bitOffset < bitLength; ) {
      const bits = read32Bits(data, bitOffset)
      const byPrefix = codesByPrefix[bits >>> 24]

      if (!byPrefix) break

      let { codeLength, maxCode } = byPrefix

      if (!byPrefix.isLengthKnown) {
        while (
          codeLength < 32 &&
          bits >>> (32 - codeLength) < (codesByLength[codeLength]?.minCode ?? 0)
        ) {
          codeLength++
        }
        maxCode = codesByLength[codeLength]?.maxCode ?? 0
      }

      if (codeLength === 0) {
        throw new MobiError("corrupt", "A HUFF code has no length")
      }

      bitOffset += codeLength

      if (bitOffset > bitLength) break

      const phrase = phrases[maxCode - (bits >>> (32 - codeLength))]

      if (!phrase) {
        throw new MobiError("corrupt", "A HUFF code has no phrase")
      }

      if (phrase.state === "expanding") {
        throw new MobiError("corrupt", "A HUFF phrase contains itself")
      }

      if (phrase.state === "compressed") {
        phrase.state = "expanding"
        phrase.data = decompress(phrase.data)
        phrase.state = "expanded"
      }

      chunks.push(phrase.data)
    }

    return concatBytes(chunks)
  }

  return decompress
}
