import { describe, expect, it } from "vitest"
import { bytesToBinaryString } from "./container/bytes.ts"
import { findTags, readAttributes } from "./markup.ts"

const binaryStringOf = (text: string) =>
  bytesToBinaryString(new TextEncoder().encode(text))

describe("readAttributes", () => {
  it("keeps an unquoted value with a UTF-8 character that has the byte 0xA0", () => {
    const [tag] = findTags(binaryStringOf('<a title=voilà href="x">'))

    expect(tag && Object.fromEntries(readAttributes(tag))).toEqual({
      title: binaryStringOf("voilà"),
      href: "x",
    })
  })
})
