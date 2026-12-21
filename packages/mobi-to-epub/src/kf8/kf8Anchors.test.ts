import { describe, expect, it } from "vitest"
import { bytesToBinaryString } from "../container/bytes.ts"
import { findKf8AnchorIdAtOrBefore, findKf8Anchors } from "./kf8Anchors.ts"

describe("findKf8AnchorIdAtOrBefore", () => {
  const source =
    '<html aid="h"><head><title aid="t">T</title></head><body aid="0"><h1 aid="1">Title</h1><p id="p1" aid="2">a <a name="n">b</a> c <span id="not linkable">d</span></p></body></html>'
  const anchors = findKf8Anchors(source)
  const offsetOf = (text: string) => source.indexOf(text)

  it.each([
    ["the start of a tag", offsetOf("<h1"), "aid-1"],
    ["a position inside a tag", offsetOf('aid="1"'), "aid-1"],
    ["the text of an element", offsetOf("Title"), "aid-1"],
    ["the end tag of an element", offsetOf("</h1>"), "aid-1"],
    ["an element with an id and an aid", offsetOf("<p"), "p1"],
    ["an element whose id a link cannot name", offsetOf("d</span>"), "p1"],
    ["the body", offsetOf("<body"), "aid-0"],
  ])("lands a link to %s on the right element", (_, offset, anchorId) => {
    expect(findKf8AnchorIdAtOrBefore(anchors, offset)).toBe(anchorId)
  })

  it("leaves out the elements before the body", () => {
    expect(findKf8AnchorIdAtOrBefore(anchors, offsetOf("T</title>"))).toBe(
      undefined,
    )
  })

  it("keeps an id with a UTF-8 character that has the byte 0xA0", () => {
    const source = bytesToBinaryString(
      new TextEncoder().encode('<body><h1 id="chapàtre">T</h1></body>'),
    )
    const [anchor] = findKf8Anchors(source)

    expect(anchor?.id).toBe(
      bytesToBinaryString(new TextEncoder().encode("chapàtre")),
    )
  })

  it("finds none before the first element with an id", () => {
    expect(
      findKf8AnchorIdAtOrBefore(findKf8Anchors("text <p>no id</p>"), 7),
    ).toBe(undefined)
  })
})
