import { describe, expect, it } from "vitest"
import { isRootCfi, parseCfi } from "../cfi/parse.ts"

describe("isRootCfi", () => {
  it("should return false for a non-root CFI", () => {
    expect(isRootCfi("epubcfi(/4[body01]/10[para05]/2:3[Hello,World])")).toBe(
      false,
    )
    expect(isRootCfi("epubcfi(/6/2!/4/10/2)")).toBe(false)
  })

  it("should return true for a root CFI", () => {
    expect(isRootCfi("epubcfi(/6/2!)")).toBe(true)
  })
})

/**
 * A cfi an app stored can be any string. One that cannot be read names
 * nothing, and reading it throws nowhere.
 */
describe("a cfi that cannot be read", () => {
  it.each(["not a cfi", "", "epubcfi(/6/4!/4/2:3/1)"])(
    "is not a root cfi, and parses to nothing: %j",
    (cfi) => {
      expect(isRootCfi(cfi)).toBe(false)
      expect(parseCfi(cfi)).toBeUndefined()
    },
  )
})
