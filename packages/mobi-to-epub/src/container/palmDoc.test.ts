import { describe, expect, it } from "vitest"
import { MobiError } from "../MobiError.ts"
import { decompressPalmDoc } from "./palmDoc.ts"

const ascii = (text: string) => Uint8Array.from(text, (c) => c.charCodeAt(0))

describe("decompressPalmDoc", () => {
  it("copies bytes from 0x09 to 0x7f as they are", () => {
    expect(decompressPalmDoc(ascii("Hello"))).toEqual(ascii("Hello"))
  })

  it("copies the bytes of a literal run of 1 to 8 bytes, whatever they are", () => {
    expect(decompressPalmDoc(Uint8Array.of(0x03, 0xc3, 0xa9, 0x00))).toEqual(
      Uint8Array.of(0xc3, 0xa9, 0x00),
    )
  })

  it("reads a byte from 0xc0 as a space and a character", () => {
    expect(decompressPalmDoc(Uint8Array.of(0x61, 0xe2))).toEqual(ascii("a b"))
  })

  it("repeats earlier output for a distance and length pair", () => {
    // 0x80 0x2a: distance 5, length 2 + 3 = 5
    expect(
      decompressPalmDoc(Uint8Array.of(...ascii("abcde"), 0x80, 0x2a)),
    ).toEqual(ascii("abcdeabcde"))
  })

  it("lets a copy overlap the bytes it writes", () => {
    // 0x80 0x0f: distance 1, length 7 + 3 = 10
    expect(decompressPalmDoc(Uint8Array.of(0x61, 0x80, 0x0f))).toEqual(
      ascii("a".repeat(11)),
    )
  })

  it("rejects a copy that reaches before the text", () => {
    expect(() => decompressPalmDoc(Uint8Array.of(0x61, 0x80, 0x10))).toThrow(
      MobiError,
    )
  })
})
