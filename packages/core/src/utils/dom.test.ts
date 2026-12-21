import { afterEach, describe, expect, it, vi } from "vitest"
import { getFirstNodeInBox } from "./dom.ts"

const box = { left: 0, right: 600, top: 0, bottom: 800 }
const rectInBox = new DOMRect(0, 0, 600, 20)
const rectOutOfBox = new DOMRect(-600, 0, 600, 20)

afterEach(() => {
  vi.restoreAllMocks()
  document.body.replaceChildren()
})

/**
 * Makes the layout that the lookup measures. `getRectOfElement` gives the
 * rect of an element, and nothing for one with no box. `getRectsOfCodeUnit`
 * gives the rects of one code unit of a text. A range measures the rects of
 * the code units it holds. It lists them line after line, and from left to
 * right in a line, as Chromium does. The first rect of a line written right
 * to left is then the rect of its last character. Returns a mock that is
 * called with a text each time the lookup measures some of it.
 */
const fakeLayout = ({
  getRectOfElement,
  getRectsOfCodeUnit,
}: {
  getRectOfElement: (element: Element) => DOMRect | undefined
  getRectsOfCodeUnit: (text: Node, offset: number) => DOMRect[]
}) => {
  const onTextMeasured = vi.fn<(text: Node) => void>()

  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
    function (this: Element) {
      return getRectOfElement(this) ?? new DOMRect()
    },
  )
  vi.spyOn(Range.prototype, "getClientRects").mockImplementation(function (
    this: Range,
  ) {
    const text = this.startContainer
    const offsets = Array.from(
      { length: this.endOffset - this.startOffset },
      (_, index) => this.startOffset + index,
    )

    onTextMeasured(text)

    // Cast: the lookup reads the rects of the list as an array.
    return offsets
      .flatMap((offset) => getRectsOfCodeUnit(text, offset))
      .sort(
        (rect, otherRect) =>
          rect.top - otherRect.top || rect.left - otherRect.left,
      ) as unknown as DOMRectList
  })

  return onTextMeasured
}

/**
 * Lays `html` out in the body. `getRectOfNode` gives the rect of each
 * element and of each text, and nothing for a node with no box. Returns the
 * mock of `fakeLayout`.
 */
const layOutBody = (
  html: string,
  getRectOfNode: (node: Node) => DOMRect | undefined,
) => {
  document.body.innerHTML = html

  return fakeLayout({
    getRectOfElement: getRectOfNode,
    getRectsOfCodeUnit: (text) => {
      const rect = getRectOfNode(text)

      return rect ? [rect] : []
    },
  })
}

const getTextOf = (selector: string) => {
  const text = document.querySelector(selector)?.firstChild

  if (!text) throw new Error(`${selector} has no text`)

  return text
}

const getElementOf = (node: Node) =>
  node.nodeType === Node.TEXT_NODE ? node.parentNode : node

describe("getFirstNodeInBox", () => {
  it("finds the first node whose box overlaps the box on both axes", () => {
    // The first paragraph is on the page below, as in vertical writing.
    const rectBelowBox = new DOMRect(0, 800, 600, 800)

    layOutBody(`<p id="first">One</p><p id="second">Two</p>`, (node) =>
      getElementOf(node) === document.querySelector("#first")
        ? rectBelowBox
        : rectInBox,
    )

    expect(getFirstNodeInBox(document, box)?.node).toBe(getTextOf("#second"))
  })

  it("skips a node whose box only touches an edge of the box", () => {
    // The first paragraph starts on the next page, as in a right-to-left item.
    const rectAtRightEdgeOfBox = new DOMRect(600, 0, 600, 800)

    layOutBody(`<p id="first">One</p><p id="second">Two</p>`, (node) =>
      getElementOf(node) === document.querySelector("#first")
        ? rectAtRightEdgeOfBox
        : rectInBox,
    )

    expect(getFirstNodeInBox(document, box)?.node).toBe(getTextOf("#second"))
  })
})

describe("getFirstNodeInBox, the order of the nodes of an element", () => {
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
      (node) =>
        getElementOf(node) === document.querySelector("#not-laid-out")
          ? undefined
          : rectInBox,
    )

    expect(getFirstNodeInBox(document, box)?.node).toBe(getTextOf("#laid-out"))
    expect(onTextMeasured.mock.calls.flat()).not.toContain(
      getTextOf("#not-laid-out"),
    )
  })

  it.each([
    `pre`,
    `pre-wrap`,
    `pre-line`,
    `break-spaces`,
    `preserve-breaks nowrap`,
    `preserve-spaces`,
  ])(
    "finds a blank text of an element with white-space %s, which keeps white space or line feeds",
    (whiteSpace) => {
      layOutBody(
        `<div style="white-space: ${whiteSpace}">   <span>One</span></div>`,
        () => rectInBox,
      )

      expect(getFirstNodeInBox(document, box)?.node).toBe(getTextOf("div"))
    },
  )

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

  it("gives an element in the box, with no offset, when none of its children has a box in it", () => {
    // The text of the paragraph is laid out below the box, on the next page.
    const rectBelowBox = new DOMRect(0, 900, 600, 20)

    layOutBody(`<p>One</p>`, (node) =>
      node === getTextOf("p") ? rectBelowBox : rectInBox,
    )

    expect(getFirstNodeInBox(document, box)).toEqual({
      node: document.querySelector("p"),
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
        const element = getElementOf(node)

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
  const CHARACTER_WIDTH = 10
  const LINE_HEIGHT = 20

  const createCharacterRect = (
    x: number,
    { y = 0, width = CHARACTER_WIDTH }: { y?: number; width?: number } = {},
  ) => new DOMRect(x, y, width, LINE_HEIGHT)

  /**
   * Lays a paragraph of `characters` out in the body, each code unit at the
   * rects `getRectsOfCodeUnit` gives for its offset. Returns the text, and
   * the mock of `fakeLayout`.
   */
  const layOutParagraphOfCharacters = (
    characters: string,
    getRectsOfCodeUnit: (offset: number) => DOMRect[],
  ) => {
    const paragraph = document.createElement("p")

    paragraph.textContent = characters
    document.body.replaceChildren(paragraph)

    const text = paragraph.firstChild

    if (!text) throw new Error("the paragraph has no text")

    return {
      text,
      onTextMeasured: fakeLayout({
        getRectOfElement: () => rectInBox,
        getRectsOfCodeUnit: (_, offset) => getRectsOfCodeUnit(offset),
      }),
    }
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
    // before, which is at the right of the box.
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
    { name: "an emoji", character: "\u{1F44D}", codeUnitWithArea: 1 },
    {
      name: "a letter and its accent",
      character: "e\u0301",
      codeUnitWithArea: 1,
    },
    {
      name: "a consonant and its vowel sign",
      character: "\u0915\u093F",
      codeUnitWithArea: 1,
    },
    {
      name: "an emoji and its skin tone",
      character: "\u{1F44D}\u{1F3FD}",
      codeUnitWithArea: 3,
    },
    {
      // Code unit 2 is the first half of the surrogate pair of the skin tone.
      name: "an emoji and its skin tone",
      character: "\u{1F44D}\u{1F3FD}",
      codeUnitWithArea: 2,
    },
  ])(
    "gives the start of $name when only its code unit $codeUnitWithArea has a rect with an area",
    ({ character, codeUnitWithArea }) => {
      // The text before the character is on the page before. It is longer
      // than what the lookup reads before an offset to find a character.
      const textBeforeCharacter = "a".repeat(40)
      const offsetOfCharacter = textBeforeCharacter.length
      const offsetAfterCharacter = offsetOfCharacter + character.length
      const { text } = layOutParagraphOfCharacters(
        `${textBeforeCharacter}${character}c`,
        (offset) => {
          if (offset < offsetOfCharacter) {
            return [
              createCharacterRect(
                (offset - offsetOfCharacter - 2) * CHARACTER_WIDTH,
              ),
            ]
          }

          if (offset >= offsetAfterCharacter) return [createCharacterRect(30)]

          const hasRectWithArea =
            offset === offsetOfCharacter + codeUnitWithArea

          return [
            createCharacterRect(20, {
              width: hasRectWithArea ? CHARACTER_WIDTH : 0,
            }),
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
    const { text, onTextMeasured } = layOutParagraphOfCharacters(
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
    expect(onTextMeasured.mock.calls.length).toBeLessThanOrEqual(
      1 + Math.log2(numberOfCharacters),
    )
  })
})

describe("getFirstNodeInBox, an image that is taller than the box", () => {
  /** A quarter of it is above the box. */
  const rectOfTallImage = new DOMRect(0, -800, 600, 3200)

  it.each([
    ["an image", `<img id="picture" />`],
    ["an image of a drawing", `<svg><image id="picture" /></svg>`],
    ["a video", `<video id="picture"></video>`],
  ])("finds the place that is at the top of the box in %s", (_, html) => {
    layOutBody(html, () => rectOfTallImage)

    expect(getFirstNodeInBox(document, box)).toEqual({
      node: document.querySelector("#picture"),
      // Below the top of the box, so that the box is the one that holds it.
      spatial: [0, 25.001],
    })
  })

  it.each([
    ["an image that starts in the box", `<img id="node" />`, rectInBox],
    [
      "an image that starts less than a pixel above the box",
      `<img id="node" />`,
      new DOMRect(0, -0.4, 600, 3200),
    ],
    [
      "another element that starts above the box",
      `<hr id="node" />`,
      rectOfTallImage,
    ],
  ])("finds the element itself, given %s", (_, html, rect) => {
    layOutBody(html, () => rect)

    expect(getFirstNodeInBox(document, box)).toEqual({
      node: document.querySelector("#node"),
    })
  })
})
