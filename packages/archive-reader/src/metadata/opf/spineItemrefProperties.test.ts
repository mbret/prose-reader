import { describe, expect, it } from "vitest"
import { layoutHintsFromItemrefProperties } from "./spineItemrefProperties.ts"

describe("layoutHintsFromItemrefProperties", () => {
  it("returns empty for undefined or blank", () => {
    expect(layoutHintsFromItemrefProperties(undefined)).toEqual({})
    expect(layoutHintsFromItemrefProperties("  ")).toEqual({})
  })

  it("parses rendition layout tokens", () => {
    expect(
      layoutHintsFromItemrefProperties(
        `rendition:layout-pre-paginated page-spread-left`,
      ),
    ).toEqual({
      renditionLayout: `pre-paginated`,
      pageSpreadLeft: true,
    })
  })

  it("parses rendition flow tokens", () => {
    expect(
      layoutHintsFromItemrefProperties(
        `rendition:flow-paginated rendition:layout-reflowable`,
      ),
    ).toEqual({
      renditionLayout: `reflowable`,
      renditionFlow: `paginated`,
    })
  })

  it.each([
    [`page-spread-left`, { pageSpreadLeft: true }],
    [`page-spread-right`, { pageSpreadRight: true }],
    [`rendition:page-spread-left`, { pageSpreadLeft: true }],
    [`rendition:page-spread-right`, { pageSpreadRight: true }],
    [`rendition:page-spread-left page-spread-left`, { pageSpreadLeft: true }],
  ])("parses the side of the spread in %s", (properties, hints) => {
    expect(layoutHintsFromItemrefProperties(properties)).toEqual(hints)
  })

  it.each([
    [
      `rendition:layout-reflowable rendition:layout-pre-paginated`,
      { renditionLayout: `reflowable` },
    ],
    [
      `rendition:layout-pre-paginated rendition:layout-reflowable`,
      { renditionLayout: `pre-paginated` },
    ],
    [
      `rendition:flow-auto rendition:flow-scrolled-doc rendition:flow-scrolled-continuous`,
      { renditionFlow: `auto` },
    ],
    [`page-spread-right rendition:page-spread-left`, { pageSpreadRight: true }],
    [`rendition:page-spread-center page-spread-left`, {}],
  ])("uses the first override of a property in %s", (properties, hints) => {
    expect(layoutHintsFromItemrefProperties(properties)).toEqual(hints)
  })
})
