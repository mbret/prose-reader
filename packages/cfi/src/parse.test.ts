import { describe, expect, it } from "vitest"
import { type CfiOffset, parse } from "./parse.ts"

describe("EPUB CFI Parser", () => {
  describe("parse", () => {
    it("should parse a simple CFI", () => {
      const cfi = "epubcfi(/4[body01]/16[svgimg])"
      const parsed = parse(cfi)

      expect(parsed).toEqual({
        steps: [
          [
            { index: 4, id: "body01" },
            { index: 16, id: "svgimg" },
          ],
        ],
      })
    })

    it("should parse a CFI with character offset", () => {
      const cfi = "epubcfi(/4[body01]/10[para05]/2:3)"
      const parsed = parse(cfi)

      expect(parsed).toEqual({
        steps: [
          [
            { index: 4, id: "body01" },
            { index: 10, id: "para05" },
            { index: 2 },
          ],
        ],
        offset: { character: 3 },
      })
    })

    it("should parse a CFI with temporal offset", () => {
      const cfi = "epubcfi(/4[body01]/16[svgimg]~12.5)"
      const parsed = parse(cfi)

      expect(parsed).toEqual({
        steps: [
          [
            { index: 4, id: "body01" },
            { index: 16, id: "svgimg" },
          ],
        ],
        offset: { temporal: 12.5 },
      })
    })

    it("should parse a CFI with spatial offset", () => {
      const cfi = "epubcfi(/4[body01]/16[svgimg]@12.5:34.7)"
      const parsed = parse(cfi)

      expect(parsed).toEqual({
        steps: [
          [
            { index: 4, id: "body01" },
            { index: 16, id: "svgimg" },
          ],
        ],
        offset: { spatial: [12.5, 34.7] },
      })
    })

    it("should parse a CFI with a temporal and a spatial offset", () => {
      expect(parse("epubcfi(/4/16~12.5@10:20)")).toEqual({
        steps: [[{ index: 4 }, { index: 16 }]],
        offset: { temporal: 12.5, spatial: [10, 20] },
      })
    })

    it.each([
      ["~0", { temporal: 0 }],
      ["~0.5", { temporal: 0.5 }],
      ["~10.05", { temporal: 10.05 }],
      ["@0:100", { spatial: [0, 100] }],
    ])("should parse the zeros of the offset %s", (writtenOffset, offset) => {
      expect(parse(`epubcfi(/4/2${writtenOffset})`)).toEqual({
        steps: [[{ index: 4 }, { index: 2 }]],
        offset,
      })
    })

    /**
     * A path ends at one offset (EPUB CFI 2.2): a character offset, or a
     * temporal offset, a spatial offset or both.
     */
    it("should type an offset as one kind of position", () => {
      const offsets: CfiOffset[] = [
        { character: 3 },
        { temporal: 12.5 },
        { spatial: [10, 20] },
        { temporal: 12.5, spatial: [10, 20], side: "b" },
        // @ts-expect-error a character offset goes with no other offset
        { character: 3, temporal: 12.5 },
        // @ts-expect-error a character offset goes with no other offset
        { character: 3, spatial: [10, 20] },
        // @ts-expect-error an offset has a position
        { side: "b" },
        // @ts-expect-error a side bias is "a" or "b"
        { character: 3, side: "x" },
        // @ts-expect-error a text assertion has two values at most
        { character: 3, text: ["before", "after", "more"] },
        // @ts-expect-error a text assertion follows a character offset
        { temporal: 12.5, text: ["before"] },
        // @ts-expect-error a text assertion follows a character offset
        { spatial: [10, 20], text: ["before"] },
      ]

      // The type check is the test: the values only exist to be checked.
      expect(offsets).toHaveLength(11)
    })

    it("should parse a CFI with side bias", () => {
      const cfi = "epubcfi(/4[body01]/10[para05]/2:3[;s=b])"
      const parsed = parse(cfi)

      expect(parsed).toEqual({
        steps: [
          [
            { index: 4, id: "body01" },
            { index: 10, id: "para05" },
            { index: 2 },
          ],
        ],
        offset: { character: 3, side: "b" },
      })
    })

    /**
     * EPUB CFI 3.1.9 writes a side bias in the assertion after a step too, as
     * in `/2[;s=b]`, when the CFI ends at an element.
     */
    it("should parse the side bias of a step", () => {
      expect(parse("epubcfi(/4/2[;s=b])")).toEqual({
        steps: [[{ index: 4 }, { index: 2, side: "b" }]],
      })
      expect(parse("epubcfi(/4/2[para05;s=a])")).toEqual({
        steps: [[{ index: 4 }, { index: 2, id: "para05", side: "a" }]],
      })
    })

    it("should parse a CFI with text assertion", () => {
      expect(parse("epubcfi(/4[body01]/10[para05]/2:3[Hello,World])")).toEqual({
        steps: [
          [
            { index: 4, id: "body01" },
            { index: 10, id: "para05" },
            { index: 2 },
          ],
        ],
        offset: { character: 3, text: ["Hello", "World"] },
      })
    })

    /** An assertion after a step is its ID (EPUB CFI 3.1.2), even when it looks like text. */
    it.each([
      ["with a space", "epubcfi(/6/4[chap 01]!/4)", "chap 01"],
      [
        "of 50 characters or more",
        `epubcfi(/6/4[${"a".repeat(60)}]!/4)`,
        "a".repeat(60),
      ],
      ["with a comma that is not escaped", "epubcfi(/6/4[a,b]!/4)", "a,b"],
    ])(
      "should parse the assertion after a step as its ID, %s",
      (_, cfi, id) => {
        expect(parse(cfi)).toEqual({
          steps: [[{ index: 6 }, { index: 4, id }], [{ index: 4 }]],
        })
      },
    )

    /**
     * A text assertion is the text of the document. `generate` writes it as it
     * is, with its spaces, and escapes a comma in it.
     */
    it("should parse a text assertion as it was written, with its escaped commas and spaces", () => {
      expect(parse("epubcfi(/4/2/1:3[ said^, then ,next])")).toEqual({
        steps: [[{ index: 4 }, { index: 2 }, { index: 1 }]],
        offset: { character: 3, text: [" said, then ", "next"] },
      })
    })

    it("should parse a step whose assertion has only parameters as a step without an ID", () => {
      expect(parse("epubcfi(/4/2/1[;vnd.x=y])")).toEqual({
        steps: [
          [
            { index: 4 },
            { index: 2 },
            { index: 1, extensions: { "vnd.x": ["y"] } },
          ],
        ],
      })
    })

    it("should keep the parameters of a step apart from the parameters of its offset", () => {
      expect(parse("epubcfi(/4/2/1[;vnd.x=y]:3[;vnd.x=z])")).toEqual({
        steps: [
          [
            { index: 4 },
            { index: 2 },
            { index: 1, extensions: { "vnd.x": ["y"] } },
          ],
        ],
        offset: { character: 3, extensions: { "vnd.x": ["z"] } },
      })
    })

    /**
     * A text assertion is the document's text, which `generate` writes as it
     * is, line breaks included.
     */
    it("should parse a text assertion spanning lines", () => {
      expect(
        parse("epubcfi(/4[body01]/10[para05]/2:3[Hello\n\t\tWorld])"),
      ).toEqual({
        steps: [
          [
            { index: 4, id: "body01" },
            { index: 10, id: "para05" },
            { index: 2 },
          ],
        ],
        offset: { character: 3, text: ["Hello\n\t\tWorld"] },
      })
    })

    it("should parse a CFI that points at the resource of an indirection", () => {
      expect(parse("epubcfi(/6/4[chap01ref]!)")).toEqual({
        steps: [[{ index: 6 }, { index: 4, id: "chap01ref" }], []],
      })
    })

    /**
     * An indirection can be followed by an offset alone (EPUB CFI 2.2,
     * `redirected_path`), such as a point in an image of the spine.
     */
    it.each([
      ["a character offset", "epubcfi(/6/4!:10)", { character: 10 }],
      ["a spatial offset", "epubcfi(/6/4!@50:50)", { spatial: [50, 50] }],
    ])("should parse %s right after an indirection", (_, cfi, offset) => {
      expect(parse(cfi)).toEqual({
        steps: [[{ index: 6 }, { index: 4 }], []],
        offset,
      })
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
        start: {
          steps: [[{ index: 2 }, { index: 1 }]],
          offset: { character: 1 },
        },
        end: { steps: [[{ index: 3 }]], offset: { character: 4 } },
      })
    })

    it("should parse the start and end of a range that are offsets of its parent path", () => {
      expect(parse("epubcfi(/6/4!/4/2/1,:100,:150)")).toEqual({
        parent: [
          [{ index: 6 }, { index: 4 }],
          [{ index: 4 }, { index: 2 }, { index: 1 }],
        ],
        start: { steps: [[]], offset: { character: 100 } },
        end: { steps: [[]], offset: { character: 150 } },
      })
    })

    it("should parse the assertion of a range's start and end that are offsets", () => {
      const parsed = parse("epubcfi(/6/4!/4/2/1,:3[;vnd.x=y],:9[a,b])")

      expect(parsed).toMatchObject({
        start: { offset: { character: 3, extensions: { "vnd.x": ["y"] } } },
        end: { offset: { character: 9, text: ["a", "b"] } },
      })
    })

    it("should parse a range whose start and end repeat the last step of its parent path", () => {
      expect(parse("epubcfi(/6/4!/4,/2[p1]/1:0,/4[p2]:0)")).toEqual({
        parent: [[{ index: 6 }, { index: 4 }], [{ index: 4 }]],
        start: {
          steps: [[{ index: 2, id: "p1" }, { index: 1 }]],
          offset: { character: 0 },
        },
        end: { steps: [[{ index: 4, id: "p2" }]], offset: { character: 0 } },
      })
    })

    it("should parse a range whose start and end step into another document", () => {
      expect(parse("epubcfi(/6/4,!/4/1:0,!/4/1:5)")).toEqual({
        parent: [[{ index: 6 }, { index: 4 }]],
        start: {
          steps: [[], [{ index: 4 }, { index: 1 }]],
          offset: { character: 0 },
        },
        end: {
          steps: [[], [{ index: 4 }, { index: 1 }]],
          offset: { character: 5 },
        },
      })
    })

    it("should parse a range whose start is empty", () => {
      expect(parse("epubcfi(/6/4!/4/10,,/3:4)")).toEqual({
        parent: [
          [{ index: 6 }, { index: 4 }],
          [{ index: 4 }, { index: 10 }],
        ],
        start: { steps: [[]] },
        end: { steps: [[{ index: 3 }]], offset: { character: 4 } },
      })
    })

    it("should parse a CFI with escaped characters", () => {
      const cfi = "epubcfi(/4[body^[01]/16[svg^]img])"
      const parsed = parse(cfi)

      expect(parsed).toEqual({
        steps: [
          [
            { index: 4, id: "body[01" },
            { index: 16, id: "svg]img" },
          ],
        ],
      })
    })

    it("should parse a CFI with extensions while preserving text and ids", () => {
      const cfi =
        "epubcfi(/4[body01]/10[para05;vnd.foo=bar]/3:10[foobar;vnd.foo=bar])"
      const parsed = parse(cfi)

      expect(parsed).toEqual({
        steps: [
          [
            { index: 4, id: "body01" },
            { index: 10, id: "para05", extensions: { "vnd.foo": ["bar"] } },
            { index: 3 },
          ],
        ],
        offset: {
          character: 10,
          text: ["foobar"],
          extensions: { "vnd.foo": ["bar"] },
        },
      })
    })
  })

  describe("extensions", () => {
    it("should parse a CFI with extension parameters", () => {
      const cfi =
        "epubcfi(/4[body01]/10[para05;vnd.test.param1=value1;vnd.test.param2=value2])"
      const parsed = parse(cfi)

      expect(parsed).toEqual({
        steps: [
          [
            {
              index: 4,
              id: "body01",
            },
            {
              index: 10,
              id: "para05",
              extensions: {
                "vnd.test.param1": ["value1"],
                "vnd.test.param2": ["value2"],
              },
            },
          ],
        ],
      })
    })

    it("should parse a CFI with mixed extensions and side bias", () => {
      const cfi =
        "epubcfi(/4[body01]/10[para05]/2:3[;s=b;vnd.test.param=value])"
      const parsed = parse(cfi)

      expect(parsed).toEqual({
        steps: [
          [
            { index: 4, id: "body01" },
            { index: 10, id: "para05" },
            { index: 2 },
          ],
        ],
        offset: {
          character: 3,
          side: "b",
          extensions: {
            "vnd.test.param": ["value"],
          },
        },
      })
    })

    it("should handle escaped characters in extension parameters", () => {
      const cfi =
        "epubcfi(/4[body01]/10[para05;vnd.test.param=value^,with^[special^]chars])"

      expect(parse(cfi)).toEqual({
        steps: [
          [
            { index: 4, id: "body01" },
            {
              index: 10,
              id: "para05",
              extensions: { "vnd.test.param": ["value,with[special]chars"] },
            },
          ],
        ],
      })
    })

    it("should parse the values of a parameter, split at each comma that is not escaped", () => {
      expect(parse("epubcfi(/4[body01;vnd.test.param=a,b^,c,d^=e])")).toEqual({
        steps: [
          [
            {
              index: 4,
              id: "body01",
              extensions: { "vnd.test.param": ["a", "b,c", "d=e"] },
            },
          ],
        ],
      })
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
      ["nothing inside epubcfi()", "epubcfi()", "to start with a step"],
      [
        "a space outside an assertion",
        "epubcfi(/6/4! /4/2)",
        'Unexpected character " "',
      ],
      [
        "an encoded character",
        "epubcfi(%2F6%2F4!%2F4)",
        "to start with a step",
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
        'Unexpected character "," after "/6/4!/4/2/1,:100,:150"',
      ],
      [
        "a range whose start does not end at a comma",
        "epubcfi(/6/4!/4,/2[a][b],/4)",
        'Unexpected character "[" after "/6/4!/4,/2[a]"',
      ],
      [
        "a range whose parent path ends at an offset",
        "epubcfi(/6/4!/4/2:3,/1:0,/1:5)",
        "parent path of the range",
      ],
      [
        "a path that starts with an offset",
        "epubcfi(:3)",
        "to start with a step",
      ],
      [
        "a path that starts with an indirection",
        "epubcfi(!/4)",
        "to start with a step",
      ],
      [
        "an indirection right after another",
        "epubcfi(/6/4!!/4)",
        'a step before "!"',
      ],
      [
        "an indirection after an offset",
        "epubcfi(/6/4:3!/4)",
        'Unexpected character "!" after "/6/4:3"',
      ],
      [
        "a step after an offset",
        "epubcfi(/4/2:3/1)",
        'Unexpected character "/" after "/4/2:3"',
      ],
      [
        "a character and a temporal offset",
        "epubcfi(/4/2:3~5)",
        'Unexpected character "~" after "/4/2:3"',
      ],
      [
        "a spatial offset before a temporal offset",
        "epubcfi(/4/2@1:2~5)",
        'Unexpected character "~" after "/4/2@1:2"',
      ],
      [
        "two spatial offsets",
        "epubcfi(/4/2@1:2@3:4)",
        'Unexpected character "@" after "/4/2@1:2"',
      ],
      [
        "a spatial offset with one coordinate",
        "epubcfi(/4/2@5)",
        "two coordinates",
      ],
      [
        "a spatial offset whose coordinates are not split by a colon",
        "epubcfi(/4/2@5@6)",
        "two coordinates",
      ],
      [
        "two assertions after a step",
        "epubcfi(/4/2[a][b])",
        'Unexpected character "[" after "/4/2[a]"',
      ],
      [
        "an assertion after nothing",
        "epubcfi(/6/4![a]/4)",
        'Unexpected character "[" after "/6/4!"',
      ],
      [
        "a text assertion with more than the text before and after the point",
        "epubcfi(/4/2/1:3[a,b,c])",
        "text before the point and the text after it",
      ],
      [
        "an escape outside an assertion",
        "epubcfi(/4^2)",
        'Unexpected character "^"',
      ],
      [
        "a parameter after the closing bracket of its assertion",
        "epubcfi(/2[p];vnd.x=y/1:3)",
        'Unexpected character ";"',
      ],
      [
        "a comma after the end of a range",
        "epubcfi(/6/4,/2:1,/2:3,)",
        'Unexpected character "," after "/6/4,/2:1,/2:3"',
      ],
      [
        "a range start that starts with an indirection after a parent path that ends at one",
        "epubcfi(/6/4!,!/4:1,!/4:3)",
        'a step before "!"',
      ],
      [
        "a second assertion after one whose parameter does not parse",
        "epubcfi(/4[;=x][y])",
        'Unexpected character "[" after "/4[;=x]"',
      ],
      [
        "a text assertion with three values before a parameter that does not parse",
        "epubcfi(/4/2/1:3[a,b,c;=x])",
        "at most",
      ],
      [
        "an assertion whose last bracket is escaped",
        "epubcfi(/4[;=x^])",
        '"]" to close an assertion',
      ],
    ])("should throw for %s", (_, cfi, reason) => {
      expect(() => parse(cfi)).toThrow(reason)
    })

    /** A number has no leading zero, and no zero at the end of its fraction (EPUB CFI 2.2). */
    it.each([
      ["a step", "epubcfi(/6/04!/4/2/1:3)", "/"],
      ["a character offset", "epubcfi(/6/4!/4/2/1:03)", ":"],
      ["a temporal offset", "epubcfi(/4/2~01.5)", "~"],
      ["the fraction of a spatial offset", "epubcfi(/4/2@50:12.50)", ":"],
    ])(
      "should throw for %s with a zero that the grammar refuses",
      (_, cfi, character) => {
        expect(() => parse(cfi)).toThrow(
          `Expected a number after "${character}", without extra zeros`,
        )
      },
    )

    /** EPUB CFI 3.1.8 */
    it.each([
      ["a spatial offset", "epubcfi(/6/4!/4/2@1:2[abc])"],
      ["a temporal offset", "epubcfi(/6/4!/4/2~1.5[abc])"],
      ["a temporal and a spatial offset", "epubcfi(/6/4!/4/2~1.5@1:2[,abc])"],
    ])("should throw for a text assertion after %s", (_, cfi) => {
      expect(() => parse(cfi)).toThrow(
        "text assertion to follow a character offset",
      )
    })

    /** EPUB CFI 3.1.9, and 3.4 for a range */
    it.each([
      ["on a step before the last one", "epubcfi(/6/4[;s=a]/2/1:3)"],
      ["on a step before an indirection", "epubcfi(/6/4[chap01;s=a]!/4/2)"],
      ["on a step before an offset", "epubcfi(/6/4!/4/2/1[;s=a]:3)"],
      ["in the parent path of a range", "epubcfi(/6/4!/4/2[;s=a],/1:3,/1:9)"],
      ["at the start of a range", "epubcfi(/6/4!/4/2/1,:3[;s=a],:9)"],
      ["at the end of a range", "epubcfi(/6/4!/4/2/1,:3,:9[a,b;s=b])"],
      ["at a step that ends a range", "epubcfi(/6/4!/4,/2,/4[;s=b])"],
    ])("should throw for a side bias %s", (_, cfi) => {
      expect(() => parse(cfi)).toThrow("side bias")
    })

    /**
     * EPUB CFI 4: a reading system ignores the parameters it cannot parse.
     * A parameter ends at the next `;` or `]` that is not escaped.
     */
    it.each([
      ["a parameter without its value", "epubcfi(/4[;vnd.a])", "epubcfi(/4)"],
      ["a parameter without its name", "epubcfi(/4[;=b])", "epubcfi(/4)"],
      [
        "an empty parameter",
        "epubcfi(/4[x;vnd.a=b;])",
        "epubcfi(/4[x;vnd.a=b])",
      ],
      [
        "a parameter with an empty value",
        "epubcfi(/4/2:3[x;vnd.a=])",
        "epubcfi(/4/2:3[x])",
      ],
      [
        "a parameter with an empty value after a comma",
        "epubcfi(/4/2:3[x;vnd.a=b,])",
        "epubcfi(/4/2:3[x])",
      ],
      [
        "a parameter with a space in its name",
        "epubcfi(/4/2/1:3[x;vnd a=b;vnd.b=c])",
        "epubcfi(/4/2/1:3[x;vnd.b=c])",
      ],
      [
        "a parameter with an empty value and an escaped bracket, between two that parse",
        "epubcfi(/4/2/1:3[x;vnd.a=1;vnd.c=,^];vnd.b=2])",
        "epubcfi(/4/2/1:3[x;vnd.a=1;vnd.b=2])",
      ],
      [
        "a parameter in a range start, whose values are split by a comma",
        "epubcfi(/6/4!/4,/2/1:1[;=a,b],/2/1:3)",
        "epubcfi(/6/4!/4,/2/1:1,/2/1:3)",
      ],
      [
        "a parameter with an escaped semicolon",
        "epubcfi(/4[x;=a^;b;vnd.b=2])",
        "epubcfi(/4[x;vnd.b=2])",
      ],
      [
        "a parameter before a side bias",
        "epubcfi(/4/2/1:3[;=x;s=b])",
        "epubcfi(/4/2/1:3[;s=b])",
      ],
      [
        "a parameter with a second = that is not escaped",
        "epubcfi(/4/2/1:3[x;vnd.a=b=c;vnd.b=2])",
        "epubcfi(/4/2/1:3[x;vnd.b=2])",
      ],
      [
        "a parameter with a comma in its name that is not escaped",
        "epubcfi(/4/2/1:3[x;vnd,a=b;vnd.b=2])",
        "epubcfi(/4/2/1:3[x;vnd.b=2])",
      ],
      [
        "a parameter with parentheses in its value that are not escaped",
        "epubcfi(/4/2/1:3[x;vnd.a=b(c);vnd.b=2])",
        "epubcfi(/4/2/1:3[x;vnd.b=2])",
      ],
      [
        "a parameter with a bracket in its value that is not escaped",
        "epubcfi(/4/2/1:3[x;vnd.b=2;vnd.a=b[c])",
        "epubcfi(/4/2/1:3[x;vnd.b=2])",
      ],
      [
        "a side bias that is neither before nor after",
        "epubcfi(/4/2/1:3[;s=x])",
        "epubcfi(/4/2/1:3)",
      ],
      [
        "a side bias with more than one value",
        "epubcfi(/4/2/1:3[;s=a,b])",
        "epubcfi(/4/2/1:3)",
      ],
    ])("should ignore %s, and keep the rest of the CFI", (_, cfi, readAs) => {
      expect(parse(cfi)).toEqual(parse(readAs))
    })

    it.each([
      [
        "an ID that ends with an escaped caret",
        "epubcfi(/4[a^^]/2)",
        { steps: [[{ index: 4, id: "a^" }, { index: 2 }]] },
      ],
      [
        "a parameter value that ends with an escaped caret",
        "epubcfi(/4[x;vnd.a=b^^;vnd.b=2])",
        {
          steps: [
            [
              {
                index: 4,
                id: "x",
                extensions: { "vnd.a": ["b^"], "vnd.b": ["2"] },
              },
            ],
          ],
        },
      ],
      [
        "an ID with an escaped semicolon",
        "epubcfi(/4[a^;b])",
        { steps: [[{ index: 4, id: "a;b" }]] },
      ],
      [
        "an ID before a parameter without an =",
        "epubcfi(/4[a;b])",
        { steps: [[{ index: 4, id: "a" }]] },
      ],
      [
        "a text assertion with an escaped semicolon",
        "epubcfi(/4/2:3[a^;b,c])",
        {
          steps: [[{ index: 4 }, { index: 2 }]],
          offset: { character: 3, text: ["a;b", "c"] },
        },
      ],
      [
        "characters outside the basic plane, before, in and after assertions",
        "epubcfi(/4[😀]/2[é😀^]x]:3[😀,😀b;vnd.😀=😀])",
        {
          steps: [
            [
              { index: 4, id: "😀" },
              { index: 2, id: "é😀]x" },
            ],
          ],
          offset: {
            character: 3,
            text: ["😀", "😀b"],
            extensions: { "vnd.😀": ["😀"] },
          },
        },
      ],
    ])("should read %s", (_, cfi, parsed) => {
      expect(parse(cfi)).toEqual(parsed)
    })

    it("should read the special characters that a parameter escapes", () => {
      expect(parse("epubcfi(/4/2/1:3[x;vnd^,a^(1^)=b^=c,d^[e^]^;])")).toEqual({
        steps: [[{ index: 4 }, { index: 2 }, { index: 1 }]],
        offset: {
          character: 3,
          text: ["x"],
          extensions: { "vnd,a(1)": ["b=c", "d[e];"] },
        },
      })
    })

    it("should read a CFI with whitespace around it", () => {
      expect(parse(" epubcfi(/6/4!/4/2)\n")).toEqual(
        parse("epubcfi(/6/4!/4/2)"),
      )
    })
  })
})
