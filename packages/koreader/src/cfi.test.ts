import { describe, expect, it } from "vitest"
import { cfiToXPointer, xPointerToCfi } from "./cfi.ts"
import { documentWithBody } from "./tests/dom.ts"

const prefix = "/body/DocFragment[1]/body"

describe("the CFI of a pointer", () => {
  const document = documentWithBody(
    '<p id="p"><em>a</em><em>b</em>c</p><div id="d"><img alt="" src="a.png"/></div><div id="t">x<img alt="" src="b.png"/></div>',
  )
  const getSpineItem = (spineItemIndex: number) =>
    spineItemIndex === 0 ? { document, id: "item1" } : undefined

  it.each([
    {
      name: "between two elements",
      pointer: `${prefix}/p.1`,
      cfi: "epubcfi(/6/2[item1]!/4/2[p]/3:0)",
    },
    {
      name: "before the first child, an element",
      pointer: `${prefix}/div[1].0`,
      cfi: "epubcfi(/6/2[item1]!/4/4[d]/1:0)",
    },
    {
      name: "after the last child, an element",
      pointer: `${prefix}/div[1].1`,
      cfi: "epubcfi(/6/2[item1]!/4/4[d]/3:0)",
    },
    {
      name: "between text and the element after it",
      pointer: `${prefix}/div[2].1`,
      cfi: "epubcfi(/6/2[item1]!/4/6[t]/1:1)",
    },
    {
      name: "in an element without children",
      pointer: `${prefix}/div[1]/img.0`,
      cfi: "epubcfi(/6/2[item1]!/4/4[d]/2/1:0)",
    },
    {
      name: "at an element",
      pointer: `${prefix}/p/em[2]`,
      cfi: "epubcfi(/6/2[item1]!/4/2[p]/4)",
    },
  ])(
    "should point $name, and convert back to the same pointer",
    ({ pointer, cfi }) => {
      expect(xPointerToCfi(pointer, getSpineItem)).toBe(cfi)
      expect(cfiToXPointer(cfi, getSpineItem)).toBe(pointer)
    },
  )

  it("should point between an element and text at the start of the text, and convert back to a pointer in the text", () => {
    const cfi = "epubcfi(/6/2[item1]!/4/2[p]/5:0)"

    expect(xPointerToCfi(`${prefix}/p.2`, getSpineItem)).toBe(cfi)
    expect(cfiToXPointer(cfi, getSpineItem)).toBe(`${prefix}/p/text().0`)
  })

  it.each([
    {
      name: "a character offset in the alternate text of an image",
      cfi: "epubcfi(/6/2[item1]!/4/4[d]/2:3)",
      pointer: `${prefix}/div[1]/img`,
    },
    {
      name: "a place inside an image",
      cfi: "epubcfi(/6/2[item1]!/4/4[d]/2@0:40)",
      pointer: `${prefix}/div[1]/img`,
    },
    {
      name: "a character offset on an element with children",
      cfi: "epubcfi(/6/2[item1]!/4/2[p]:5)",
      pointer: `${prefix}/p`,
    },
  ])("should convert $name to a pointer at the element", ({ cfi, pointer }) => {
    expect(cfiToXPointer(cfi, getSpineItem)).toBe(pointer)
  })
})
