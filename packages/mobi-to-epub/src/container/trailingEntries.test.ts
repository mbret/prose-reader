import { describe, expect, it } from "vitest"
import { removeTrailingEntries } from "./trailingEntries.ts"

const text = Uint8Array.of(0x41, 0x42, 0x43)

describe("removeTrailingEntries", () => {
  it("keeps the record when no flag is set", () => {
    expect(removeTrailingEntries(text, 0)).toEqual(text)
  })

  it("removes an entry that ends with its size", () => {
    // Bit 1: one entry of 3 bytes, its size written 0x83.
    const record = Uint8Array.of(...text, 0x01, 0x02, 0x83)

    expect(removeTrailingEntries(record, 0b10)).toEqual(text)
  })

  it("reads a size written over several bytes", () => {
    // 130 bytes of entry: 0x81 0x02 is 1 × 128 + 2.
    const record = Uint8Array.of(...text, ...new Uint8Array(128), 0x81, 0x02)

    expect(removeTrailingEntries(record, 0b10)).toEqual(text)
  })

  it("removes the bytes of a multibyte character, then its count", () => {
    // Bit 0: one byte of a cut character, then its count: 0b01 is 1 byte.
    const record = Uint8Array.of(...text, 0xc3, 0x01)

    expect(removeTrailingEntries(record, 0b1)).toEqual(text)
  })

  it("removes the other entries before the multibyte bytes", () => {
    const record = Uint8Array.of(...text, 0xc3, 0x01, 0x07, 0x82)

    expect(removeTrailingEntries(record, 0b11)).toEqual(text)
  })
})
