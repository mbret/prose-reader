import { beforeEach, describe, expect, it } from "vitest"
import { parse } from "./parse.ts"
import { resolve } from "./resolve.ts"

describe("EPUB CFI Resolve", () => {
  let _document: Document

  beforeEach(() => {
    // Create a new document for each test
    _document = new Document()

    // Create a simple document structure
    const html = _document.createElement("html")
    const body = _document.createElement("body")
    body.id = "body01"

    const div = _document.createElement("div")
    div.id = "content"

    const p1 = _document.createElement("p")
    p1.id = "chap01ref"
    p1.textContent = "This is paragraph 1"

    const p2 = _document.createElement("p")
    p2.id = "chap02ref"
    p2.textContent = "This is paragraph 2"

    div.appendChild(p1)
    div.appendChild(p2)
    body.appendChild(div)
    html.appendChild(body)
    _document.appendChild(html)
  })

  describe("resolve", () => {
    it("should resolve a simple CFI to a node", () => {
      const parser = new DOMParser()
      const doc = parser.parseFromString(
        `<html xmlns="http://www.w3.org/1999/xhtml">
            <body>
                <div id="content">
                    <p id="chap01ref">This is paragraph 1</p>
                    <p id="chap02ref">This is paragraph 2</p>
                </div>
            </body>
        </html>`,
        "application/xhtml+xml",
      )
      const cfi = "epubcfi(/4/2[chap01ref])"
      const result = resolve(cfi, doc)

      expect(result.isRange).toBe(false)
      expect(result.node).toBe(doc.getElementById("chap01ref"))
    })

    it("should resolve a CFI with character offset", () => {
      const cfi = "epubcfi(/4/2[chap01ref]/1:5)"
      const result = resolve(cfi, _document)
      const chap01ref = _document.getElementById("chap01ref")

      expect(result.isRange).toBe(false)
      // According to the CFI spec, the result should be a text node within the element
      expect(chap01ref).not.toBeNull()
      // biome-ignore lint/style/noNonNullAssertion: TODO
      expect(result.node).toBe(chap01ref!.childNodes[0])
      expect(result.offset).toBe(5)
    })

    it("should resolve a CFI with element ID", () => {
      const parser = new DOMParser()
      const doc = parser.parseFromString(
        `<html xmlns="http://www.w3.org/1999/xhtml">
            <body>
                <div id="content">
                    <p id="chap01ref">This is paragraph 1</p>
                    <p id="chap02ref">This is paragraph 2</p>
                </div>
            </body>
        </html>`,
        "application/xhtml+xml",
      )
      const cfi = "epubcfi(/4/2[chap01ref]/2[chap02ref])"
      const result = resolve(cfi, doc)

      expect(result.isRange).toBe(false)
      expect(result.node).toBe(doc.getElementById("chap02ref"))
    })

    it("should resolve a temporal offset to the element it is in", () => {
      const result = resolve("/4/2[chap01ref]~10", _document)

      expect(result.isRange).toBe(false)
      expect(result.node).toBe(_document.getElementById("chap01ref"))
    })

    /**
     * An assertion right after the step of a text node parses as the ID of that
     * step, and some tools write a text assertion there. Only an element has an
     * ID.
     */
    it("should not look up the ID of a character data step", () => {
      const chap01ref = _document.getElementById("chap01ref")
      const result = resolve(
        "epubcfi(/4/2/2[chap01ref]/1[chap02ref])",
        _document,
      )

      expect(result.node).toBe(chap01ref?.firstChild)
    })

    it("should return null for invalid CFIs", () => {
      const cfi = "epubcfi(/invalid/cfi)"
      const result = resolve(cfi, _document)

      expect(result.node).toBeNull()
      expect(result.isRange).toBe(false)
    })

    it("should throw on error if throwOnError is true", () => {
      const cfi = "epubcfi(/invalid/cfi)"

      expect(() => {
        resolve(cfi, _document, { throwOnError: true })
      }).toThrow()
    })
  })

  describe("resolveParsed", () => {
    it("should resolve a parsed CFI to a node", () => {
      const parsed = parse("epubcfi(/4/2[chap01ref])")
      const result = resolve(parsed, _document)

      expect(result.isRange).toBe(false)
      expect(result.node).toBe(_document.getElementById("chap01ref"))
    })
  })

  describe("text node handling", () => {
    it("should handle virtual positions", () => {
      const parser = new DOMParser()
      const doc = parser.parseFromString(
        `<html xmlns="http://www.w3.org/1999/xhtml">
          <body id="body01">
            <p id="para01">Text in paragraph</p>
          </body>
        </html>`,
        "application/xhtml+xml",
      )

      // Before first element (virtual position)
      const cfiBeforeFirst = "epubcfi(/4[body01]/0)"
      const result1 = resolve(cfiBeforeFirst, doc, { asRange: true })
      expect(result1.isRange).toBe(true)
      expect(result1.node instanceof Range).toBe(true)

      // After last element (virtual position)
      const cfiAfterLast = "epubcfi(/4[body01]/4)"
      const result2 = resolve(cfiAfterLast, doc, { asRange: true })
      expect(result2.isRange).toBe(true)
      expect(result2.node instanceof Range).toBe(true)
    })

    it.each([
      { cfi: "epubcfi(/4/2/0)", offset: 0 },
      { cfi: "epubcfi(/4/2/6)", offset: 4 },
    ])("resolves $cfi to a boundary in its parent", ({ cfi, offset }) => {
      const doc = new DOMParser().parseFromString(
        '<html xmlns="http://www.w3.org/1999/xhtml"><head/><body><div id="content">before<p>one</p><p>two</p>after</div></body></html>',
        "application/xhtml+xml",
      )
      const parent = doc.getElementById("content")
      const point = resolve(cfi, doc)
      const range = resolve(cfi, doc, { asRange: true })

      expect(point).toEqual({ node: parent, offset, isRange: false })
      expect(resolve(cfi, doc, { throwOnError: true })).toEqual(point)
      expect(range.offset).toBe(offset)
      expect(range.node?.startContainer).toBe(parent)
      expect(range.node?.startOffset).toBe(offset)
      expect(range.node?.collapsed).toBe(true)
    })
  })

  describe("extension parameters", () => {
    it("should resolve a CFI with extension parameters", () => {
      const parser = new DOMParser()
      const doc = parser.parseFromString(
        `<html xmlns="http://www.w3.org/1999/xhtml">
          <body id="body01">
            <p id="para01">Paragraph with extensions</p>
          </body>
        </html>`,
        "application/xhtml+xml",
      )

      // CFI with extension parameters
      const cfi =
        "epubcfi(/4[body01]/2[para01;vnd.test.timestamp=2023-05-01;vnd.test.user=test_user])"
      const result = resolve(cfi, doc)

      expect(result.node).toBe(doc.getElementById("para01"))
    })
  })

  describe("indirection handling", () => {
    it("should handle indirection-only CFIs", () => {
      const parser = new DOMParser()
      const doc = parser.parseFromString(
        `<html xmlns="http://www.w3.org/1999/xhtml">
          <body id="body01">
            <p id="cover">Cover page</p>
          </body>
        </html>`,
        "application/xhtml+xml",
      )

      const cfi = "epubcfi(/6/2[cover]!)"
      const result = resolve(cfi, doc)

      expect(result.node).toBeNull()
      expect(result.isRange).toBe(false)
    })

    /**
     * An offset right after an indirection is a point in the resource itself,
     * such as an image, and at no node of a document.
     */
    it.each(["epubcfi(/6/2[cover]!:10)", "epubcfi(/6/2[cover]!@50:50)"])(
      "should resolve %s to no node",
      (cfi) => {
        expect(resolve(cfi, _document)).toEqual({ node: null, isRange: false })
      },
    )

    it("should not resolve a range that ends at the resource of an indirection", () => {
      const cfi = "epubcfi(/4,/2[chap01ref]/1:0,/2!)"

      expect(resolve(cfi, _document)).toEqual({ node: null, isRange: false })
      expect(() => resolve(cfi, _document, { throwOnError: true })).toThrow(
        /start or end of the CFI range/,
      )
    })
  })
})
