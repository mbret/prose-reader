import { describe, expect, it, onTestFinished, vi } from "vitest"
import { getFirstNodeInBox } from "./dom.ts"

type Rect = { x: number; y: number; width: number; height: number }

/**
 * A document of paragraphs, each laid out at the rect given for it. The
 * paragraph and its text measure the same rect.
 */
const createDocumentOfParagraphs = (paragraphRects: Rect[]) => {
  const paragraphs = paragraphRects.map(({ x, y, width, height }, index) => {
    const paragraph = document.createElement("p")
    const rect = new DOMRect(x, y, width, height)

    paragraph.textContent = `paragraph ${index}`
    vi.spyOn(paragraph, "getBoundingClientRect").mockReturnValue(rect)

    return { paragraph, rect }
  })
  const bodyRect = new DOMRect(0, 0, 2400, 2400)

  vi.spyOn(document.body, "getBoundingClientRect").mockReturnValue(bodyRect)
  document.body.replaceChildren(...paragraphs.map(({ paragraph }) => paragraph))
  onTestFinished(() => document.body.replaceChildren())

  vi.spyOn(Range.prototype, "getClientRects").mockImplementation(function (
    this: Range,
  ) {
    const measured = paragraphs.find(
      ({ paragraph }) => paragraph.firstChild === this.startContainer,
    )

    // Cast: the lookup reads the rects of the list as an array.
    return (measured ? [measured.rect] : []) as unknown as DOMRectList
  })

  return paragraphs.map(({ paragraph }) => paragraph)
}

describe("getFirstNodeInBox", () => {
  it("finds the first node whose box overlaps the box on both axes", () => {
    // The first paragraph is on the page below, as in vertical writing.
    const paragraphs = createDocumentOfParagraphs([
      { x: 0, y: 800, width: 600, height: 800 },
      { x: 0, y: 0, width: 600, height: 800 },
    ])

    expect(
      getFirstNodeInBox(document, { left: 0, right: 600, top: 0, bottom: 800 })
        ?.node,
    ).toBe(paragraphs[1]?.firstChild)
  })

  it("skips a node whose box only touches an edge of the box", () => {
    // The first paragraph starts on the next page, as in a right-to-left item.
    const paragraphs = createDocumentOfParagraphs([
      { x: 600, y: 0, width: 600, height: 800 },
      { x: 0, y: 0, width: 600, height: 800 },
    ])

    expect(
      getFirstNodeInBox(document, { left: 0, right: 600, top: 0, bottom: 800 })
        ?.node,
    ).toBe(paragraphs[1]?.firstChild)
  })
})

describe("getFirstNodeInBox, the order of the nodes of an element", () => {
  const box = { left: 0, right: 600, top: 0, bottom: 800 }
  const rectInBox = new DOMRect(0, 0, 600, 20)
  const rectOutOfBox = new DOMRect(-600, 0, 600, 20)

  /**
   * Lays `html` out in the body. `getRectOfNode` gives the rect of each
   * element and of each text, and nothing for a node with no box. Returns a
   * mock that is called with each text the lookup measures.
   */
  const layOutBody = (
    html: string,
    getRectOfNode: (node: Node) => DOMRect | undefined,
  ) => {
    const onTextMeasured = vi.fn<(text: Node) => void>()

    document.body.innerHTML = html
    onTestFinished(() => document.body.replaceChildren())

    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
      function (this: Element) {
        return getRectOfNode(this) ?? new DOMRect()
      },
    )
    vi.spyOn(Range.prototype, "getClientRects").mockImplementation(function (
      this: Range,
    ) {
      const rect = getRectOfNode(this.startContainer)

      onTextMeasured(this.startContainer)

      // Cast: the lookup reads the rects of the list as an array.
      return (rect ? [rect] : []) as unknown as DOMRectList
    })

    return onTextMeasured
  }

  const getTextOf = (selector: string) => {
    const text = document.querySelector(selector)?.firstChild

    if (!text) throw new Error(`${selector} has no text`)

    return text
  }

  it("finds the text of an element before the inline element that follows it", () => {
    layOutBody(`<p>One <em>two</em></p>`, () => rectInBox)

    expect(getFirstNodeInBox(document, box)).toEqual({
      node: getTextOf("p"),
      offset: 0,
    })
  })

  it("finds an inline element when the text before it is out of the box", () => {
    layOutBody(`<p>One <em>two</em></p>`, (node) =>
      node === getTextOf("p") ? rectOutOfBox : rectInBox,
    )

    expect(getFirstNodeInBox(document, box)?.node).toBe(getTextOf("em"))
  })

  it("finds the text of an element with display contents, which has no box of its own", () => {
    layOutBody(
      `<p><span style="display: contents">One</span> two</p>`,
      (node) =>
        node === document.querySelector("span") ? undefined : rectInBox,
    )

    expect(getFirstNodeInBox(document, box)?.node).toBe(getTextOf("span"))
  })

  it("does not measure the text of an element that is not laid out", () => {
    const onTextMeasured = layOutBody(
      `<p id="not-laid-out">One</p><p id="laid-out">Two</p>`,
      (node) => {
        const element =
          node.nodeType === Node.TEXT_NODE ? node.parentNode : node

        return element === document.querySelector("#not-laid-out")
          ? undefined
          : rectInBox
      },
    )

    expect(getFirstNodeInBox(document, box)?.node).toBe(getTextOf("#laid-out"))
    expect(onTextMeasured.mock.calls.flat()).not.toContain(
      getTextOf("#not-laid-out"),
    )
  })

  it("finds a blank text of an element that keeps white space, as blank lines of a pre fill pages", () => {
    layOutBody(
      `<div style="white-space: pre">   <span>One</span></div>`,
      () => rectInBox,
    )

    expect(getFirstNodeInBox(document, box)?.node).toBe(getTextOf("div"))
  })

  it("skips a blank text, which a page never starts with", () => {
    layOutBody(`<div> <p>One</p></div>`, () => rectInBox)

    expect(getFirstNodeInBox(document, box)?.node).toBe(getTextOf("p"))
  })

  it("gives an element in the box that has nothing in it to find, with no offset", () => {
    layOutBody(`<p><img /></p>`, () => rectInBox)

    expect(getFirstNodeInBox(document, box)).toEqual({
      node: document.querySelector("img"),
    })
  })

  it("finds a node in the box whose parent is out of it, as a positioned child can be", () => {
    layOutBody(`<div><p>One</p></div><p id="after">Two</p>`, (node) =>
      node === document.querySelector("div") ? rectOutOfBox : rectInBox,
    )

    expect(getFirstNodeInBox(document, box)?.node).toBe(getTextOf("p"))
  })

  it("does not measure the text of the elements that are out of the box", () => {
    const onTextMeasured = layOutBody(
      `<p id="before-1">One</p><p id="before-2">Two</p><p id="in-box">Three</p>`,
      (node) => {
        const element =
          node.nodeType === Node.TEXT_NODE ? node.parentNode : node

        return element instanceof Element && element.id.startsWith("before")
          ? rectOutOfBox
          : rectInBox
      },
    )

    expect(getFirstNodeInBox(document, box)?.node).toBe(getTextOf("#in-box"))
    expect(new Set(onTextMeasured.mock.calls.flat())).toEqual(
      new Set([getTextOf("#in-box")]),
    )
  })
})

describe("getFirstNodeInBox, the offset in the first node", () => {
  const box = { left: 0, right: 600, top: 0, bottom: 800 }
  const CHARACTER_WIDTH = 10
  const LINE_HEIGHT = 20

  /** The rect of a character whose left edge is at `x`. */
  const createCharacterRect = (
    x: number,
    { y = 0, width = CHARACTER_WIDTH }: { y?: number; width?: number } = {},
  ) => new DOMRect(x, y, width, LINE_HEIGHT)

  /**
   * Lays a paragraph of `characters` out in the body, each code unit at the
   * rects `getRectsOfCodeUnit` gives for its offset. A range measures the
   * rects of the code units it holds, line after line and from left to right
   * in a line, as Chromium lists them: the first rect of a line written
   * right to left is the one of its last character. Returns the text, and a
   * mock that is called each time the lookup measures some of it.
   */
  const layOutParagraphOfCharacters = (
    characters: string,
    getRectsOfCodeUnit: (offset: number) => DOMRect[],
  ) => {
    const paragraph = document.createElement("p")
    const onCharactersMeasured = vi.fn()

    paragraph.textContent = characters
    document.body.replaceChildren(paragraph)
    onTestFinished(() => document.body.replaceChildren())

    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(
      new DOMRect(box.left, box.top, box.right, box.bottom),
    )
    vi.spyOn(Range.prototype, "getClientRects").mockImplementation(function (
      this: Range,
    ) {
      const offsets = Array.from(
        { length: this.endOffset - this.startOffset },
        (_, index) => this.startOffset + index,
      )

      onCharactersMeasured()

      // Cast: the lookup reads the rects of the list as an array.
      return offsets
        .flatMap(getRectsOfCodeUnit)
        .sort(
          (rect, otherRect) =>
            rect.top - otherRect.top || rect.left - otherRect.left,
        ) as unknown as DOMRectList
    })

    const text = paragraph.firstChild

    if (!text) throw new Error("the paragraph has no text")

    return { text, onCharactersMeasured }
  }

  it("gives the first character in the box of a text that starts on the page before", () => {
    // Five characters are on the page before, which ends where the box starts.
    const { text } = layOutParagraphOfCharacters("0123456789", (offset) => [
      createCharacterRect((offset - 5) * CHARACTER_WIDTH),
    ])

    expect(getFirstNodeInBox(document, box)).toEqual({ node: text, offset: 5 })
  })

  it("gives the first character in the order of the text when the line is written right to left", () => {
    // The line starts at its right edge. Three characters are on the page
    // before, which starts where the box ends.
    const { text } = layOutParagraphOfCharacters("0123456789", (offset) => [
      createCharacterRect(box.right + 20 - offset * CHARACTER_WIDTH),
    ])

    expect(getFirstNodeInBox(document, box)).toEqual({ node: text, offset: 3 })
  })

  it("leaves out white space collapsed between two lines, which has an empty rect at the end of the first line and one at the start of the second", () => {
    // "ab" ends the page before. "cd" starts the box, after its margin.
    const rectsOfCodeUnits = [
      [createCharacterRect(-40)],
      [createCharacterRect(-30)],
      [
        createCharacterRect(-20, { width: 0 }),
        createCharacterRect(20, { width: 0 }),
      ],
      [createCharacterRect(20)],
      [createCharacterRect(30)],
    ]
    const { text } = layOutParagraphOfCharacters(
      "ab cd",
      (offset) => rectsOfCodeUnits[offset] ?? [],
    )

    expect(getFirstNodeInBox(document, box)).toEqual({ node: text, offset: 3 })
  })

  it("leaves out the line feed of an empty line before the first character with an area, as its rect is empty too", () => {
    // "a" and the line feed that ends its line are on the page before. The
    // box starts with an empty line, then shows "b".
    const rectsOfCodeUnits = [
      [createCharacterRect(-40)],
      [createCharacterRect(-30, { width: 0 })],
      [createCharacterRect(20, { width: 0 })],
      [createCharacterRect(20, { y: LINE_HEIGHT })],
    ]
    const { text } = layOutParagraphOfCharacters(
      "a\n\nb",
      (offset) => rectsOfCodeUnits[offset] ?? [],
    )

    expect(getFirstNodeInBox(document, box)).toEqual({ node: text, offset: 3 })
  })

  it("starts a text that shows only empty lines in the box at the first of them", () => {
    // "a" and the line feed that ends its line are on the page before, and
    // "b" is on the page after. Each line feed between them is an empty line
    // in the box.
    const rectsOfCodeUnits = [
      [createCharacterRect(-40)],
      [createCharacterRect(-30, { width: 0 })],
      [createCharacterRect(20, { width: 0 })],
      [createCharacterRect(20, { y: LINE_HEIGHT, width: 0 })],
      [createCharacterRect(box.right + 20)],
    ]
    const { text } = layOutParagraphOfCharacters(
      "a\n\n\nb",
      (offset) => rectsOfCodeUnits[offset] ?? [],
    )

    expect(getFirstNodeInBox(document, box)).toEqual({ node: text, offset: 2 })
  })

  it.each([
    { name: "an emoji", character: "\u{1F44D}" },
    { name: "a letter and its accent", character: "e\u0301" },
    { name: "a consonant and its vowel sign", character: "\u0915\u093F" },
  ])(
    "gives the start of $name when only its last code unit has a rect with an area",
    ({ character }) => {
      // "ab" is on the page before. The character starts the box, then "c".
      const offsetOfCharacter = 2
      const offsetOfLastCodeUnit = offsetOfCharacter + character.length - 1
      const { text } = layOutParagraphOfCharacters(
        `ab${character}c`,
        (offset) => {
          if (offset < offsetOfCharacter) {
            return [createCharacterRect((offset - 4) * CHARACTER_WIDTH)]
          }

          if (offset < offsetOfLastCodeUnit) {
            return [createCharacterRect(20, { width: 0 })]
          }

          return [
            createCharacterRect(
              20 + (offset - offsetOfLastCodeUnit) * CHARACTER_WIDTH,
            ),
          ]
        },
      )

      expect(getFirstNodeInBox(document, box)).toEqual({
        node: text,
        offset: offsetOfCharacter,
      })
    },
  )

  it("measures a long text a number of times that follows the logarithm of its length", () => {
    const numberOfCharacters = 4096
    const offsetOfFirstCharacterInBox = 3000
    const { text, onCharactersMeasured } = layOutParagraphOfCharacters(
      "a".repeat(numberOfCharacters),
      (offset) => [
        createCharacterRect(
          (offset - offsetOfFirstCharacterInBox) * CHARACTER_WIDTH,
        ),
      ],
    )

    expect(getFirstNodeInBox(document, box)).toEqual({
      node: text,
      offset: offsetOfFirstCharacterInBox,
    })
    // Once for the whole text, then once for each time it is halved.
    expect(onCharactersMeasured.mock.calls.length).toBeLessThanOrEqual(
      1 + Math.log2(numberOfCharacters),
    )
  })

  it("gives an element no offset, so the place is the element itself", () => {
    const [paragraph] = createDocumentOfParagraphs([
      { x: 0, y: 0, width: 600, height: 20 },
    ])
    const image = document.createElement("img")

    if (!paragraph) throw new Error("no paragraph")

    paragraph.replaceChildren(image)

    expect(getFirstNodeInBox(document, box)).toEqual({ node: image })
  })

  it("gives the element in the box no offset when none of its children has a box in it", () => {
    const [paragraph] = createDocumentOfParagraphs([
      { x: 0, y: 0, width: 600, height: 20 },
    ])

    if (!paragraph) throw new Error("no paragraph")

    // The text of the paragraph is laid out below the box, on the next page.
    vi.mocked(Range.prototype.getClientRects).mockReturnValue(
      // Cast: the lookup reads the rects of the list as an array.
      [new DOMRect(0, 900, 600, 20)] as unknown as DOMRectList,
    )

    expect(getFirstNodeInBox(document, box)).toEqual({ node: paragraph })
  })
})
