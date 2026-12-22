import { describe, expect, it } from "vitest"
import { generate } from "./generate.ts"
import { resolve } from "./resolve.ts"
import { isCharacterData } from "./utils.ts"

/**
 * EPUB CFI 3.1.1: the character data between two element children forms one
 * chunk with an odd index (1 before the first element, 3 after it, ...),
 * whatever the DOM nodes it spans (adjacent text nodes, CDATA sections and
 * the comments between them), and a character offset counts from the start
 * of the chunk.
 */
const parseBody = (body: string) =>
  new DOMParser().parseFromString(
    `<html xmlns="http://www.w3.org/1999/xhtml"><head><title>t</title></head><body>${body}</body></html>`,
    "application/xhtml+xml",
  )

const paragraphOf = (document: Document) => {
  const paragraph = document.querySelector("p")

  if (!paragraph) throw new Error("no paragraph")

  return paragraph
}

const characterDataAt = (parent: Element, index: number): CharacterData => {
  const node = parent.childNodes[index]

  if (!node || !isCharacterData(node)) {
    throw new Error(`no character data at ${index}`)
  }

  return node
}

describe("character data steps", () => {
  describe("generate", () => {
    it("numbers the chunk after an element child with the next odd index", () => {
      const document = parseBody("<p>Hello <em>big</em> world</p>")
      const paragraph = paragraphOf(document)

      expect(generate({ node: characterDataAt(paragraph, 0), offset: 2 })).toBe(
        "epubcfi(/4/2/1:2)",
      )
      expect(generate({ node: characterDataAt(paragraph, 2), offset: 3 })).toBe(
        "epubcfi(/4/2/3:3)",
      )
    })

    it("gives text after a first element child the index 3, not the element's", () => {
      const document = parseBody("<p><em>x</em>after</p>")
      const paragraph = paragraphOf(document)

      expect(generate({ node: characterDataAt(paragraph, 1), offset: 2 })).toBe(
        "epubcfi(/4/2/3:2)",
      )
      expect(generate(characterDataAt(paragraph, 1))).toBe("epubcfi(/4/2/3:0)")
    })

    it("counts every element before the chunk", () => {
      const document = parseBody("<p>a<b>b</b>c<i>d</i>e</p>")
      const paragraph = paragraphOf(document)

      expect(generate({ node: characterDataAt(paragraph, 4), offset: 1 })).toBe(
        "epubcfi(/4/2/5:1)",
      )
    })

    it("counts the offset from the start of the chunk across adjacent text nodes", () => {
      const document = parseBody("<p>ab</p>")
      const paragraph = paragraphOf(document)
      const second = document.createTextNode("cd")
      paragraph.appendChild(second)

      expect(generate({ node: second, offset: 1 })).toBe("epubcfi(/4/2/1:3)")
    })

    it("ignores a comment inside a chunk", () => {
      const document = parseBody("<p>ab<!-- note -->cd</p>")
      const paragraph = paragraphOf(document)

      expect(paragraph.childNodes.length).toBe(3)
      expect(generate({ node: characterDataAt(paragraph, 2), offset: 1 })).toBe(
        "epubcfi(/4/2/1:3)",
      )
    })

    it("treats a CDATA section as character data", () => {
      const document = parseBody("<p><![CDATA[ab]]>cd</p>")
      const paragraph = paragraphOf(document)

      expect(characterDataAt(paragraph, 0).nodeType).toBe(
        Node.CDATA_SECTION_NODE,
      )
      expect(generate({ node: characterDataAt(paragraph, 0), offset: 1 })).toBe(
        "epubcfi(/4/2/1:1)",
      )
      expect(generate({ node: characterDataAt(paragraph, 1), offset: 0 })).toBe(
        "epubcfi(/4/2/1:2)",
      )
    })

    it("writes range offsets from the start of the chunk", () => {
      const document = parseBody("<p>ab<!-- note -->cd</p>")
      const paragraph = paragraphOf(document)
      const second = characterDataAt(paragraph, 2)

      expect(
        generate({
          start: { node: second, offset: 0 },
          end: { node: second, offset: 2 },
        }),
      ).toBe("epubcfi(/4/2/1,:2,:4)")
      expect(
        generate({
          start: { node: characterDataAt(paragraph, 0), offset: 1 },
          end: { node: second, offset: 1 },
        }),
      ).toBe("epubcfi(/4/2/1,:1,:3)")
    })
  })

  describe("resolve", () => {
    it("resolves the chunk after an element child to its text node", () => {
      const document = parseBody("<p>First<em>Emphasized</em>Last</p>")
      const paragraph = paragraphOf(document)

      const first = resolve("epubcfi(/4/2/1:2)", document)
      expect(first.node).toBe(characterDataAt(paragraph, 0))
      expect(first.offset).toBe(2)

      const last = resolve("epubcfi(/4/2/3:2)", document)
      expect(last.node).toBe(characterDataAt(paragraph, 2))
      expect(last.offset).toBe(2)
    })

    it("lands an offset in the adjacent text node it falls in", () => {
      const document = parseBody("<p>ab<!-- note -->cd</p>")
      const paragraph = paragraphOf(document)

      const inside = resolve("epubcfi(/4/2/1:3)", document)
      expect(inside.node).toBe(characterDataAt(paragraph, 2))
      expect(inside.offset).toBe(1)

      const boundary = resolve("epubcfi(/4/2/1:2)", document)
      expect(boundary.node).toBe(characterDataAt(paragraph, 2))
      expect(boundary.offset).toBe(0)

      const end = resolve("epubcfi(/4/2/1:4)", document)
      expect(end.node).toBe(characterDataAt(paragraph, 2))
      expect(end.offset).toBe(2)
    })

    it("takes the whole chunk for a step without an offset", () => {
      const document = parseBody("<p>ab<em>x</em>cd</p>")
      const paragraph = paragraphOf(document)

      const point = resolve("epubcfi(/4/2/1)", document)
      expect(point.node).toBe(characterDataAt(paragraph, 0))
      expect(point.offset).toBeUndefined()

      const range = resolve("epubcfi(/4/2,/1,/3)", document)
      expect(range.node?.toString()).toBe("abxcd")
    })

    it("keeps the excess of an offset past the chunk on its last node", () => {
      const document = parseBody("<p>ab<!-- note -->cd<em>x</em></p>")
      const paragraph = paragraphOf(document)

      const past = resolve("epubcfi(/4/2/1:7)", document)
      expect(past.node).toBe(characterDataAt(paragraph, 2))
      expect(past.offset).toBe(5)
    })

    it("resolves into a CDATA section", () => {
      const document = parseBody("<p><![CDATA[ab]]>cd</p>")
      const paragraph = paragraphOf(document)

      const result = resolve("epubcfi(/4/2/1:1)", document)
      expect(result.node).toBe(characterDataAt(paragraph, 0))
      expect(result.offset).toBe(1)
    })

    it("resolves an empty chunk to the boundary it stands for in its parent", () => {
      const document = parseBody("<p><em>x</em></p>")
      const paragraph = paragraphOf(document)

      const before = resolve("epubcfi(/4/2/1:0)", document)
      expect(before.node).toBe(paragraph)
      expect(before.offset).toBe(0)

      const after = resolve("epubcfi(/4/2/3:0)", document)
      expect(after.node).toBe(paragraph)
      expect(after.offset).toBe(1)

      const asRange = resolve("epubcfi(/4/2/3)", document, { asRange: true })
      expect(asRange.node?.startContainer).toBe(paragraph)
      expect(asRange.node?.startOffset).toBe(1)
      expect(asRange.node?.collapsed).toBe(true)
      expect(asRange.offset).toBe(1)

      const range = resolve("epubcfi(/4/2,/1,/3)", document)
      if (!(range.node instanceof Range)) throw new Error("no range")
      expect(range.node.startContainer).toBe(paragraph)
      expect(range.node.startOffset).toBe(0)
      expect(range.node.endContainer).toBe(paragraph)
      expect(range.node.endOffset).toBe(1)
      expect(range.node.toString()).toBe("x")
    })

    it("resolves a chunk that holds only a comment to the place before it", () => {
      const document = parseBody("<p><em>x</em><!-- note --><b>y</b></p>")

      const result = resolve("epubcfi(/4/2/3:0)", document)
      expect(result.node).toBe(paragraphOf(document))
      expect(result.offset).toBe(1)
    })

    it("has no node for a chunk the parent's elements cannot place", () => {
      const document = parseBody("<p><em>x</em></p>")

      expect(resolve("epubcfi(/4/2/5:0)", document).node).toBeNull()
      expect(() =>
        resolve("epubcfi(/4/2/5:0)", document, { throwOnError: true }),
      ).toThrow()
      // nothing lies below an empty chunk
      expect(resolve("epubcfi(/4/2/3/1:0)", document).node).toBeNull()
    })

    it("lands a step the old generator wrote for text after two elements next to that text", () => {
      // The old generator numbered "c" by its raw child index plus one (/3);
      // the spec's step is /5, and /3 is the empty chunk between the two elements
      const document = parseBody("<p><em>x</em><em>y</em>c</p>")
      const paragraph = paragraphOf(document)

      const legacy = resolve("epubcfi(/4/2/3:0)", document)
      expect(legacy.node).toBe(paragraph)
      expect(legacy.offset).toBe(1)

      const current = resolve("epubcfi(/4/2/5:0)", document)
      expect(current.node).toBe(characterDataAt(paragraph, 2))
      expect(current.offset).toBe(0)
    })

    it("builds ranges with chunk offsets", () => {
      const document = parseBody("<p>ab<!-- note -->cd</p>")
      const paragraph = paragraphOf(document)

      const asRange = resolve("epubcfi(/4/2/1:3)", document, { asRange: true })
      expect(asRange.node?.startContainer).toBe(characterDataAt(paragraph, 2))
      expect(asRange.node?.startOffset).toBe(1)
      expect(asRange.offset).toBe(1)

      for (const cfi of ["epubcfi(/4/2/1,:1,:3)", "epubcfi(/4/2,/1:1,/1:3)"]) {
        const range = resolve(cfi, document)

        expect(range.isRange).toBe(true)

        if (!(range.node instanceof Range)) throw new Error("no range")

        expect(range.node.startContainer).toBe(characterDataAt(paragraph, 0))
        expect(range.node.startOffset).toBe(1)
        expect(range.node.endContainer).toBe(characterDataAt(paragraph, 2))
        expect(range.node.endOffset).toBe(1)
        expect(range.node.toString()).toBe("bc")
      }
    })

    it("reports the offset of the node a range starts in, not the chunk offset", () => {
      const document = parseBody("<p>ab<!-- note -->cd</p>")
      const paragraph = paragraphOf(document)

      for (const cfi of ["epubcfi(/4/2/1,:3,:4)", "epubcfi(/4/2,/1:3,/1:4)"]) {
        const range = resolve(cfi, document)

        if (!(range.node instanceof Range)) throw new Error("no range")

        expect(range.node.startContainer).toBe(characterDataAt(paragraph, 2))
        expect(range.node.startOffset).toBe(1)
        expect(range.offset).toBe(1)
        expect(range.node.toString()).toBe("d")
      }
    })
  })

  describe("round trip", () => {
    it("takes text after element children back to the same node", () => {
      const document = parseBody(
        "<p>Hello <em>big</em> world, <b>again</b> and again</p>",
      )
      const paragraph = paragraphOf(document)
      const cases: [number, number][] = [
        [0, 3],
        [2, 1],
        [4, 5],
      ]

      for (const [index, offset] of cases) {
        const node = characterDataAt(paragraph, index)
        const result = resolve(generate({ node, offset }), document)

        expect(result.node).toBe(node)
        expect(result.offset).toBe(offset)
      }
    })

    it("takes a range crossing an element child back to the same boundaries", () => {
      const document = parseBody("<p><em>x</em>after<!-- note -->math</p>")
      const paragraph = paragraphOf(document)
      const start = characterDataAt(paragraph, 1)
      const end = characterDataAt(paragraph, 3)

      const cfi = generate({
        start: { node: start, offset: 2 },
        end: { node: end, offset: 2 },
      })
      expect(cfi).toBe("epubcfi(/4/2/3,:2,:7)")

      const result = resolve(cfi, document)

      if (!(result.node instanceof Range)) throw new Error("no range")

      expect(result.node.startContainer).toBe(start)
      expect(result.node.startOffset).toBe(2)
      expect(result.node.endContainer).toBe(end)
      expect(result.node.endOffset).toBe(2)
      expect(result.node.toString()).toBe("terma")
    })
  })

  /**
   * The offset of a position in an element is a child index, as in a DOM
   * range. A CFI points at a boundary between children with the step of the
   * chunk of character data there, which can be empty, and the characters of
   * the chunk before it. It resolves back to the start of what comes after
   * it: the next character data, or else the place before the next element.
   */
  describe("a position between the children of an element", () => {
    const paragraphWith = (contents: string) => {
      const document = parseBody(`<p id="para01">${contents}</p>`)

      return { document, paragraph: paragraphOf(document) }
    }

    it.each([
      {
        name: "between two elements, in an empty chunk",
        contents: "<i>X</i><b>Y</b>",
        offset: 1,
        cfi: "epubcfi(/6/4!/4/2[para01]/3:0)",
        resolved: (paragraph: Element) => ({ node: paragraph, offset: 1 }),
      },
      {
        name: "before the first element, in an empty chunk",
        contents: "<i>X</i>",
        offset: 0,
        cfi: "epubcfi(/6/4!/4/2[para01]/1:0)",
        resolved: (paragraph: Element) => ({ node: paragraph, offset: 0 }),
      },
      {
        name: "in an element without children",
        contents: "",
        offset: 0,
        cfi: "epubcfi(/6/4!/4/2[para01]/1:0)",
        resolved: (paragraph: Element) => ({ node: paragraph, offset: 0 }),
      },
      {
        name: "after text and a comment, before an element",
        contents: "<i>X</i>ab<!--c--><b>Y</b>",
        offset: 3,
        cfi: "epubcfi(/6/4!/4/2[para01]/3:2)",
        resolved: (paragraph: Element) => ({ node: paragraph, offset: 3 }),
      },
      {
        name: "after two text nodes, before an element",
        contents: "a<!--c-->bc<i>X</i>",
        offset: 3,
        cfi: "epubcfi(/6/4!/4/2[para01]/1:3)",
        resolved: (paragraph: Element) => ({ node: paragraph, offset: 3 }),
      },
      {
        name: "after text, before an element",
        contents: "ab<i>X</i>",
        offset: 1,
        cfi: "epubcfi(/6/4!/4/2[para01]/1:2)",
        resolved: (paragraph: Element) => ({ node: paragraph, offset: 1 }),
      },
      {
        name: "before text",
        contents: "<i>X</i>ab",
        offset: 1,
        cfi: "epubcfi(/6/4!/4/2[para01]/3:0)",
        resolved: (paragraph: Element) => ({
          node: paragraph.childNodes[1],
          offset: 0,
        }),
      },
      {
        name: "after text, at the end of the element",
        contents: "<i>X</i>ab",
        offset: 2,
        cfi: "epubcfi(/6/4!/4/2[para01]/3:2)",
        resolved: (paragraph: Element) => ({
          node: paragraph.childNodes[1],
          offset: 2,
        }),
      },
    ])(
      "writes a boundary $name, and resolves it to the same place",
      ({ contents, offset, cfi, resolved }) => {
        const { document, paragraph } = paragraphWith(contents)

        const generated = generate({ node: paragraph, offset, spineIndex: 1 })

        expect(generated).toBe(cfi)
        expect(resolve(generated, document)).toMatchObject(resolved(paragraph))
      },
    )

    it("resolves a range at a boundary before an element to a range collapsed there", () => {
      const { document, paragraph } = paragraphWith("ab<i>X</i>")

      const result = resolve("epubcfi(/4/2[para01]/1:2)", document, {
        asRange: true,
      })

      if (!(result.node instanceof Range)) throw new Error("no range")

      expect(result.node.collapsed).toBe(true)
      expect(result.node.startContainer).toBe(paragraph)
      expect(result.node.startOffset).toBe(1)
    })

    it("writes a boundary next to text as a point in that text, with its text assertion", () => {
      const { paragraph } = paragraphWith("Hello<i>X</i>")

      expect(
        generate(
          { node: paragraph, offset: 1 },
          { includeTextAssertions: true },
        ),
      ).toBe(
        generate(
          { node: paragraph.firstChild, offset: 5 },
          { includeTextAssertions: true },
        ),
      )
    })

    it("takes the text assertion of a boundary from the text of its chunk, past a comment", () => {
      const { paragraph } = paragraphWith("Hello<!--c--><i>X</i>")

      expect(
        generate(
          { node: paragraph, offset: 2 },
          { includeTextAssertions: true },
        ),
      ).toBe("epubcfi(/4/2[para01]/1:5[Hello])")
    })

    it("writes a comment as the boundary before it, without a text assertion", () => {
      const { paragraph } = paragraphWith("Hello<!--c-->")

      expect(
        generate(
          { node: paragraph.childNodes[1] },
          { includeTextAssertions: true },
        ),
      ).toBe("epubcfi(/4/2[para01]/1:5)")
    })

    it("writes a boundary between the children of the root element", () => {
      const document = parseBody("<p>Text</p>")
      const range = document.createRange()
      range.selectNode(document.querySelector("body") ?? document)

      const point = generate({
        node: document.documentElement,
        offset: 1,
        spineIndex: 1,
      })
      const cfi = generate({
        start: {
          node: range.startContainer,
          offset: range.startOffset,
          spineIndex: 1,
        },
        end: { node: range.endContainer, offset: range.endOffset },
      })
      const resolved = resolve(cfi, document, { throwOnError: true })

      if (!(resolved.node instanceof Range)) throw new Error("no range")

      expect(point).toBe("epubcfi(/6/4!/3:0)")
      expect(resolve(point, document)).toMatchObject({
        node: document.documentElement,
        offset: 1,
      })
      expect(cfi).toBe("epubcfi(/6/4,!/3:0,!/5:0)")
      expect(
        resolved.node.compareBoundaryPoints(Range.START_TO_START, range),
      ).toBe(0)
      expect(resolved.node.compareBoundaryPoints(Range.END_TO_END, range)).toBe(
        0,
      )
    })

    it("throws for an offset that is not a place in its node", () => {
      const { paragraph } = paragraphWith("Hello")

      expect(() => generate({ node: paragraph, offset: 2 })).toThrow(
        "a child index from 0 to 1",
      )
      expect(() => generate({ node: paragraph, offset: -1 })).toThrow(
        "a child index from 0 to 1",
      )
      expect(() => generate({ node: paragraph, offset: 0.5 })).toThrow(
        "a child index from 0 to 1",
      )
      expect(() => generate({ node: paragraph.firstChild, offset: 6 })).toThrow(
        "in character data to be from 0 to 5",
      )
    })

    it("throws for a node outside the root element of its document", () => {
      const { document } = paragraphWith("Hello")
      const detached = document.createElementNS(
        "http://www.w3.org/1999/xhtml",
        "div",
      )
      detached.appendChild(document.createTextNode("Hello"))

      expect(() => generate({ node: detached, offset: 0 })).toThrow(
        "in the root element of its document",
      )
      expect(() => generate({ node: detached.firstChild, offset: 1 })).toThrow(
        "in the root element of its document",
      )
    })
  })

  /**
   * A character offset on an element step counts in the `alt` text of an
   * image (EPUB CFI 3.1.4), where no DOM position is.
   */
  describe("a character offset on an element step", () => {
    it.each([
      {
        name: "the alt text of an image",
        body: '<p><img id="img01" alt="abcdef" src="a.png"/></p>',
        cfi: "epubcfi(/4/2/2[img01]:3)",
        id: "img01",
      },
      {
        name: "an element with children",
        body: '<p id="para01">ab<i>X</i>cd</p>',
        cfi: "epubcfi(/4/2[para01]:1)",
        id: "para01",
      },
    ])(
      "resolves to the element, without an offset, in $name",
      ({ body, cfi, id }) => {
        const document = parseBody(body)
        const element = document.getElementById(id)
        const result = resolve(cfi, document)
        const range = resolve(cfi, document, { asRange: true })

        expect(result).toEqual({ node: element, isRange: false })
        expect(range.node?.startContainer).toBe(element)
        expect(range.node?.startOffset).toBe(0)
        expect(range.node?.endOffset).toBe(element?.childNodes.length)
      },
    )
  })
})
