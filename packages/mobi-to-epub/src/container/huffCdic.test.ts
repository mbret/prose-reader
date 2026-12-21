import { describe, expect, it } from "vitest"
import { MobiError } from "../MobiError.ts"
import { buildCdic, buildHuff, encode } from "../tests/huffCdic.ts"
import { createHuffCdicDecompressor } from "./huffCdic.ts"

const text = (value: string) => new TextEncoder().encode(value)

describe("createHuffCdicDecompressor", () => {
  const phrases = [
    { data: text("the "), isExpanded: true },
    { data: text("cat"), isExpanded: true },
    { data: text(" sat"), isExpanded: true },
    { data: text(" on "), isExpanded: true },
    // A phrase that is itself compressed: "the " then "cat".
    { data: encode([0, 1]), isExpanded: false },
  ]

  it("decodes codes of both kinds, with phrases from several CDIC records", () => {
    // 2 bits per CDIC record: at most 4 phrases each.
    const decompress = createHuffCdicDecompressor(buildHuff(), [
      buildCdic(phrases.slice(0, 4), phrases.length, 2),
      buildCdic(phrases.slice(4), phrases.length, 2),
    ])

    expect(new TextDecoder().decode(decompress(encode([4, 2, 3, 4])))).toBe(
      "the cat sat on the cat",
    )
  })

  it("expands a compressed phrase once and keeps the result", () => {
    const decompress = createHuffCdicDecompressor(buildHuff(), [
      buildCdic(phrases, phrases.length, 3),
    ])

    expect(new TextDecoder().decode(decompress(encode([4])))).toBe("the cat")
    expect(new TextDecoder().decode(decompress(encode([4, 4])))).toBe(
      "the catthe cat",
    )
  })

  it("rejects a phrase that contains itself", () => {
    const decompress = createHuffCdicDecompressor(buildHuff(), [
      buildCdic(
        [
          { data: text("a"), isExpanded: true },
          { data: encode([1]), isExpanded: false },
        ],
        2,
        1,
      ),
    ])

    expect(() => decompress(encode([1]))).toThrow(MobiError)
  })

  it("rejects a record that is not HUFF", () => {
    expect(() => createHuffCdicDecompressor(new Uint8Array(1300), [])).toThrow(
      MobiError,
    )
  })
})
