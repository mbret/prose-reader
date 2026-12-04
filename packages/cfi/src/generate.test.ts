import { describe, expect, it } from "vitest"
import { collapse } from "./collapse.ts"
import { generate } from "./generate.ts"
import { parse } from "./parse.ts"
import { resolve } from "./resolve.ts"

describe("CFI Generation", () => {
  describe("basic generation", () => {
    it("should generate a cfi for img tag", () => {
      const parser = new DOMParser()
      const doc = parser.parseFromString(
        `<html xmlns="http://www.w3.org/1999/xhtml">
          <head>
              <title>…</title>
          </head>
      
              <body id="body01">
                  <p>…</p>
                  <p>…</p>
                  <p>…</p>
                  <p>…</p>
                  <p id="para05">xxx<em>yyy</em>0123456789</p>
                  <p>…</p>
                  <p>…</p>
                  <img id="svgimg" src="foo.svg" alt="…"/>
                  <p>…</p>
                  <p>…</p>
              </body>
          </html>`,
        "application/xhtml+xml",
      )

      // biome-ignore lint/style/noNonNullAssertion: TODO
      const imageNode = doc.getElementById("svgimg")!

      // Test simple node format
      const cfi = generate(imageNode)

      expect(cfi).toEqual("epubcfi(/4[body01]/16[svgimg])")

      // biome-ignore lint/style/noNonNullAssertion: TODO
      const para05Node = doc.getElementById("para05")!
      // biome-ignore lint/style/noNonNullAssertion: TODO
      const para5NodeEm = para05Node.children[0]!

      // Test using CfiPosition format
      const cfi2 = generate({ node: para5NodeEm })
      expect(cfi2).toEqual("epubcfi(/4[body01]/10[para05]/2)")
    })
  })

  describe("text assertions", () => {
    it("should generate a CFI with text assertions for text nodes", () => {
      const parser = new DOMParser()
      const doc = parser.parseFromString(
        `<html xmlns="http://www.w3.org/1999/xhtml">
          <body id="body01">
            <p id="para01">This is some sample text for testing.</p>
          </body>
        </html>`,
        "application/xhtml+xml",
      )

      // Get the text node from the paragraph
      const paraNode = doc.getElementById("para01")
      expect(paraNode).not.toBeNull()
      if (!paraNode) return

      const textNode = paraNode.firstChild
      expect(textNode).not.toBeNull()
      expect(textNode?.nodeType).toBe(Node.TEXT_NODE)
      if (!textNode) return

      // Generate CFI with text assertions - using CfiPosition format
      const cfi = generate(
        { node: textNode, offset: 5 },
        {
          includeTextAssertions: true,
        },
      )

      expect(collapse(parse(cfi)).offset?.text).toEqual(["This ", "is so"])
    })

    it("should generate a robust CFI with longer text context", () => {
      const parser = new DOMParser()
      const doc = parser.parseFromString(
        `<html xmlns="http://www.w3.org/1999/xhtml">
          <body id="body01">
            <p id="para01">This is a longer paragraph with more context for robust CFIs.</p>
          </body>
        </html>`,
        "application/xhtml+xml",
      )

      const paraNode = doc.getElementById("para01")
      if (!paraNode) return

      const textNode = paraNode.firstChild
      if (!textNode) return

      // Use generateRobustCfi which uses more text context
      const cfi = generate(
        { node: textNode, offset: 10 },
        {
          includeTextAssertions: true,
          textAssertionLength: 15,
        },
      )

      expect(collapse(parse(cfi)).offset?.text).toEqual(["s is a ", "longer p"])
    })

    it("should include side bias in the CFI", () => {
      const parser = new DOMParser()
      const doc = parser.parseFromString(
        `<html xmlns="http://www.w3.org/1999/xhtml">
          <body id="body01">
            <p id="para01">Text with a boundary here.</p>
          </body>
        </html>`,
        "application/xhtml+xml",
      )

      const paraNode = doc.getElementById("para01")
      if (!paraNode) return

      const textNode = paraNode.firstChild
      if (!textNode) return

      // Generate with 'before' side bias using CfiPosition format
      const cfi1 = generate(
        { node: textNode, offset: 15 },
        {
          sideBias: "before",
        },
      )

      // Should include side bias marker
      expect(cfi1).toContain(";s=b")

      // Generate with 'after' side bias and text assertions using CfiPosition format
      const cfi2 = generate(
        { node: textNode, offset: 15 },
        {
          includeTextAssertions: true,
          sideBias: "after",
        },
      )

      // Should include text and side bias
      expect(cfi2).toContain(";s=a")

      // The side param should be attached to the text assertion
      expect(collapse(parse(cfi2)).offset?.side).toBe("a")
    })

    it("should write no side bias at a spine item without a node", () => {
      expect(
        generate(
          { spineIndex: 1, spineId: "chap01ref" },
          { sideBias: "after" },
        ),
      ).toBe("epubcfi(/6/4[chap01ref]!)")
    })

    it("should write no side bias at the root element of a spine item", () => {
      const doc = new DOMParser().parseFromString(
        `<html xmlns="http://www.w3.org/1999/xhtml"><body><p>Text</p></body></html>`,
        "application/xhtml+xml",
      )

      expect(
        generate(
          { node: doc.documentElement, spineIndex: 1, spineId: "chap01ref" },
          { sideBias: "after" },
        ),
      ).toBe("epubcfi(/6/4[chap01ref]!)")
    })

    it("should write no side bias with a spatial offset", () => {
      const doc = new DOMParser().parseFromString(
        `<html xmlns="http://www.w3.org/1999/xhtml"><body><img id="img01"/></body></html>`,
        "application/xhtml+xml",
      )
      const image = doc.getElementById("img01")

      expect(
        generate({ node: image, spatial: [10, 20] }, { sideBias: "after" }),
      ).toBe("epubcfi(/2/2[img01]@10:20)")
      expect(
        generate(
          { node: image, temporal: 3, spatial: [10, 20] },
          { sideBias: "before" },
        ),
      ).toBe("epubcfi(/2/2[img01]~3@10:20)")
      expect(
        generate({ node: image, temporal: 3 }, { sideBias: "before" }),
      ).toBe("epubcfi(/2/2[img01]~3[;s=b])")
    })

    it("should write the side bias of an element with an ID in its ID assertion", () => {
      const doc = new DOMParser().parseFromString(
        `<html xmlns="http://www.w3.org/1999/xhtml">
          <body id="body01">
            <p id="para01">Text</p>
          </body>
        </html>`,
        "application/xhtml+xml",
      )
      const paraNode = doc.getElementById("para01")

      if (!paraNode) throw new Error("No paragraph")

      const cfi = generate(paraNode, { sideBias: "before" })

      expect(cfi).toBe("epubcfi(/2[body01]/2[para01;s=b])")
      expect(collapse(parse(cfi)).steps.at(-1)?.at(-1)?.side).toBe("b")
    })
  })

  describe("temporal offset and spatial position", () => {
    it("should generate a CFI with temporal offset for a video element", () => {
      const parser = new DOMParser()
      const doc = parser.parseFromString(
        `<html xmlns="http://www.w3.org/1999/xhtml">
          <body id="body01">
            <video id="video01" src="sample.mp4"></video>
          </body>
        </html>`,
        "application/xhtml+xml",
      )

      const videoNode = doc.getElementById("video01")
      expect(videoNode).not.toBeNull()
      if (!videoNode) return

      // Generate CFI with temporal offset (45.5 seconds)
      const cfi = generate({
        node: videoNode,
        temporal: 45.5,
      })

      // The output should include the temporal marker
      expect(cfi).toContain("~45.5")

      // Verify temporal offset was properly captured
      expect(collapse(parse(cfi)).offset).toEqual({ temporal: 45.5 })
    })

    it("should generate a CFI with spatial position for an image element", () => {
      const parser = new DOMParser()
      const doc = parser.parseFromString(
        `<html xmlns="http://www.w3.org/1999/xhtml">
          <body id="body01">
            <img id="img01" src="sample.jpg" alt="Sample Image" />
          </body>
        </html>`,
        "application/xhtml+xml",
      )

      const imgNode = doc.getElementById("img01")
      expect(imgNode).not.toBeNull()
      if (!imgNode) return

      // Generate CFI with spatial position (x:25, y:75)
      const cfi = generate({
        node: imgNode,
        spatial: [25, 75],
      })

      // The output should include the spatial marker
      expect(cfi).toContain("@25:75")

      // Verify spatial position was properly captured
      expect(collapse(parse(cfi)).offset).toEqual({ spatial: [25, 75] })
    })

    it("should generate a CFI with both temporal and spatial positions", () => {
      const parser = new DOMParser()
      const doc = parser.parseFromString(
        `<html xmlns="http://www.w3.org/1999/xhtml">
          <body id="body01">
            <video id="video01" src="sample.mp4"></video>
          </body>
        </html>`,
        "application/xhtml+xml",
      )

      const videoNode = doc.getElementById("video01")
      expect(videoNode).not.toBeNull()
      if (!videoNode) return

      // Generate CFI with both temporal (30 seconds) and spatial position (x:10, y:20)
      const cfi = generate({
        node: videoNode,
        temporal: 30,
        spatial: [10, 20],
      })

      // The output should include both markers
      expect(cfi).toContain("~30@10:20")

      // Verify both temporal and spatial values were properly captured
      expect(collapse(parse(cfi)).offset).toEqual({
        temporal: 30,
        spatial: [10, 20],
      })
    })

    it("should handle temporal offset in a range CFI", () => {
      const parser = new DOMParser()
      const doc = parser.parseFromString(
        `<html xmlns="http://www.w3.org/1999/xhtml">
          <body id="body01">
            <video id="video01" src="sample.mp4"></video>
            <p id="para01">Caption text for the video.</p>
          </body>
        </html>`,
        "application/xhtml+xml",
      )

      const videoNode = doc.getElementById("video01")
      const paraNode = doc.getElementById("para01")
      expect(videoNode).not.toBeNull()
      expect(paraNode).not.toBeNull()
      if (!videoNode || !paraNode) return

      const textNode = paraNode.firstChild
      if (!textNode) return

      // Create a range from a point in the video to a point in the caption
      const rangeCfi = generate({
        start: {
          node: videoNode,
          temporal: 15.5,
        },
        end: {
          node: textNode,
          offset: 10,
        },
      })

      // The output should include the temporal marker
      expect(rangeCfi).toContain("~15.5")

      // Make sure it parses correctly
      const parsed = parse(rangeCfi)
      expect("parent" in parsed).toBe(true)

      // Verify temporal offset was properly captured in the range
      expect(collapse(parsed).offset?.temporal).toBe(15.5)
    })
  })

  /**
   * A path ends at one offset, and the parent path of a range at a step (EPUB
   * CFI 2.2 and 3.4). A text assertion comes after a character offset.
   */
  describe("the grammar of the CFIs it writes", () => {
    const parseBody = (body: string) =>
      new DOMParser().parseFromString(
        `<html xmlns="http://www.w3.org/1999/xhtml"><head></head><body>${body}</body></html>`,
        "application/xhtml+xml",
      )

    it("should write only the character offset of a position in a text node", () => {
      const doc = parseBody(`<p id="para01">Hello world</p>`)
      const textNode = doc.getElementById("para01")?.firstChild

      expect(
        generate({
          node: textNode,
          offset: 5,
          temporal: 30,
          spatial: [25, 75],
        }),
      ).toBe("epubcfi(/4/2[para01]/1:5)")
    })

    it("should write the text assertion of a text node after its character offset", () => {
      const doc = parseBody(`<p id="para01">Hello world</p>`)
      const textNode = doc.getElementById("para01")?.firstChild
      if (!textNode) throw new Error("No text node")

      const cfi = generate(textNode, { includeTextAssertions: true })

      expect(cfi).toBe("epubcfi(/4/2[para01]/1:0[,Hello])")
      expect(collapse(parse(cfi)).offset?.text).toEqual(["", "Hello"])
    })

    it("should write the text before the point and the text after it in a text assertion", () => {
      const doc = parseBody(`<p id="para01">Hello world</p>`)
      const textNode = doc.getElementById("para01")?.firstChild

      const cfi = generate(
        { node: textNode, offset: 5 },
        { includeTextAssertions: true },
      )

      expect(cfi).toBe("epubcfi(/4/2[para01]/1:5[Hello, worl])")
      expect(collapse(parse(cfi)).offset?.text).toEqual(["Hello", " worl"])
    })

    it("should write the text assertions of a range in one text node after its offsets", () => {
      const doc = parseBody(`<p id="para01">Hello world</p>`)
      const textNode = doc.getElementById("para01")?.firstChild

      expect(
        generate(
          {
            start: { node: textNode, offset: 2 },
            end: { node: textNode, offset: 5 },
          },
          { includeTextAssertions: true },
        ),
      ).toBe("epubcfi(/4/2[para01]/1,:2[He,llo w],:5[Hello, worl])")
    })

    it("should write each run of white space as one space in a text assertion", () => {
      const doc = parseBody(`<p id="para01">Hello\n        world and more</p>`)
      const textNode = doc.getElementById("para01")?.firstChild

      const cfi = generate(
        { node: textNode, offset: 5 },
        { includeTextAssertions: true },
      )

      expect(collapse(parse(cfi)).offset?.text).toEqual(["Hello", " worl"])
    })

    it("should write a run of white space around the point once, before it, in a text assertion", () => {
      const doc = parseBody(`<p id="para01">a  <em>b</em>   c</p>`)
      const textNode = doc.getElementById("para01")?.lastChild

      const cfi = generate(
        { node: textNode, offset: 2 },
        { includeTextAssertions: true },
      )

      expect(collapse(parse(cfi)).offset?.text).toEqual([" ", "c"])
    })

    it("should cut no character in two in a text assertion", () => {
      const doc = parseBody(`<p id="para01">a😀😀b</p>`)
      const textNode = doc.getElementById("para01")?.firstChild

      const cfi = generate(
        { node: textNode, offset: 5 },
        { includeTextAssertions: true, textAssertionLength: 3 },
      )

      expect(collapse(parse(cfi)).offset?.text).toEqual(["😀", "b"])
    })

    it("should write the steps from the root element of a document that is not HTML", () => {
      const doc = new DOMParser().parseFromString(
        `<svg xmlns="http://www.w3.org/2000/svg"><g><rect/><circle/></g><text>hi</text></svg>`,
        "image/svg+xml",
      )
      const circle = doc.querySelector("circle")

      const cfi = generate({ node: circle, spineIndex: 1 })

      expect(cfi).toBe("epubcfi(/6/4!/2/4)")
      expect(resolve(cfi, doc).node).toBe(circle)
    })

    it("should throw for a point that would have no step", () => {
      const doc = parseBody(`<p id="para01">Hello</p>`)

      expect(() => generate(doc.documentElement)).toThrow("a spine index")
      expect(() => generate({})).toThrow("a spine index")
      expect(generate({ node: doc.documentElement, spineIndex: 1 })).toBe(
        "epubcfi(/6/4!)",
      )
    })

    it("should end the parent path at the spine step of a range in two children of the root element", () => {
      const doc = new DOMParser().parseFromString(
        `<html xmlns="http://www.w3.org/1999/xhtml"><head><title>Title</title></head><body><p>Text</p></body></html>`,
        "application/xhtml+xml",
      )
      const titleText = doc.querySelector("title")?.firstChild
      const paragraphText = doc.querySelector("p")?.firstChild

      const cfi = generate({
        start: { node: titleText, offset: 0, spineIndex: 1 },
        end: { node: paragraphText, offset: 2 },
      })
      const resolved = resolve(cfi, doc)

      expect(cfi).toBe("epubcfi(/6/4,!/2/2/1:0,!/4/2/1:2)")
      expect(resolved.isRange && resolved.node?.toString()).toBe("TitleTe")
    })

    it("should throw for a temporal or a spatial offset on the root element, where a CFI points at no node", () => {
      const doc = parseBody(`<p id="para01">Hello</p>`)

      expect(() =>
        generate({ node: doc.documentElement, temporal: 3, spineIndex: 1 }),
      ).toThrow("below the root element")
      expect(() =>
        generate({ node: doc.documentElement, spatial: [1, 2], spineIndex: 1 }),
      ).toThrow("below the root element")
    })

    it("should throw for a range whose parent path would have no step", () => {
      const doc = new DOMParser().parseFromString(
        `<html xmlns="http://www.w3.org/1999/xhtml"><head><title>Title</title></head><body><p>Text</p></body></html>`,
        "application/xhtml+xml",
      )
      const titleText = doc.querySelector("title")?.firstChild
      const paragraphText = doc.querySelector("p")?.firstChild

      expect(() =>
        generate({
          start: { node: titleText, offset: 0 },
          end: { node: paragraphText, offset: 2 },
        }),
      ).toThrow("a spine index")
    })

    it("should write no side bias in a range", () => {
      const doc = parseBody(`<p id="para01">Hello world</p>`)
      const textNode = doc.getElementById("para01")?.firstChild

      const parsed = parse(
        generate(
          {
            start: { node: textNode, offset: 2 },
            end: { node: textNode, offset: 5 },
          },
          { sideBias: "after", includeTextAssertions: true },
        ),
      )

      expect(collapse(parsed).offset?.side).toBeUndefined()
      expect(collapse(parsed, { to: "end" }).offset?.side).toBeUndefined()
    })

    it("should write no empty end of a range that starts and ends at one element", () => {
      const doc = parseBody(`<p id="para01">Hello world</p>`)
      const paragraph = doc.getElementById("para01")

      const cfi = generate({
        start: { node: paragraph },
        end: { node: paragraph },
      })

      expect(cfi).toBe("epubcfi(/4,/2[para01],/2[para01])")
      expect(() => parse(cfi)).not.toThrow()
    })

    it("should keep the parent path of a range below the root element", () => {
      const doc = parseBody(`<p id="para01">Hello world</p>`)
      const body = doc.querySelector("body")

      const cfi = generate({ start: { node: body }, end: { node: body } })
      const resolved = resolve(cfi, doc)

      expect(cfi).toBe("epubcfi(/4,,)")
      expect(resolved.isRange && resolved.node?.startContainer).toBe(body)
    })

    it("should write no empty end of a range from the body element to itself, with a spine step", () => {
      const doc = parseBody(`<p id="para01">Hello world</p>`)
      const body = doc.querySelector("body")

      const cfi = generate({
        start: { node: body, spineIndex: 1 },
        end: { node: body },
      })
      const resolved = resolve(cfi, doc)

      expect(cfi).toBe("epubcfi(/6/4,!/4,!/4)")
      expect(resolved.isRange && resolved.node?.startContainer).toBe(body)
    })

    it("should write an empty start for a range that starts at an element and ends in it", () => {
      const doc = parseBody(`<div id="div01"><p id="para01">Hello</p></div>`)
      const division = doc.getElementById("div01")
      const textNode = doc.getElementById("para01")?.firstChild

      const cfi = generate({
        start: { node: division },
        end: { node: textNode, offset: 3 },
      })

      expect(cfi).toBe("epubcfi(/4/2[div01],,/2[para01]/1:3)")
      expect(() => parse(cfi)).not.toThrow()
    })

    it("should point the start of a range at its text node, when it is not the first of its chunk", () => {
      const doc = parseBody(`<p id="para01">Hello</p>`)
      const paragraph = doc.getElementById("para01")
      const secondTextNode = doc.createTextNode("world")
      paragraph?.appendChild(secondTextNode)

      const cfi = generate({
        start: { node: secondTextNode },
        end: { node: secondTextNode, offset: 3 },
      })
      const resolved = resolve(cfi, doc)

      expect(cfi).toBe("epubcfi(/4/2[para01]/1,:5,:8)")
      expect(resolved.isRange && resolved.node?.toString()).toBe("wor")
    })
  })

  /**
   * The offset of a position in an element is a child index, as in a DOM
   * range. A CFI points at a boundary between children with the step of the
   * chunk of character data there, which can be empty (EPUB CFI 3.1.1).
   */
  describe("a position between the children of an element", () => {
    const parseHtml = (html: string) =>
      new DOMParser().parseFromString(
        `<html xmlns="http://www.w3.org/1999/xhtml">${html}</html>`,
        "application/xhtml+xml",
      )

    it.each([
      {
        name: "between two elements, in an empty chunk",
        html: `<head></head><body><p id="para01"><i>X</i><b>Y</b></p></body>`,
        offset: 1,
        cfi: "epubcfi(/6/4!/4/2[para01]/3:0)",
        resolved: (paragraph: Element) => ({ node: paragraph, offset: 1 }),
      },
      {
        name: "before the first element, in an empty chunk",
        html: `<head></head><body><p id="para01"><i>X</i></p></body>`,
        offset: 0,
        cfi: "epubcfi(/6/4!/4/2[para01]/1:0)",
        resolved: (paragraph: Element) => ({ node: paragraph, offset: 0 }),
      },
      {
        name: "in an element without children",
        html: `<head></head><body><p id="para01"></p></body>`,
        offset: 0,
        cfi: "epubcfi(/6/4!/4/2[para01]/1:0)",
        resolved: (paragraph: Element) => ({ node: paragraph, offset: 0 }),
      },
      {
        name: "after a comment, in a chunk with text before it",
        html: `<head></head><body><p id="para01"><i>X</i>ab<!--c--><b>Y</b></p></body>`,
        offset: 3,
        cfi: "epubcfi(/6/4!/4/2[para01]/3:2)",
        resolved: (paragraph: Element) => ({
          node: paragraph.childNodes[1],
          offset: 2,
        }),
      },
      {
        name: "before text, at its first character",
        html: `<head></head><body><p id="para01"><i>X</i>ab</p></body>`,
        offset: 1,
        cfi: "epubcfi(/6/4!/4/2[para01]/3:0)",
        resolved: (paragraph: Element) => ({
          node: paragraph.childNodes[1],
          offset: 0,
        }),
      },
      {
        name: "after text, at its end",
        html: `<head></head><body><p id="para01">ab<i>X</i></p></body>`,
        offset: 1,
        cfi: "epubcfi(/6/4!/4/2[para01]/1:2)",
        resolved: (paragraph: Element) => ({
          node: paragraph.childNodes[0],
          offset: 2,
        }),
      },
    ])(
      "should write a boundary $name, and resolve to the same place",
      ({ html, offset, cfi, resolved }) => {
        const doc = parseHtml(html)
        const paragraph = doc.getElementById("para01")

        if (!paragraph) throw new Error("missing paragraph")

        const generated = generate({ node: paragraph, offset, spineIndex: 1 })

        expect(generated).toBe(cfi)
        expect(resolve(generated, doc)).toMatchObject(resolved(paragraph))
      },
    )

    it("should write a boundary next to text as a point in that text, with its text assertion", () => {
      const doc = parseHtml(
        `<head></head><body><p id="para01">Hello<i>X</i></p></body>`,
      )
      const paragraph = doc.getElementById("para01")

      expect(
        generate(
          { node: paragraph, offset: 1 },
          { includeTextAssertions: true },
        ),
      ).toBe(
        generate(
          { node: paragraph?.firstChild, offset: 5 },
          { includeTextAssertions: true },
        ),
      )
    })

    it("should write a boundary between the children of the root element", () => {
      const doc = parseHtml(
        `<head><title>Title</title></head><body><p>Text</p></body>`,
      )
      const range = doc.createRange()
      range.selectNode(doc.querySelector("body") ?? doc)

      const point = generate({
        node: doc.documentElement,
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
      const resolved = resolve(cfi, doc, { throwOnError: true })

      if (!(resolved.node instanceof Range)) throw new Error("Not a range")

      expect(point).toBe("epubcfi(/6/4!/3:0)")
      expect(resolve(point, doc)).toMatchObject({
        node: doc.documentElement,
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

    it("should throw for an offset that is not a child index", () => {
      const doc = parseHtml(
        `<head></head><body><p id="para01">Hello</p></body>`,
      )
      const paragraph = doc.getElementById("para01")

      expect(() => generate({ node: paragraph, offset: 2 })).toThrow(
        "a child index from 0 to 1",
      )
      expect(() => generate({ node: paragraph, offset: -1 })).toThrow(
        "a child index from 0 to 1",
      )
    })
  })

  describe("range CFIs", () => {
    it("should generate a range CFI between two points", () => {
      const parser = new DOMParser()
      const doc = parser.parseFromString(
        `<html xmlns="http://www.w3.org/1999/xhtml">
          <body id="body01">
            <p id="para01">First paragraph.</p>
            <p id="para02">Second paragraph.</p>
          </body>
        </html>`,
        "application/xhtml+xml",
      )

      const para1 = doc.getElementById("para01")
      const para2 = doc.getElementById("para02")

      if (!para1 || !para2) return

      const textNode1 = para1.firstChild
      const textNode2 = para2.firstChild

      if (!textNode1 || !textNode2) return

      // Generate a range from the start of first paragraph to middle of second paragraph
      // using the unified range format
      const rangeCfi = generate({
        start: { node: textNode1, offset: 0 },
        end: { node: textNode2, offset: 8 },
      })

      // Should be in range format with commas
      expect(rangeCfi).toContain(",")
      expect(rangeCfi).toBe("epubcfi(/2[body01],/2[para01]/1:0,/4[para02]/1:8)")

      // Should be properly formatted
      const parsed = parse(rangeCfi)
      expect("parent" in parsed).toBe(true)

      // Should include the correct offsets
      expect(collapse(parsed).offset?.character).toBe(0)
      expect(collapse(parsed, { to: "end" }).offset?.character).toBe(8)
    })

    it("should generate a range CFI with text assertions", () => {
      const parser = new DOMParser()
      const doc = parser.parseFromString(
        `<html xmlns="http://www.w3.org/1999/xhtml">
          <body id="body01">
            <p id="para01">First paragraph with some text.</p>
            <p id="para02">Second paragraph with different text.</p>
          </body>
        </html>`,
        "application/xhtml+xml",
      )

      const para1 = doc.getElementById("para01")
      const para2 = doc.getElementById("para02")

      if (!para1 || !para2) return

      const textNode1 = para1.firstChild
      const textNode2 = para2.firstChild

      if (!textNode1 || !textNode2) return

      // Generate a range with text assertions using the unified range format
      const rangeCfi = generate(
        {
          start: { node: textNode1, offset: 6 },
          end: { node: textNode2, offset: 10 },
        },
        {
          includeTextAssertions: true,
        },
      )

      const parsed = parse(rangeCfi)

      expect(collapse(parsed).offset?.text).toEqual(["irst ", "parag"])
      expect(collapse(parsed, { to: "end" }).offset?.text).toEqual([
        "d par",
        "agrap",
      ])
    })

    it("should generate a robust range CFI with text assertions using unified generate function", () => {
      const parser = new DOMParser()
      const doc = parser.parseFromString(
        `<html xmlns="http://www.w3.org/1999/xhtml">
          <body id="body01">
            <p id="para01">First paragraph with some text.</p>
            <p id="para02">Second paragraph with different text.</p>
          </body>
        </html>`,
        "application/xhtml+xml",
      )

      const para1 = doc.getElementById("para01")
      const para2 = doc.getElementById("para02")

      if (!para1 || !para2) return

      const textNode1 = para1.firstChild
      const textNode2 = para2.firstChild

      if (!textNode1 || !textNode2) return

      // Use the generateRobust helper for a range
      const robustRangeCfi = generate(
        {
          start: { node: textNode1, offset: 5 },
          end: { node: textNode2, offset: 12 },
        },
        {
          includeTextAssertions: true,
          textAssertionLength: 15,
        },
      )

      // 7 characters before each point at most, and 8 after it
      const parsed = parse(robustRangeCfi)

      expect(collapse(parsed).offset?.text).toEqual(["First", " paragra"])
      expect(collapse(parsed, { to: "end" }).offset?.text).toEqual([
        "d parag",
        "raph wit",
      ])
    })
  })

  describe("extensions", () => {
    it("should add custom extension parameters to CFIs", () => {
      const parser = new DOMParser()
      const doc = parser.parseFromString(
        `<html xmlns="http://www.w3.org/1999/xhtml">
          <body id="body01">
            <p id="para01">This is some text.</p>
          </body>
        </html>`,
        "application/xhtml+xml",
      )

      const paraNode = doc.getElementById("para01")
      expect(paraNode).not.toBeNull()
      if (!paraNode) return

      // Generate CFI with extension parameters
      const cfi = generate(paraNode, {
        extensions: {
          "vnd.custom.version": ["1.0"],
          "vnd.custom.timestamp": ["2023-05-01"],
        },
      })

      // The output should include the extension parameters
      expect(cfi).toBe(
        "epubcfi(/2[body01]/2[para01;vnd.custom.version=1.0;vnd.custom.timestamp=2023-05-01])",
      )

      expect(collapse(parse(cfi)).steps.at(-1)?.at(-1)?.extensions).toEqual({
        "vnd.custom.version": ["1.0"],
        "vnd.custom.timestamp": ["2023-05-01"],
      })
    })

    it("should combine extensions with text assertions", () => {
      const parser = new DOMParser()
      const doc = parser.parseFromString(
        `<html xmlns="http://www.w3.org/1999/xhtml">
          <body id="body01">
            <p id="para01">This is some sample text for testing.</p>
          </body>
        </html>`,
        "application/xhtml+xml",
      )

      const paraNode = doc.getElementById("para01")
      if (!paraNode) return

      const textNode = paraNode.firstChild
      if (!textNode) return

      // Generate CFI with both text assertions and extensions
      const cfi = generate(
        { node: textNode, offset: 5 },
        {
          includeTextAssertions: true,
          extensions: {
            "vnd.custom.appVersion": ["2.1.3"],
          },
        },
      )

      // Should include both text assertion and extension
      expect(cfi).toBe(
        "epubcfi(/2[body01]/2[para01]/1:5[This ,is so;vnd.custom.appVersion=2.1.3])",
      )

      expect(collapse(parse(cfi)).offset).toEqual({
        character: 5,
        text: ["This ", "is so"],
        extensions: { "vnd.custom.appVersion": ["2.1.3"] },
      })
    })

    it("should add extensions to range CFIs", () => {
      const parser = new DOMParser()
      const doc = parser.parseFromString(
        `<html xmlns="http://www.w3.org/1999/xhtml">
          <body id="body01">
            <p id="para01">First paragraph.</p>
            <p id="para02">Second paragraph.</p>
          </body>
        </html>`,
        "application/xhtml+xml",
      )

      const para1 = doc.getElementById("para01")
      const para2 = doc.getElementById("para02")

      if (!para1 || !para2) return

      const textNode1 = para1.firstChild
      const textNode2 = para2.firstChild

      if (!textNode1 || !textNode2) return

      // Generate a range with extensions
      const rangeCfi = generate(
        {
          start: { node: textNode1, offset: 0 },
          end: { node: textNode2, offset: 8 },
        },
        {
          extensions: {
            "vnd.test.reason": ["bookmark"],
            "vnd.test.created": ["2023-06-15T12:30:45Z"],
          },
        },
      )

      expect(rangeCfi).toBe(
        "epubcfi(/2[body01],/2[para01]/1:0[;vnd.test.reason=bookmark;vnd.test.created=2023-06-15T12:30:45Z],/4[para02]/1:8[;vnd.test.reason=bookmark;vnd.test.created=2023-06-15T12:30:45Z])",
      )
      expect(
        collapse(parse(rangeCfi), { to: "end" }).offset?.extensions,
      ).toEqual({
        "vnd.test.reason": ["bookmark"],
        "vnd.test.created": ["2023-06-15T12:30:45Z"],
      })
    })

    it("should escape the special characters of a parameter, and write its values as a list", () => {
      const doc = new DOMParser().parseFromString(
        `<html xmlns="http://www.w3.org/1999/xhtml"><body><p id="para01">Text</p></body></html>`,
        "application/xhtml+xml",
      )
      const paragraph = doc.getElementById("para01")
      if (!paragraph) throw new Error("No paragraph")

      const cfi = generate(paragraph, {
        extensions: { "vnd.test.query": ["a=b,c", "100%", "d"] },
      })

      expect(cfi).toBe("epubcfi(/2/2[para01;vnd.test.query=a^=b^,c,100%,d])")
      expect(collapse(parse(cfi)).steps.at(-1)?.at(-1)?.extensions).toEqual({
        "vnd.test.query": ["a=b,c", "100%", "d"],
      })
    })
  })

  describe("indirection", () => {
    it("should generate a CFI with spine itemref reference", () => {
      const parser = new DOMParser()
      const doc = parser.parseFromString(
        `<html xmlns="http://www.w3.org/1999/xhtml">
            <body id="body01">
              <p id="para01">First paragraph.</p>
              <p id="para02">Second paragraph.</p>
            </body>
          </html>`,
        "application/xhtml+xml",
      )
      const para1 = doc.getElementById("para01")

      const cfi = generate({
        // biome-ignore lint/style/noNonNullAssertion: TODO
        node: para1!,
        spineIndex: 1,
        spineId: "chap01ref",
      })
      expect(cfi).toBe("epubcfi(/6/4[chap01ref]!/2[body01]/2[para01])")
    })

    it("should generate a CFI with spine itemref reference and offset", () => {
      const parser = new DOMParser()
      const doc = parser.parseFromString(
        `<html xmlns="http://www.w3.org/1999/xhtml">
            <body id="body01">
              <p id="para01">First paragraph.</p>
              <p id="para02">Second paragraph.</p>
            </body>
          </html>`,
        "application/xhtml+xml",
      )
      const para1 = doc.getElementById("para01")

      const cfi = generate({
        node: para1?.firstChild,
        offset: 5,
        spineIndex: 1,
        spineId: "chap01ref",
      })
      expect(cfi).toBe("epubcfi(/6/4[chap01ref]!/2[body01]/2[para01]/1:5)")
    })

    it("should generate a range CFI with spine itemref reference", () => {
      const parser = new DOMParser()
      const doc = parser.parseFromString(
        `<html xmlns="http://www.w3.org/1999/xhtml">
          <body id="body01">
            <p id="para01">First paragraph.</p>
            <p id="para02">Second paragraph.</p>
          </body>
        </html>`,
        "application/xhtml+xml",
      )

      const para1 = doc.getElementById("para01")
      const para2 = doc.getElementById("para02")

      if (!para1 || !para2) return

      const textNode1 = para1.firstChild
      const textNode2 = para2.firstChild

      if (!textNode1 || !textNode2) return

      const cfi = generate({
        start: {
          node: textNode1,
          offset: 0,
          spineIndex: 1,
          spineId: "chap01ref",
        },
        end: {
          node: textNode2,
          offset: 8,
        },
      })
      expect(cfi).toBe(
        "epubcfi(/6/4[chap01ref]!/2[body01],/2[para01]/1:0,/4[para02]/1:8)",
      )
    })

    it("should generate a CFI with spine itemref reference and extensions", () => {
      const div = document.createElement("div")
      div.id = "test"
      document.body.appendChild(div)

      const cfi = generate(
        {
          node: div,
          spineIndex: 1,
          spineId: "chap01ref",
        },
        {
          extensions: {
            "vnd.example.param": ["value"],
          },
        },
      )
      expect(cfi).toBe(
        "epubcfi(/6/4[chap01ref]!/4/2[test;vnd.example.param=value])",
      )

      document.body.removeChild(div)
    })
  })

  describe("spine item generation", () => {
    it("should generate a CFI for a spine item without a node", () => {
      const cfi = generate({
        spineIndex: 1,
        spineId: "chap01ref",
      })
      expect(cfi).toBe("epubcfi(/6/4[chap01ref]!)")
    })

    it("should generate a CFI for a spine item without an ID", () => {
      const cfi = generate({
        spineIndex: 2,
      })
      expect(cfi).toBe("epubcfi(/6/6!)")
    })

    it("should generate a CFI for a spine item without an ID but with extensions", () => {
      const cfi = generate(
        {
          spineIndex: 2,
        },
        {
          extensions: {
            "vnd.example": ["test"],
          },
        },
      )
      expect(cfi).toBe("epubcfi(/6/6[;vnd.example=test]!)")
    })

    it("should generate a CFI for a spine item with extensions", () => {
      const cfi = generate(
        {
          spineIndex: 0,
          spineId: "titlepage",
        },
        {
          extensions: {
            "vnd.example": ["test"],
          },
        },
      )
      expect(cfi).toBe("epubcfi(/6/2[titlepage;vnd.example=test]!)")
    })
  })
})
