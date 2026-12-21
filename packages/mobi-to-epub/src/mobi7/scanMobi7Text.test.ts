import { describe, expect, it } from "vitest"
import { locateMobi7Target } from "./parts.ts"
import { scanMobi7Text } from "./scanMobi7Text.ts"

const encoder = new TextEncoder()

/** Scans a text given as records, cut where the test chooses. */
const scan = (records: readonly string[]) =>
  scanMobi7Text({
    textRecordCount: records.length,
    readTextRecord: async (index) => encoder.encode(records[index] ?? ""),
  })

/** The text of each part, from a text scanned as one record. */
const partTexts = async (text: string) => {
  const layout = await scan([text])
  const bytes = encoder.encode(text)

  return layout.parts.map(({ start, end }) =>
    new TextDecoder().decode(bytes.subarray(start, end)),
  )
}

describe("scanMobi7Text", () => {
  it("cuts the body at each page break", async () => {
    expect(
      await partTexts(
        "<html><head><title>T</title></head><body><p>A</p><mbp:pagebreak/><p>B</p></body></html>",
      ),
    ).toEqual(["<p>A</p>", "<p>B</p>"])
  })

  it("leaves out a part without content", async () => {
    expect(
      await partTexts(
        "<body>A<mbp:pagebreak/>\n<p> </p><a ></a><mbp:pagebreak/>B<mbp:pagebreak/></body>",
      ),
    ).toEqual(["A", "B"])
  })

  it("keeps a part that holds only an image", async () => {
    expect(
      await partTexts(
        '<body>A<mbp:pagebreak/><img recindex="1"><mbp:pagebreak/>B</body>',
      ),
    ).toEqual(["A", '<img recindex="1">', "B"])
  })

  it("reads a closing page break tag as no cut", async () => {
    expect(
      await partTexts("<body>A<mbp:pagebreak></mbp:pagebreak>B</body>"),
    ).toEqual(["A", "</mbp:pagebreak>B"])
  })

  it("reads the whole text as the body when there is no body tag", async () => {
    expect(await partTexts("A<pagebreak/>B")).toEqual(["A", "B"])
  })

  it("reads a tag cut between two records", async () => {
    const layout = await scan([
      "<body><p>A <a fil",
      "epos=0000000042>link</a></p><img recin",
      'dex="00003"></body>',
    ])

    expect([...layout.linkTargets]).toEqual([42])
    expect([...layout.resourceIndices]).toEqual([3])
  })

  it("counts offsets in bytes, and records where each record starts", async () => {
    const layout = await scan(["<body>é", "è<mbp:pagebreak/>B</body>"])

    expect(layout.recordStarts).toEqual([0, 8, 34])
    // `<body>` is 6 bytes, "é" and "è" 2 bytes each, the page break 16.
    expect(layout.parts).toEqual([
      { start: 6, end: 10, contentStart: 6, contentEnd: 10 },
      { start: 26, end: 27, contentStart: 26, contentEnd: 27 },
    ])
  })

  it("leaves out what follows the end of the body", async () => {
    expect(
      await partTexts("<body>A</body><mbp:pagebreak/>B<img recindex=1>"),
    ).toEqual(["A"])
  })

  it("gives a book without content one part, the body", async () => {
    expect(await partTexts("<html><body> <p></p> </body></html>")).toEqual([
      " <p></p> ",
    ])
  })

  it("reads a tag that the end of the text cuts as text, and goes on", async () => {
    const layout = await scan([
      '<body><p title="no end>A</p><mbp:pagebreak/><a filepos=0000000012>B</a></body>',
    ])

    expect(layout.parts).toHaveLength(2)
    expect([...layout.linkTargets]).toEqual([12])
  })

  it("converts the content of a second body, without what comes between", async () => {
    expect(
      await partTexts(
        "<body>A</body><head><title>T</title></head><body>B<mbp:pagebreak/>C</body>",
      ),
    ).toEqual(["A", "B", "C"])
  })

  it("reads a page break inside a comment as no cut, also when a record cuts the comment", async () => {
    expect(await partTexts("<body>A<!-- <mbp:pagebreak/> -->B</body>")).toEqual(
      ["A<!-- <mbp:pagebreak/> -->B"],
    )

    const layout = await scan([
      "<body>A<!-- <mbp:page",
      "break/> -->B<mbp:pagebreak/>C</body>",
    ])

    expect(layout.parts).toHaveLength(2)
  })

  it("reads a tag that does not end within 64 KiB as text, so a page break in it cuts", async () => {
    // Its quote ends after the page break: a longer tag would hold it.
    const longTag = `<p title="${"x".repeat(0x10000)}<mbp:pagebreak/>B">`
    const layout = await scan([
      `<body>${longTag.slice(0, 40_000)}`,
      `${longTag.slice(40_000)}C</p></body>`,
    ])

    expect(layout.parts).toHaveLength(2)
  })

  it("keeps the one image record that an image shows", async () => {
    const layout = await scan([
      '<body><img lorecindex="1" recindex="2" hirecindex="3"><img recindex="4"></body>',
    ])

    expect([...layout.resourceIndices]).toEqual([3, 4])
  })

  it("reads the links and images of a tag written in upper case", async () => {
    const layout = await scan([
      '<BODY><IMG RECINDEX="2"><A FILEPOS=0>A</A></BODY>',
    ])

    expect([...layout.resourceIndices]).toEqual([2])
    expect([...layout.linkTargets]).toEqual([0])
  })

  it("reads a `<` that opens no tag as text", async () => {
    expect(await partTexts("<body>1 < 2<mbp:pagebreak/>3 <")).toEqual([
      "1 < 2",
      "3 <",
    ])
  })

  it("finds the table of contents of the guide", async () => {
    const layout = await scan([
      '<html><head><guide><reference type="toc" title="Contents" filepos=0000000150 /></guide></head><body>A</body></html>',
    ])

    expect(layout.guideTocOffset).toBe(150)
    expect(layout.linkTargets.has(150)).toBe(true)
  })

  it("finds the table of contents of a guide written in upper case", async () => {
    const layout = await scan([
      '<HTML><HEAD><GUIDE><REFERENCE TYPE="TOC" FILEPOS=0000000150 /></GUIDE></HEAD><BODY>A</BODY></HTML>',
    ])

    expect(layout.guideTocOffset).toBe(150)
  })
})

describe("locateMobi7Target", () => {
  //               0         1         2         3
  //               0123456789012345678901234567890123456789
  const text = "<body> <p>AB</p> <mbp:pagebreak/> <p>C</p></body>"
  const parts = async () => (await scan([text])).parts

  it("opens the part for a target before its first content", async () => {
    expect(locateMobi7Target(await parts(), 7)).toEqual({
      partIndex: 0,
      offset: undefined,
    })
    expect(locateMobi7Target(await parts(), 34)).toEqual({
      partIndex: 1,
      offset: undefined,
    })
  })

  it("keeps a target inside the content of a part", async () => {
    expect(locateMobi7Target(await parts(), 11)).toEqual({
      partIndex: 0,
      offset: 11,
    })
  })

  it("opens the next part for a target after the last content of a part", async () => {
    // "</p> " then the page break: nothing more to read in the first part.
    expect(locateMobi7Target(await parts(), 12)).toEqual({
      partIndex: 1,
      offset: undefined,
    })
    expect(locateMobi7Target(await parts(), 20)).toEqual({
      partIndex: 1,
      offset: undefined,
    })
  })

  it("opens the first part for a target before the body", async () => {
    expect(locateMobi7Target(await parts(), 2)).toEqual({
      partIndex: 0,
      offset: undefined,
    })
  })

  it("keeps a target after the last content in the last part", async () => {
    expect(locateMobi7Target(await parts(), text.length)).toEqual({
      partIndex: 1,
      offset: text.indexOf("</body>"),
    })
  })
})
