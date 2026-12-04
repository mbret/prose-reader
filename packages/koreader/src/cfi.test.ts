import { describe, expect, it } from "vitest"
import { cfiToXPointer, xPointerToCfi } from "./cfi.ts"
import { documentWithBody } from "./tests/dom.ts"

const prefix = "/body/DocFragment[1]/body"

describe("the CFI of a pointer", () => {
  const document = documentWithBody(
    '<p id="p"><em>a</em><em>b</em>c</p><div id="d"><img alt="" src="a.png"/></div>',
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
      pointer: `${prefix}/div.0`,
      cfi: "epubcfi(/6/2[item1]!/4/4[d]/1:0)",
    },
    {
      name: "after the last child, an element",
      pointer: `${prefix}/div.1`,
      cfi: "epubcfi(/6/2[item1]!/4/4[d]/3:0)",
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
})
