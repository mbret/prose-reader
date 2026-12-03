import type { Manifest } from "@prose-reader/shared"
import { describe, expect, it } from "vitest"
import { generateCfiFromRange, generateRootCfi } from "./generate.ts"

// A spine item with only the fields a CFI reads
const spineItem = {
  id: "item1",
  href: "item1.html",
  index: 1,
} as unknown as Manifest["spineItems"][number]

describe("generateRootCfi", () => {
  it("should generate a root cfi", () => {
    const cfi = generateRootCfi(spineItem)

    expect(cfi).toBe("epubcfi(/6/4[item1]!)")
  })
})

describe("generateCfiFromRange", () => {
  it("should generate the cfi of the spine item for a range with a boundary in the root element", () => {
    const doc = new DOMParser().parseFromString(
      `<html xmlns="http://www.w3.org/1999/xhtml"><head><title>Title</title></head><body><p>Text</p></body></html>`,
      "application/xhtml+xml",
    )
    const range = doc.createRange()
    range.selectNode(doc.querySelector("body") ?? doc)

    expect(generateCfiFromRange(range, spineItem)).toBe("epubcfi(/6/4[item1]!)")
  })
})
