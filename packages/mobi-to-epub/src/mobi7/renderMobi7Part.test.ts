import { describe, expect, it } from "vitest"
import { binaryStringToBytes, bytesToBinaryString } from "../container/bytes.ts"
import { renderMobi7PartBody } from "./renderMobi7Part.ts"

/** Renders `source` as a part that starts at offset 100 of the text. */
const render = (
  source: string,
  {
    targets = [],
    resources = { 3: "images/00003.jpg" },
  }: { targets?: number[]; resources?: Record<number, string> } = {},
) => {
  const binary = bytesToBinaryString(new TextEncoder().encode(source))

  return new TextDecoder().decode(
    binaryStringToBytes(
      renderMobi7PartBody({
        source: binary,
        sourceStart: 100,
        targets,
        hrefOfFilepos: (filepos) => `part0001.html#filepos${filepos}`,
        pathOfResource: (index) => resources[index],
      }),
    ),
  )
}

describe("renderMobi7PartBody", () => {
  it("keeps markup it has nothing to change byte for byte", () => {
    const source = "<p align=center>Élan — 終わり<br/></p><mbp:nu>x</mbp:nu>"

    expect(render(source)).toBe(source)
  })

  it("turns a filepos into a link to its target", () => {
    expect(render("<a filepos=0000000250>next</a>")).toBe(
      '<a href="part0001.html#filepos250">next</a>',
    )
  })

  it("drops a filepos that is not a number", () => {
    expect(render("<a filepos=next>lost</a>")).toBe("<a>lost</a>")
  })

  it("puts the id of a target on the tag at the target", () => {
    expect(render("<p>A</p><h2>B</h2>", { targets: [108] })).toBe(
      '<p>A</p><h2 id="filepos108">B</h2>',
    )
  })

  it("puts an anchor before a target that falls in text", () => {
    expect(render("<p>AB</p>", { targets: [104] })).toBe(
      '<p>A<a id="filepos104"></a>B</p>',
    )
  })

  it("puts an anchor after a tag that has an id or ends an element", () => {
    expect(render('<p id="x">A</p>B', { targets: [100, 111] })).toBe(
      '<p id="x"><a id="filepos100"></a>A</p><a id="filepos111"></a>B',
    )
  })

  it("puts an anchor at the end for a target at the end of the part", () => {
    expect(render("<p>A</p>", { targets: [108] })).toBe(
      '<p>A</p><a id="filepos108"></a>',
    )
  })

  it("reads a tag that the end of the part cuts as text, as the scan does", () => {
    expect(render('<p title="no end>A</p><a filepos=0000000250>B</a>')).toBe(
      '<p title="no end>A</p><a href="part0001.html#filepos250">B</a>',
    )
  })

  it("reads a tag that does not end within 64 KiB as text, as the scan does", () => {
    // Its quote ends after the link: a longer tag would hold it.
    const longTagStart = `<p title="${"x".repeat(0x10000)}`

    expect(render(`${longTagStart}<a filepos=0000000250>B">C</a>`)).toBe(
      `${longTagStart}<a href="part0001.html#filepos250">B">C</a>`,
    )
  })

  it("puts an anchor after the tag a target falls inside", () => {
    expect(render('<p class="c">A</p>', { targets: [105] })).toBe(
      '<p class="c"><a id="filepos105"></a>A</p>',
    )
  })

  it("drops page breaks and `</br>`, which HTML would read as a second break", () => {
    expect(render("A<br></br>B<mbp:pagebreak/></mbp:pagebreak>")).toBe("A<br>B")
  })

  it("turns Kindle's height and width into the space above and the indent", () => {
    expect(
      render('<p height="1em" width="0pt" style="color: red;">A</p>'),
    ).toBe('<p style="color: red; margin-top: 1em; text-indent: 0pt">A</p>')
  })

  it("reads attribute names in any case", () => {
    expect(
      render(
        '<A FILEPOS=0000000250>next</A><IMG RECINDEX="3"><P Height="1em">A</P>',
      ),
    ).toBe(
      '<a href="part0001.html#filepos250">next</A><img src="images/00003.jpg"><p style="margin-top: 1em">A</P>',
    )
  })

  it("hangs a negative indent into a left margin", () => {
    expect(render('<p width="-14pt">A</p>')).toBe(
      '<p style="text-indent: -14pt; margin-left: 14pt">A</p>',
    )
  })

  it("reads a length without a unit as pixels and drops one that is not a length", () => {
    expect(render('<div height="10" width="auto">A</div>')).toBe(
      '<div style="margin-top: 10px">A</div>',
    )
  })

  it("keeps the size of an image and gives it its file", () => {
    expect(render('<img recindex="00003" width="24" height="16" />')).toBe(
      '<img width="24" height="16" src="images/00003.jpg" />',
    )
  })

  it("prefers the high resolution image", () => {
    expect(
      render('<img lorecindex="00001" hirecindex="00003" recindex="00002">'),
    ).toBe('<img src="images/00003.jpg">')
  })

  it("leaves an image without a file when its record is not an image", () => {
    expect(render('<img recindex="00009">')).toBe("<img>")
  })
})
