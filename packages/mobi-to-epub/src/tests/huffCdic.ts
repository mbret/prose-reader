/**
 * HUFF/CDIC tables built by hand: Calibre writes PalmDOC only and no HUFF/CDIC
 * sample is free to ship. Codes that start with `11` are 2 bits long
 * and their length is known from the first byte. The others are 10 bits long
 * and found through the table by length.
 */
const TWO_BITS_MAX_CODE = 0b11
const TEN_BITS_MAX_CODE = 767

/** The code of phrase `index`: phrase = max code − code. */
const codeOf = (index: number) =>
  index === 0
    ? { value: TWO_BITS_MAX_CODE, length: 2 }
    : { value: TEN_BITS_MAX_CODE - index, length: 10 }

export const buildHuff = () => {
  const huff = new Uint8Array(24 + 256 * 4 + 32 * 8)
  const view = new DataView(huff.buffer)

  huff.set([0x48, 0x55, 0x46, 0x46]) // HUFF
  view.setUint32(4, 24)
  view.setUint32(8, 24)
  view.setUint32(12, 24 + 256 * 4)

  for (let prefix = 0; prefix < 256; prefix++) {
    view.setUint32(
      24 + prefix * 4,
      prefix >= 0b1100_0000
        ? (TWO_BITS_MAX_CODE << 8) | 0x80 | 2
        : // The length is not known: search from 9 bits, as in real tables,
          // where a length of 8 bits or less is always known.
          9,
    )
  }

  for (let codeLength = 1; codeLength <= 32; codeLength++) {
    const offset = 24 + 256 * 4 + (codeLength - 1) * 8
    const isTenBits = codeLength === 10

    // No code of this length reaches this minimum, so the search goes on to
    // the next length.
    view.setUint32(
      offset,
      isTenBits ? 0 : Math.min(2 ** codeLength, 0xffffffff),
    )
    view.setUint32(offset + 4, isTenBits ? TEN_BITS_MAX_CODE : 0)
  }

  return huff
}

export const buildCdic = (
  phrases: readonly { data: Uint8Array; isExpanded: boolean }[],
  phraseCount: number,
  codeLength: number,
) => {
  const headerLength = 16
  const entries = phrases.map(({ data, isExpanded }) => {
    const entry = new Uint8Array(2 + data.length)

    new DataView(entry.buffer).setUint16(
      0,
      data.length | (isExpanded ? 0x8000 : 0),
    )
    entry.set(data, 2)

    return entry
  })
  const offsetsLength = phrases.length * 2
  const cdic = new Uint8Array(
    headerLength +
      offsetsLength +
      entries.reduce((sum, e) => sum + e.length, 0),
  )
  const view = new DataView(cdic.buffer)

  cdic.set([0x43, 0x44, 0x49, 0x43]) // CDIC
  view.setUint32(4, headerLength)
  view.setUint32(8, phraseCount)
  view.setUint32(12, codeLength)

  let entryOffset = offsetsLength

  entries.forEach((entry, index) => {
    view.setUint16(headerLength + index * 2, entryOffset)
    cdic.set(entry, headerLength + entryOffset)
    entryOffset += entry.length
  })

  return cdic
}

/** Writes the codes of phrases as bits, padded with zeros. */
export const encode = (phraseIndices: readonly number[]) => {
  const bits = phraseIndices
    .map((index) => {
      const { value, length } = codeOf(index)

      return value.toString(2).padStart(length, "0")
    })
    .join("")
  const bytes = new Uint8Array(Math.ceil(bits.length / 8))

  for (let index = 0; index < bytes.length; index++) {
    bytes[index] = Number.parseInt(
      bits.slice(index * 8, index * 8 + 8).padEnd(8, "0"),
      2,
    )
  }

  return bytes
}
