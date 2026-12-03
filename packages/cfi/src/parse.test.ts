import { describe, expect, it } from "vitest"
import { parse } from "./parse.ts"

describe("EPUB CFI Parser", () => {
  describe("parse", () => {
    it("should parse a simple CFI", () => {
      const cfi = "epubcfi(/4[body01]/16[svgimg])"
      const parsed = parse(cfi)

      expect(parsed).toEqual([
        [
          { index: 4, id: "body01" },
          { index: 16, id: "svgimg" },
        ],
      ])
    })

    it("should parse a CFI with character offset", () => {
      const cfi = "epubcfi(/4[body01]/10[para05]/2:3)"
      const parsed = parse(cfi)

      expect(parsed).toEqual([
        [
          { index: 4, id: "body01" },
          { index: 10, id: "para05" },
          { index: 2, offset: 3 },
        ],
      ])
    })

    it("should parse a CFI with temporal offset", () => {
      const cfi = "epubcfi(/4[body01]/16[svgimg]~12.5)"
      const parsed = parse(cfi)

      expect(parsed).toEqual([
        [
          { index: 4, id: "body01" },
          { index: 16, id: "svgimg", temporal: 12.5 },
        ],
      ])
    })

    it("should parse a CFI with spatial offset", () => {
      const cfi = "epubcfi(/4[body01]/16[svgimg]@12.5:34.7)"
      const parsed = parse(cfi)

      expect(parsed).toEqual([
        [
          { index: 4, id: "body01" },
          { index: 16, id: "svgimg", spatial: [12.5, 34.7] },
        ],
      ])
    })

    it("should parse a CFI with side bias", () => {
      const cfi = "epubcfi(/4[body01]/10[para05]/2:3[;s=b])"
      const parsed = parse(cfi)

      expect(parsed).toEqual([
        [
          { index: 4, id: "body01" },
          { index: 10, id: "para05" },
          { index: 2, offset: 3, side: "b" },
        ],
      ])
    })

    it("should parse a CFI with text assertion", () => {
      const cfi = "epubcfi(/4[body01]/10[para05]/2[Hello World])"
      const parsed = parse(cfi)

      expect(parsed).toEqual([
        [
          { index: 4, id: "body01" },
          { index: 10, id: "para05" },
          { index: 2, text: ["Hello World"] },
        ],
      ])

      expect(parse("epubcfi(/4[body01]/10[para05]/2:3[Hello,World])")).toEqual([
        [
          { index: 4, id: "body01" },
          { index: 10, id: "para05" },
          { index: 2, offset: 3, text: ["Hello", "World"] },
        ],
      ])
    })

    /**
     * A text assertion is the text of the document. `generate` writes it as it
     * is, with its spaces, and escapes a comma in it.
     */
    it("should parse a text assertion as it was written, with its escaped commas and spaces", () => {
      expect(parse("epubcfi(/4/2/1:3[ said^, then ,next])")).toEqual([
        [
          { index: 4 },
          { index: 2 },
          { index: 1, offset: 3, text: [" said, then ", "next"] },
        ],
      ])
    })

    it("should parse a step whose assertion has only parameters as a step without an ID", () => {
      expect(parse("epubcfi(/4/2/1[;vnd.x=y])")).toEqual([
        [
          { index: 4 },
          { index: 2 },
          { index: 1, extensions: { "vnd.x": "y" } },
        ],
      ])
    })

    /**
     * A text assertion is the document's text, which `generate` writes as it
     * is, line breaks included.
     */
    it("should parse a text assertion spanning lines", () => {
      expect(
        parse("epubcfi(/4[body01]/10[para05]/2:3[Hello\n\t\tWorld])"),
      ).toEqual([
        [
          { index: 4, id: "body01" },
          { index: 10, id: "para05" },
          { index: 2, offset: 3, text: ["Hello\n\t\tWorld"] },
        ],
      ])
    })

    it("should parse a CFI range", () => {
      const cfi = "epubcfi(/4[body01]/10[para05],/2/1:1,/3:4)"
      const parsed = parse(cfi)

      expect(parsed).toEqual({
        parent: [
          [
            { index: 4, id: "body01" },
            { index: 10, id: "para05" },
          ],
        ],
        start: [[{ index: 2 }, { index: 1, offset: 1 }]],
        end: [[{ index: 3, offset: 4 }]],
      })
    })

    it("should parse the start and end of a range that are offsets of its parent path", () => {
      expect(parse("epubcfi(/6/4!/4/2/1,:100,:150)")).toEqual({
        parent: [
          [{ index: 6 }, { index: 4 }],
          [{ index: 4 }, { index: 2 }, { index: 1 }],
        ],
        start: { offset: 100 },
        end: { offset: 150 },
      })
    })

    it("should parse the assertion of a range's start and end that are offsets", () => {
      const parsed = parse("epubcfi(/6/4!/4/2/1,:3[;vnd.x=y],:9[a,b;s=b])")

      expect(parsed).toMatchObject({
        start: { offset: 3, extensions: { "vnd.x": "y" } },
        end: { offset: 9, text: ["a", "b"], side: "b" },
      })
    })

    it("should parse a range whose start and end repeat the last step of its parent path", () => {
      expect(parse("epubcfi(/6/4!/4,/2[p1]/1:0,/4[p2]:0)")).toEqual({
        parent: [[{ index: 6 }, { index: 4 }], [{ index: 4 }]],
        start: [
          [
            { index: 2, id: "p1" },
            { index: 1, offset: 0 },
          ],
        ],
        end: [[{ index: 4, id: "p2", offset: 0 }]],
      })
    })

    it("should parse a range whose start and end step into another document", () => {
      expect(parse("epubcfi(/6/4,!/4/1:0,!/4/1:5)")).toEqual({
        parent: [[{ index: 6 }, { index: 4 }]],
        start: [[], [{ index: 4 }, { index: 1, offset: 0 }]],
        end: [[], [{ index: 4 }, { index: 1, offset: 5 }]],
      })
    })

    it("should parse a range whose start is empty", () => {
      expect(parse("epubcfi(/6/4!/4/10,,/3:4)")).toEqual({
        parent: [
          [{ index: 6 }, { index: 4 }],
          [{ index: 4 }, { index: 10 }],
        ],
        start: [[]],
        end: [[{ index: 3, offset: 4 }]],
      })
    })

    it("should parse a CFI with escaped characters", () => {
      const cfi = "epubcfi(/4[body^[01]/16[svg^]img])"
      const parsed = parse(cfi)

      expect(parsed).toEqual([
        [
          { index: 4, id: "body[01" },
          { index: 16, id: "svg]img" },
        ],
      ])
    })

    it("should parse a CFI with extensions while preserving text and ids", () => {
      const cfi =
        "epubcfi(/4[body01]/10[para05;vnd.foo=bar]/3:10[foobar;vnd.foo=bar])"
      const parsed = parse(cfi)

      expect(parsed).toEqual([
        [
          { index: 4, id: "body01" },
          { index: 10, id: "para05", extensions: { "vnd.foo": "bar" } },
          {
            index: 3,
            offset: 10,
            text: ["foobar"],
            extensions: { "vnd.foo": "bar" },
          },
        ],
      ])
    })
  })

  describe("extensions", () => {
    it("should parse a CFI with extension parameters", () => {
      const cfi =
        "epubcfi(/4[body01]/10[para05;vnd.test.param1=value1;vnd.test.param2=value2])"
      const parsed = parse(cfi)

      expect(parsed).toEqual([
        [
          {
            index: 4,
            id: "body01",
          },
          {
            index: 10,
            id: "para05",
            extensions: {
              "vnd.test.param1": "value1",
              "vnd.test.param2": "value2",
            },
          },
        ],
      ])
    })

    it("should parse a CFI with mixed extensions and side bias", () => {
      const cfi =
        "epubcfi(/4[body01]/10[para05]/2:3[;s=b;vnd.test.param=value])"
      const parsed = parse(cfi)

      expect(parsed).toEqual([
        [
          { index: 4, id: "body01" },
          { index: 10, id: "para05" },
          {
            index: 2,
            offset: 3,
            side: "b",
            extensions: {
              "vnd.test.param": "value",
            },
          },
        ],
      ])
    })

    it("should handle escaped characters in extension parameters", () => {
      const cfi =
        "epubcfi(/4[body01]/10[para05;vnd.test.param=value^,with^[special^]chars])"
      const parsed = parse(cfi)

      if (Array.isArray(parsed) && parsed[0]?.[1]) {
        expect(parsed[0][1].extensions).toBeDefined()
        expect(parsed[0][1].extensions?.["vnd.test.param"]).toBe(
          "value,with[special]chars",
        )
      }
    })
  })

  /**
   * A saved value gone corrupted can still read partly like a CFI. Read
   * partly, it would name a place it never named.
   */
  describe("a string only partly a CFI", () => {
    it.each([
      [
        "text after the closing parenthesis",
        "epubcfi(/6/2!)junk",
        'to end with the ")"',
      ],
      ["an epubcfi( never closed", "epubcfi(/6/14!/4/2", 'to end with the ")"'],
      ["nothing inside epubcfi()", "epubcfi()", "Failed to tokenize"],
      [
        "a space outside an assertion",
        "epubcfi(/6/4! /4/2)",
        'Unexpected character " "',
      ],
      [
        "an encoded character",
        "epubcfi(%2F6%2F4!%2F4)",
        'Unexpected character "%"',
      ],
      [
        "a step without its number",
        "epubcfi(/6//4)",
        'Expected a number after "/"',
      ],
      [
        "a character offset without its number",
        "epubcfi(/6/4!/4/2/1:)",
        'Expected a number after ":"',
      ],
      [
        "a temporal offset that is not a number",
        "epubcfi(/4~1.2.3)",
        'Expected a number after "~"',
      ],
      [
        "an assertion never closed",
        "epubcfi(/6/4[chap01!/4/2)",
        'Expected "]" to close an assertion',
      ],
      [
        "a range with a start and no end",
        "epubcfi(/6/4!/4/2/1,:100)",
        "to have one start and one end",
      ],
      [
        "a range with a boundary more than its start and end",
        "epubcfi(/6/4!/4/2/1,:100,:150,:200)",
        "to have one start and one end",
      ],
    ])("should throw for %s", (_, cfi, reason) => {
      expect(() => parse(cfi)).toThrow(reason)
    })

    it("should read a CFI with whitespace around it", () => {
      expect(parse(" epubcfi(/6/4!/4/2)\n")).toEqual(
        parse("epubcfi(/6/4!/4/2)"),
      )
    })
  })
})
