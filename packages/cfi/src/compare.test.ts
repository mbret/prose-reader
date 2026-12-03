import { describe, expect, it } from "vitest"
import { compare } from "./compare.ts"
import { parse } from "./parse.ts"

describe("EPUB CFI Sorting", () => {
  describe("Rule 3: Steps earlier in sequence are more important", () => {
    it("should prioritize earlier steps", () => {
      const a = "epubcfi(/4/2[chap01ref])"
      const b = "epubcfi(/4/6[chap02ref])"

      expect(compare(a, b)).toBe(-1)
      expect(compare(b, a)).toBe(1)
    })
  })

  describe("Rule 4: Natural order for XML elements, character data, offsets", () => {
    it("should compare character offsets naturally", () => {
      const a = "epubcfi(/4[body01]/10[para05]/2:3)"
      const b = "epubcfi(/4[body01]/10[para05]/2:5)"

      expect(compare(a, b)).toBe(-1)
      expect(compare(b, a)).toBe(1)
    })
  })

  describe("Rule 5: Y position is more important than X", () => {
    it("should prioritize Y position over X position", () => {
      const a = "epubcfi(/4[body01]/16[svgimg]@10:20)" // x=10, y=20
      const b = "epubcfi(/4[body01]/16[svgimg]@50:10)" // x=50, y=10

      // b should come first because its Y is smaller
      expect(compare(a, b)).toBe(1)
      expect(compare(b, a)).toBe(-1)
    })

    it("should use X position when Y positions are equal", () => {
      const a = "epubcfi(/4[body01]/16[svgimg]@10:20)" // x=10, y=20
      const b = "epubcfi(/4[body01]/16[svgimg]@30:20)" // x=30, y=20

      expect(compare(a, b)).toBe(-1)
      expect(compare(b, a)).toBe(1)
    })
  })

  describe("Rule 6: Omitted spatial position precedes all others", () => {
    it("should prioritize absence of spatial position", () => {
      const a = "epubcfi(/4[body01]/16[svgimg])" // no spatial
      const b = "epubcfi(/4[body01]/16[svgimg]@10:20)" // with spatial

      expect(compare(a, b)).toBe(-1)
      expect(compare(b, a)).toBe(1)
    })
  })

  describe("Rule 7: Omitted temporal position precedes all others", () => {
    it("should prioritize absence of temporal position", () => {
      const a = "epubcfi(/4[body01]/16[svgimg])" // no temporal
      const b = "epubcfi(/4[body01]/16[svgimg]~5.2)" // with temporal

      expect(compare(a, b)).toBe(-1)
      expect(compare(b, a)).toBe(1)
    })
  })

  describe("Rule 8: Temporal position is more important than spatial", () => {
    it("should prioritize temporal over spatial", () => {
      const a = "epubcfi(/4[body01]/16[svgimg]~5.2)" // temporal only
      const b = "epubcfi(/4[body01]/16[svgimg]@10:20)" // spatial only

      expect(compare(a, b)).toBe(1)
      expect(compare(b, a)).toBe(-1)
    })

    it("should handle combined temporal and spatial", () => {
      const a = "epubcfi(/4[body01]/16[svgimg]~3.0@10:20)" // temporal 3.0
      const b = "epubcfi(/4[body01]/16[svgimg]~5.2@30:40)" // temporal 5.2

      // a comes before b because a's temporal value is smaller
      expect(compare(a, b)).toBe(-1)
      expect(compare(b, a)).toBe(1)
    })
  })

  describe("Rule 9: Step types precedence", () => {
    it.each([
      [
        "a character offset before a child step",
        "epubcfi(/4[body01]/10[para05]/2:3)",
        "epubcfi(/4[body01]/10[para05]/2/1)",
      ],
      [
        "a child step before a temporal offset",
        "epubcfi(/4[body01]/10[para05]/2/1)",
        "epubcfi(/4[body01]/10[para05]/2~5)",
      ],
      [
        "a child step before a spatial offset",
        "epubcfi(/4[body01]/10[para05]/2/1)",
        "epubcfi(/4[body01]/10[para05]/2@10:20)",
      ],
      [
        "a temporal offset before an indirection",
        "epubcfi(/6/4[chap01ref]~5)",
        "epubcfi(/6/4[chap01ref]!/4)",
      ],
      [
        "a spatial offset before an indirection",
        "epubcfi(/6/4[chap01ref]@10:20)",
        "epubcfi(/6/4[chap01ref]!/4)",
      ],
    ])("should order, after the steps both share, %s", (_, before, after) => {
      expect(compare(before, after)).toBe(-1)
      expect(compare(after, before)).toBe(1)
    })

    /**
     * A CFI that ends at a step has the character offset 0 (EPUB CFI 3.1.4).
     * `generate` writes a text node as its step, and a place in it as the step
     * and an offset.
     */
    it("should read a CFI that ends at a step as the character offset 0", () => {
      expect(compare("epubcfi(/4/2/1)", "epubcfi(/4/2/1:0)")).toBe(0)
      expect(compare("epubcfi(/4/2/1)", "epubcfi(/4/2/1:5)")).toBe(-1)
      expect(compare("epubcfi(/4/2/1:5)", "epubcfi(/4/2/1)")).toBe(1)
      expect(
        compare("epubcfi(/6/4!/4/2/1,:100,:150)", "epubcfi(/6/4!/4/2/1)"),
      ).toBe(1)
    })
  })

  describe("Step indices win over step types (rule 3 & 4 before rule 9)", () => {
    it("should order by step index when only one side has a character offset", () => {
      // Text node step /7 (with offset) comes after element step /6 in
      // document order, no matter what follows /6.
      const a = "epubcfi(/4[body01]/7:5)"
      const b = "epubcfi(/4[body01]/6/2)"

      expect(compare(a, b)).toBe(1)
      expect(compare(b, a)).toBe(-1)
    })

    it("should order sibling steps by index when one carries an offset", () => {
      const a = "epubcfi(/4[body01]/10:3)"
      const b = "epubcfi(/4[body01]/2)"

      expect(compare(a, b)).toBe(1)
      expect(compare(b, a)).toBe(-1)
    })

    it("should order by step index when only one side has a temporal position", () => {
      const a = "epubcfi(/4[body01]/16[svgimg]~5.2)"
      const b = "epubcfi(/4[body01]/18[svgimg2])"

      expect(compare(a, b)).toBe(-1)
      expect(compare(b, a)).toBe(1)
    })
  })

  describe("Complex comparisons", () => {
    it("should handle complex CFIs with multiple attributes", () => {
      // CFI with mixed attributes
      const a = "epubcfi(/6/4[chap01ref]!/4[body01]/16[svgimg]~2.5@10:15)"
      const b = "epubcfi(/6/4[chap01ref]!/4[body01]/16[svgimg]~3.0@10:15)"

      // b has higher temporal value
      expect(compare(a, b)).toBe(-1)
      expect(compare(b, a)).toBe(1)
    })

    it("should handle CFI ranges", () => {
      const a = "epubcfi(/4[body01]/10[para05],/2/1:1,/3:4)"
      const b = "epubcfi(/4[body01]/10[para05],/2/1:2,/3:4)"

      // b's start position is later
      expect(compare(a, b)).toBe(-1)
      expect(compare(b, a)).toBe(1)
    })

    // Indirectly testing collapse functionality through range comparisons
    it("should compare ranges by collapsing to start path first", () => {
      // These ranges have the same parent and end but different start positions
      const a = "epubcfi(/4[body01]/10[para05],/2/1:1,/3:4)"
      const b = "epubcfi(/4[body01]/10[para05],/2/1:2,/3:4)"

      // Compare should use the collapsed start path to determine order
      expect(compare(a, b)).toBe(-1)
    })

    /**
     * `generate` writes a range inside one text node with offsets of its
     * parent path.
     */
    /**
     * The start of a range continues the last path of its parent path. Read
     * as a path after an indirection, `/3:0` would come before `/1:5`.
     */
    it("should compare a range written with paths by where it starts", () => {
      expect(
        compare("epubcfi(/6/4!/4/2,/3:0,/3:5)", "epubcfi(/6/4!/4/2/1:5)"),
      ).toBe(1)
      expect(
        compare("epubcfi(/6/4!/4/2/1:5)", "epubcfi(/6/4!/4/2,/3:0,/3:5)"),
      ).toBe(-1)
    })

    it("should compare a range of offsets of its parent path by where it starts", () => {
      const range = "epubcfi(/6/4!/4/2/1,:100,:150)"

      expect(compare(range, "epubcfi(/6/4!/4/2/1:120)")).toBe(-1)
      expect(compare("epubcfi(/6/4!/4/2/1:120)", range)).toBe(1)
      expect(compare(range, "epubcfi(/6/4!/4/2/1:99)")).toBe(1)
      expect(
        compare(
          "epubcfi(/6/4!/4/2/1,:3[;vnd.x=y],:9[;vnd.x=y])",
          "epubcfi(/6/4!/4/2/1:5)",
        ),
      ).toBe(-1)
    })

    it("should compare a range by its start, whether it writes it as an offset or as a path", () => {
      const offsetsOfParent = "epubcfi(/6/4!/4/2/1,:100,:150)"
      const pathsUnderParent = "epubcfi(/6/4!/4/2,/1:100,/1:150)"

      expect(compare(offsetsOfParent, pathsUnderParent)).toBe(0)
      expect(compare(parse(offsetsOfParent), parse(pathsUnderParent))).toBe(0)
    })

    it("should compare ranges by collapsing to end path when start paths are equal", () => {
      // These ranges have the same parent and start but different end positions
      const a = "epubcfi(/4[body01]/10[para05],/2/1:1,/3:4)"
      const b = "epubcfi(/4[body01]/10[para05],/2/1:1,/3:5)"

      // Compare should use the collapsed end path to determine order
      expect(compare(a, b)).toBe(-1)
    })
  })

  describe("General compare functionality", () => {
    it("should compare two CFIs", () => {
      const a = "epubcfi(/4[body01]/10[para05]/2:3)"
      const b = "epubcfi(/4[body01]/10[para05]/2:5)"

      expect(compare(a, b)).toBe(-1)
      expect(compare(b, a)).toBe(1)
      expect(compare(a, a)).toBe(0)
    })

    it("should compare two CFI ranges", () => {
      const a = "epubcfi(/4[body01]/10[para05],/2/1:1,/3:4)"
      const b = "epubcfi(/4[body01]/10[para05],/2/1:2,/3:4)"

      expect(compare(a, b)).toBe(-1)
      expect(compare(b, a)).toBe(1)
      expect(compare(a, a)).toBe(0)
    })

    it("should compare CFIs using parsed objects or strings", () => {
      const aStr = "epubcfi(/4[body01]/10[para05]/2:3)"
      const bStr = "epubcfi(/4[body01]/10[para05]/2:5)"

      const aParsed = parse(aStr)
      const bParsed = parse(bStr)

      // String to string
      expect(compare(aStr, bStr)).toBe(-1)

      // Parsed to parsed
      expect(compare(aParsed, bParsed)).toBe(-1)

      // Mixed
      expect(compare(aStr, bParsed)).toBe(-1)
      expect(compare(aParsed, bStr)).toBe(-1)
    })
  })
})
