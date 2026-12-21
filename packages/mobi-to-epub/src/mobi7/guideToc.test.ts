import { describe, expect, it } from "vitest"
import { bytesToBinaryString } from "../container/bytes.ts"
import { readGuideTocEntries } from "./guideToc.ts"

const readEntries = (html: string) =>
  readGuideTocEntries({
    source: bytesToBinaryString(new TextEncoder().encode(html)),
    textDecoder: new TextDecoder(),
    hrefOfFilepos: (filepos) => `part0000.html#filepos${filepos}`,
  })

describe("readGuideTocEntries", () => {
  it("reads each link and its text, with entities decoded", () => {
    expect(
      readEntries(
        "<p><a filepos=0000000010><b>Caf&eacute;</b> &amp; th&#233;&#x2009;</a></p><a filepos=20>  Fin\n</a>",
      ),
    ).toEqual([
      {
        label: "Caf&eacute; & thé",
        href: "part0000.html#filepos10",
        children: [],
      },
      { label: "Fin", href: "part0000.html#filepos20", children: [] },
    ])
  })

  it("leaves out a link without a filepos or without text", () => {
    expect(
      readEntries('<a href="x">A</a><a filepos=5> <img src="i"/> </a>'),
    ).toEqual([])
  })
})
