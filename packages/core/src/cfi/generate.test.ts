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
  const parseDocument = () =>
    new DOMParser().parseFromString(
      `<html xmlns="http://www.w3.org/1999/xhtml"><head><title>Title</title></head><body><p>Text</p></body></html>`,
      "application/xhtml+xml",
    )

  it("should generate the cfi of a range with its boundaries in the root element", () => {
    const doc = parseDocument()
    const range = doc.createRange()
    range.selectNode(doc.querySelector("body") ?? doc)

    expect(generateCfiFromRange(range, spineItem)).toBe(
      "epubcfi(/6/4[item1],!/3:0,!/5:0)",
    )
  })

  it("should generate the cfi of the spine item for a range with a boundary in the document node", () => {
    const doc = parseDocument()
    const range = doc.createRange()
    range.selectNode(doc.documentElement)

    expect(range.startContainer).toBe(doc)
    expect(generateCfiFromRange(range, spineItem)).toBe("epubcfi(/6/4[item1]!)")
  })
})
