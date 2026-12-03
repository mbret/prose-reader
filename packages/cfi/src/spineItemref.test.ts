import { describe, expect, it } from "vitest"
import { parse } from "./parse.ts"
import {
  getEpubCfiSpineItemref,
  updateEpubCfiSpineItemref,
} from "./spineItemref.ts"

describe("spine itemref helpers", () => {
  it("reads the spine itemref step from a CFI", () => {
    expect(
      getEpubCfiSpineItemref(
        "epubcfi(/6/4[chap01ref;vnd.example=value]!/2[body])",
      ),
    ).toEqual({
      extensions: {
        "vnd.example": ["value"],
      },
      spineId: "chap01ref",
      spineIndex: 1,
    })
  })

  it("updates the spine itemref step and merges extensions", () => {
    expect(
      updateEpubCfiSpineItemref(
        "epubcfi(/6/6[virtual-item]!/2[body]/2[para])",
        {
          extensions: {
            "vnd.prose-reader.cbz.virtual-spine-id": ["virtual-item"],
          },
          spineId: "images/page 002-003.jpg",
          spineIndex: 1,
        },
      ),
    ).toBe(
      "epubcfi(/6/4[images/page 002-003.jpg;vnd.prose-reader.cbz.virtual-spine-id=virtual-item]!/2[body]/2[para])",
    )
  })

  it("updates the spine itemref step of a range and keeps its start and end as written", () => {
    expect(
      updateEpubCfiSpineItemref("epubcfi(/6/4!/4/2/1,:100,:150)", {
        spineIndex: 2,
      }),
    ).toBe("epubcfi(/6/6!/4/2/1,:100,:150)")
  })

  it("removes extensions from the spine itemref step", () => {
    expect(
      updateEpubCfiSpineItemref(
        "epubcfi(/6/4[images/page 002-003.jpg;vnd.keep=value;vnd.remove=value]!/2[body])",
        {
          extensions: {
            "vnd.remove": undefined,
          },
        },
      ),
    ).toBe("epubcfi(/6/4[images/page 002-003.jpg;vnd.keep=value]!/2[body])")
  })

  it("round-trips a spaceful spine id through update and read", () => {
    const cfi = updateEpubCfiSpineItemref(
      "epubcfi(/6/6[virtual-item]!/2[body]/2[para])",
      {
        extensions: {
          "vnd.prose-reader.cbz.virtual-spine-id": ["virtual-item"],
        },
        spineId: "images/page 002-003.jpg",
        spineIndex: 1,
      },
    )

    expect(cfi).toBeDefined()
    if (!cfi) return

    expect(getEpubCfiSpineItemref(cfi)).toEqual({
      extensions: {
        "vnd.prose-reader.cbz.virtual-spine-id": ["virtual-item"],
      },
      spineId: "images/page 002-003.jpg",
      spineIndex: 1,
    })
  })

  it("reads a spine id with a comma and spaces as it was written", () => {
    expect(getEpubCfiSpineItemref("epubcfi(/6/4[a b , c]!/2[body])")).toEqual({
      extensions: undefined,
      spineId: "a b , c",
      spineIndex: 1,
    })
  })

  it("reads the spine itemref step of a range whose parent path ends before it", () => {
    expect(
      getEpubCfiSpineItemref(
        "epubcfi(/6,/4[chap01ref]!/4/1:0,/6[chap02ref]!/4/1:0)",
      ),
    ).toEqual({
      extensions: undefined,
      spineId: "chap01ref",
      spineIndex: 1,
    })
  })

  it("does not update a range whose parent path ends before its spine itemref step", () => {
    expect(
      updateEpubCfiSpineItemref(
        "epubcfi(/6,/4[chap01ref]!/4/1:0,/6[chap02ref]!/4/1:0)",
        { spineIndex: 3 },
      ),
    ).toBeUndefined()
  })

  it("reads the spine itemref step from a parsed range", () => {
    expect(
      getEpubCfiSpineItemref(
        parse("epubcfi(/6/4[chap01ref]!/4/2/1,:100,:150)"),
      ),
    ).toEqual({
      extensions: undefined,
      spineId: "chap01ref",
      spineIndex: 1,
    })
  })

  it("reads a spine id with a space", () => {
    expect(
      getEpubCfiSpineItemref("epubcfi(/6/4[images/page 002-003.jpg]!/2[body])"),
    ).toEqual({
      extensions: undefined,
      spineId: "images/page 002-003.jpg",
      spineIndex: 1,
    })
  })
})
