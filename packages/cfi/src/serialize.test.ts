import { describe, expect, it } from "vitest"
import { type CfiExtensions, parse } from "./parse.ts"
import { serialize } from "./serialize.ts"

describe("EPUB CFI Serializer", () => {
  describe("serialize", () => {
    it("should serialize a simple CFI", () => {
      const cfi = "epubcfi(/4[body01]/16[svgimg])"
      const parsed = parse(cfi)
      expect(serialize(parsed)).toBe(cfi)
    })

    it("should serialize a CFI with character offset", () => {
      const cfi = "epubcfi(/4[body01]/10[para05]/2:3)"
      const parsed = parse(cfi)
      expect(serialize(parsed)).toBe(cfi)
    })

    it("should serialize a CFI with indirection", () => {
      const cfi = "epubcfi(/6/4[chap01ref]!/4[body01]/10[para05]/2:3)"
      const parsed = parse(cfi)
      expect(serialize(parsed)).toBe(cfi)
    })

    it("should serialize a CFI with temporal offset", () => {
      const cfi = "epubcfi(/4[body01]/16[svgimg]~12.5)"
      const parsed = parse(cfi)
      expect(serialize(parsed)).toBe(cfi)
    })

    it("should serialize a CFI with spatial offset", () => {
      const cfi = "epubcfi(/4[body01]/16[svgimg]@12.5:34.7)"
      const parsed = parse(cfi)
      expect(serialize(parsed)).toBe(cfi)
    })

    it("should serialize a CFI with side bias", () => {
      const cfi = "epubcfi(/4[body01]/10[para05]/2:3[;s=b])"
      const parsed = parse(cfi)
      expect(serialize(parsed)).toBe(cfi)
    })

    it("should serialize a CFI with text assertion", () => {
      const cfi = "epubcfi(/4[body01]/10[para05]/2[Hello World])"
      const parsed = parse(cfi)
      expect(serialize(parsed)).toBe(cfi)
    })

    it("should serialize a CFI range", () => {
      const cfi = "epubcfi(/4[body01]/10[para05],/2/1:1,/3:4)"
      const parsed = parse(cfi)
      expect(serialize(parsed)).toBe(cfi)
    })

    it.each([
      ["offsets of its parent path", "epubcfi(/6/4!/4/2/1,:100,:150)"],
      [
        "offsets with an assertion",
        "epubcfi(/6/4!/4/2/1,:3[;vnd.x=y],:9[;vnd.x=y])",
      ],
      [
        "offsets of a parent path that has an assertion of its own",
        "epubcfi(/6/4!/4/2[p1]/1[;vnd.x=y],:3[;vnd.x=y],:9[;vnd.x=y])",
      ],
      [
        "a path that repeats the last step of its parent path",
        "epubcfi(/6/4!/4,/2[p1]/1:0,/4[p2]:0)",
      ],
      ["a step into another document", "epubcfi(/6/4,!/4/4/1:0,!/4/4/1:5)"],
      ["an empty start", "epubcfi(/6/4!/4/10,,/3:4)"],
      [
        "text assertions with escaped commas and spaces",
        "epubcfi(/6/4!/4/2/1,:3[ said^, then ,next],:9[the end^,])",
      ],
    ])("should serialize a CFI range with %s as it was written", (_, cfi) => {
      expect(serialize(parse(cfi))).toBe(cfi)
    })

    it("should serialize a CFI with escaped characters", () => {
      const cfi = "epubcfi(/4[body^[01]/16[svg^]img])"
      const parsed = parse(cfi)
      expect(serialize(parsed)).toBe(cfi)
    })

    it("should serialize a CFI with extensions", () => {
      const cfi =
        "epubcfi(/4[body01]/10[para05;vnd.foo=bar]/3:10[foobar;vnd.foo=bar])"
      const parsed = parse(cfi)
      expect(serialize(parsed)).toBe(cfi)
    })

    it("should serialize a CFI with multiple extensions", () => {
      const cfi =
        "epubcfi(/4[body01]/10[para05]/2:3[;s=b;vnd.test.param=value])"
      const parsed = parse(cfi)
      expect(serialize(parsed)).toBe(cfi)
    })

    it("should serialize a CFI with mixed extensions and side bias", () => {
      const cfi =
        "epubcfi(/4[body01]/10[para05]/2:3[;s=b;vnd.test.param=value])"
      const parsed = parse(cfi)
      expect(serialize(parsed)).toBe(cfi)
    })

    it("should handle escaped characters in extension parameters", () => {
      const cfi =
        "epubcfi(/4[body01]/10[para05;vnd.test.param=value^,with^[special^]chars])"
      const parsed = parse(cfi)

      expect(serialize(parsed)).toBe(cfi)
    })

    it("should serialize a CFI with multiple indirections", () => {
      const cfi = "epubcfi(/6/4[chap01ref]!/4[body01]!/10[para05]/2:3)"
      const parsed = parse(cfi)
      expect(serialize(parsed)).toBe(cfi)
    })

    it.each([
      [
        "a temporal and a spatial offset",
        "epubcfi(/4[body01]/16[svgimg]~5@12.5:34.7)",
      ],
      ["a character offset right after an indirection", "epubcfi(/6/4!:10)"],
      ["a spatial offset right after an indirection", "epubcfi(/6/4!@50:50)"],
      ["the side bias of a step", "epubcfi(/4/2[para05;s=b])"],
      ["the parameters of a temporal offset", "epubcfi(/4/2~3[;s=b;vnd.x=y])"],
      ["the parameters of a spatial offset", "epubcfi(/4/2@10:20[;vnd.x=y])"],
      [
        "the parameters of a step and of its offset",
        "epubcfi(/4/2/1[;vnd.x=y]:3[;vnd.x=z])",
      ],
    ])("should serialize a CFI with %s as it was written", (_, cfi) => {
      expect(serialize(parse(cfi))).toBe(cfi)
    })

    it("should serialize a CFI with multiple text assertions", () => {
      const cfi = "epubcfi(/4[body01]/10[para05]/2:3[Hello,World])"
      const parsed = parse(cfi)
      expect(serialize(parsed)).toBe(cfi)
    })

    it("should escape the name of a parameter", () => {
      const cfi = serialize({
        steps: [[{ index: 4, extensions: { "vnd.a=b,c": ["d"] } }]],
      })

      expect(cfi).toBe("epubcfi(/4[;vnd.a^=b^,c=d])")
      expect(parse(cfi)).toEqual({
        steps: [[{ index: 4, extensions: { "vnd.a=b,c": ["d"] } }]],
      })
    })

    it.each([
      ["an empty value", { "vnd.x": ["a", ""] }],
      ["the name of the side bias", { s: ["a"] }],
      ["an empty name", { "": ["a"] }],
      ["a space in its name", { "vnd.a b": ["a"] }],
      // The type refuses an empty list, but JavaScript can give one
      ["no value", JSON.parse('{ "vnd.x": [] }')],
    ] satisfies [string, CfiExtensions][])(
      "should throw for a parameter with %s, which parse or the grammar refuses",
      (_, extensions) => {
        expect(() =>
          serialize({ steps: [[{ index: 4, extensions }]] }),
        ).toThrow("a name without a space other than")
      },
    )

    it.each(["x", "a,b"])(
      "should throw for the side bias %j, which parse ignores",
      (side) => {
        // The type allows "a" or "b" only, but JavaScript can give any string
        const offset = JSON.parse(`{ "character": 3, "side": "${side}" }`)

        expect(() =>
          serialize({ steps: [[{ index: 4 }, { index: 2 }]], offset }),
        ).toThrow('to be "a" or "b"')
      },
    )
  })
})
