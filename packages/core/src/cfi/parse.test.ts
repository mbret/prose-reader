import { describe, expect, it } from "vitest"
import { parseCfi } from "../cfi/parse.ts"

describe("parseCfi", () => {
  it.each([
    ["epubcfi(/6/2!)", { itemIndex: 0, isCfiRange: false, isRootCfi: true }],
    [
      "epubcfi(/6/4!/4/10/2)",
      { itemIndex: 1, isCfiRange: false, isRootCfi: false },
    ],
    [
      "epubcfi(/6/4!/4/10,/2:1,/2:3)",
      { itemIndex: 1, isCfiRange: true, isRootCfi: false },
    ],
    [
      "epubcfi(/4[body01]/10[para05]/2:3[Hello,World])",
      { itemIndex: 0, isCfiRange: false, isRootCfi: false },
    ],
  ])("reads %s", (cfi, expected) => {
    expect(parseCfi(cfi)).toMatchObject(expected)
  })
})

describe("a cfi that cannot be read", () => {
  it.each(["not a cfi", "", "epubcfi(/6/4!/4/2:3/1)"])(
    "parses to nothing: %j",
    (cfi) => {
      expect(parseCfi(cfi)).toBeUndefined()
    },
  )
})
