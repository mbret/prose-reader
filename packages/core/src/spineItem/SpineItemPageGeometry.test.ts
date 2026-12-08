import { describe, expect, it, vi } from "vitest"
import {
  clampPositionInSpineItem,
  SpineItemPageGeometry,
  type SpineItemPageGeometryParams,
} from "./SpineItemPageGeometry.ts"
import { SpineItemPosition } from "./types.ts"

const createGeometry = ({
  isUsingVerticalWriting = false,
  ...params
}: Partial<Omit<SpineItemPageGeometryParams, "isUsingVerticalWriting">> & {
  isUsingVerticalWriting?: boolean
} = {}) =>
  new SpineItemPageGeometry({
    itemSize: { width: 1000, height: 800 },
    viewportPageSize: { width: 500, height: 400 },
    isUsingVerticalWriting: () => isUsingVerticalWriting,
    isRTL: false,
    pageTurnDirection: "horizontal",
    ...params,
  })

const position = (x: number, y: number) => new SpineItemPosition({ x, y })

describe("SpineItemPageGeometry", () => {
  describe("pageSize", () => {
    it("is the viewport's page size for horizontal writing", () => {
      expect(createGeometry().pageSize).toEqual({ width: 500, height: 400 })
    })

    it("is as wide as the item for vertical writing, as in a spread", () => {
      expect(
        createGeometry({
          isUsingVerticalWriting: true,
          itemSize: { width: 1000, height: 2000 },
        }).pageSize,
      ).toEqual({ width: 1000, height: 400 })
    })
  })

  describe("numberOfPages", () => {
    it("counts a page for each page width, the last one ending with the item", () => {
      expect(
        createGeometry({ itemSize: { width: 2500, height: 400 } })
          .numberOfPages,
      ).toBe(5)
      expect(
        createGeometry({ itemSize: { width: 1200, height: 400 } })
          .numberOfPages,
      ).toBe(3)
    })

    it("counts no page for a part shorter than a pixel after the last whole page", () => {
      expect(
        createGeometry({ itemSize: { width: 1000.5, height: 400 } })
          .numberOfPages,
      ).toBe(2)
      expect(
        createGeometry({
          pageTurnDirection: "vertical",
          itemSize: { width: 500, height: 799.5 },
        }).numberOfPages,
      ).toBe(2)
    })

    it("counts pages down the height for vertical writing", () => {
      expect(
        createGeometry({
          isUsingVerticalWriting: true,
          itemSize: { width: 500, height: 1200 },
        }).numberOfPages,
      ).toBe(3)
    })

    it("counts pages down the height for a vertical page turn", () => {
      expect(
        createGeometry({
          pageTurnDirection: "vertical",
          itemSize: { width: 500, height: 1200 },
        }).numberOfPages,
      ).toBe(3)
    })

    it("has one page while the item or the page has no size", () => {
      expect(
        createGeometry({ itemSize: { width: 0, height: 0 } }).numberOfPages,
      ).toBe(1)
      expect(
        createGeometry({ viewportPageSize: { width: 0, height: 0 } })
          .numberOfPages,
      ).toBe(1)
      expect(
        createGeometry({ itemSize: { width: 400, height: 400 } }).numberOfPages,
      ).toBe(1)
    })
  })

  describe("getPageIndexFromPosition", () => {
    it("gives the page holding a position, a page start included", () => {
      const geometry = createGeometry({
        itemSize: { width: 2500, height: 400 },
      })

      expect(geometry.getPageIndexFromPosition(position(0, 0))).toBe(0)
      expect(geometry.getPageIndexFromPosition(position(499, 0))).toBe(0)
      expect(geometry.getPageIndexFromPosition(position(500, 0))).toBe(1)
      expect(geometry.getPageIndexFromPosition(position(750, 0))).toBe(1)
      expect(geometry.getPageIndexFromPosition(position(2000, 0))).toBe(4)
      expect(geometry.getPageIndexFromPosition(position(2499, 0))).toBe(4)
    })

    it("gives the nearest page for a position outside the item", () => {
      const geometry = createGeometry({
        itemSize: { width: 1000, height: 800 },
      })

      expect(geometry.getPageIndexFromPosition(position(-100, -50))).toBe(0)
      expect(geometry.getPageIndexFromPosition(position(1000, 0))).toBe(1)
      expect(geometry.getPageIndexFromPosition(position(1500, 1000))).toBe(1)
    })

    it("counts pages from the right in a right-to-left book", () => {
      const geometry = createGeometry({
        isRTL: true,
        itemSize: { width: 2000, height: 400 },
      })

      expect(geometry.getPageIndexFromPosition(position(0, 0))).toBe(3)
      expect(geometry.getPageIndexFromPosition(position(500, 0))).toBe(2)
      expect(geometry.getPageIndexFromPosition(position(1000, 0))).toBe(1)
      expect(geometry.getPageIndexFromPosition(position(1500, 0))).toBe(0)
    })

    it("gives the nearest page for a position outside a right-to-left item", () => {
      const geometry = createGeometry({
        isRTL: true,
        itemSize: { width: 2000, height: 400 },
      })

      expect(geometry.getPageIndexFromPosition(position(-100, 0))).toBe(3)
      expect(geometry.getPageIndexFromPosition(position(2500, 0))).toBe(0)
    })

    it("reads y for vertical writing, whatever the book direction", () => {
      for (const isRTL of [false, true]) {
        const geometry = createGeometry({
          isRTL,
          isUsingVerticalWriting: true,
          itemSize: { width: 500, height: 1200 },
        })

        expect(geometry.getPageIndexFromPosition(position(100, 0))).toBe(0)
        expect(geometry.getPageIndexFromPosition(position(100, 200))).toBe(0)
        expect(geometry.getPageIndexFromPosition(position(100, 400))).toBe(1)
        expect(geometry.getPageIndexFromPosition(position(100, 800))).toBe(2)
      }
    })

    it("reads y for a vertical page turn, whatever the book direction", () => {
      for (const isRTL of [false, true]) {
        const geometry = createGeometry({
          isRTL,
          pageTurnDirection: "vertical",
          itemSize: { width: 1000, height: 1200 },
        })

        expect(geometry.getPageIndexFromPosition(position(500, 100))).toBe(0)
        expect(geometry.getPageIndexFromPosition(position(0, 400))).toBe(1)
        expect(geometry.getPageIndexFromPosition(position(500, 1100))).toBe(2)
      }
    })

    it("is the last page from where it starts, when it overlaps the page before it", () => {
      const geometry = createGeometry({
        pageTurnDirection: "vertical",
        itemSize: { width: 500, height: 1000 },
      })

      expect(geometry.numberOfPages).toBe(3)
      expect(geometry.getPageIndexFromPosition(position(0, 599))).toBe(1)
      expect(geometry.getPageIndexFromPosition(position(0, 600))).toBe(2)
      expect(geometry.getPageIndexFromPosition(position(0, 900))).toBe(2)
    })

    it("is the page whose left edge is nearest on its left, in a right-to-left item whose last page overlaps the page before it", () => {
      const geometry = createGeometry({
        isRTL: true,
        itemSize: { width: 1200, height: 400 },
      })

      expect(geometry.getPageIndexFromPosition(position(700, 0))).toBe(0)
      expect(geometry.getPageIndexFromPosition(position(200, 0))).toBe(1)
      expect(geometry.getPageIndexFromPosition(position(199, 0))).toBe(2)
    })

    it("is the first page while the item or the page has no size", () => {
      expect(
        createGeometry({
          itemSize: { width: 0, height: 0 },
        }).getPageIndexFromPosition(position(300, 0)),
      ).toBe(0)
      expect(
        createGeometry({
          viewportPageSize: { width: 0, height: 0 },
        }).getPageIndexFromPosition(position(300, 0)),
      ).toBe(0)
    })

    it("handles a page width that is not a whole number", () => {
      const geometry = createGeometry({
        itemSize: { width: 202, height: 400 },
        viewportPageSize: { width: 50.5, height: 400 },
      })

      expect(geometry.getPageIndexFromPosition(position(50, 0))).toBe(0)
      expect(geometry.getPageIndexFromPosition(position(51, 0))).toBe(1)
      expect(geometry.getPageIndexFromPosition(position(101, 0))).toBe(2)
      expect(geometry.getPageIndexFromPosition(position(152, 0))).toBe(3)
    })
  })

  describe("getPositionFromPageIndex", () => {
    it("gives the left edge of a page across the item", () => {
      const geometry = createGeometry({
        itemSize: { width: 1500, height: 400 },
      })

      expect(geometry.getPositionFromPageIndex(0)).toMatchObject({
        x: 0,
        y: 0,
      })
      expect(geometry.getPositionFromPageIndex(2)).toMatchObject({
        x: 1000,
        y: 0,
      })
    })

    it("gives the last page for an index after it", () => {
      const geometry = createGeometry({
        itemSize: { width: 1500, height: 400 },
      })

      expect(geometry.getPositionFromPageIndex(7)).toMatchObject({
        x: 1000,
        y: 0,
      })
    })

    it("places the first page at the right edge in a right-to-left book", () => {
      const geometry = createGeometry({
        isRTL: true,
        itemSize: { width: 1500, height: 400 },
      })

      expect(geometry.getPositionFromPageIndex(0)).toMatchObject({ x: 1000 })
      expect(geometry.getPositionFromPageIndex(1)).toMatchObject({ x: 500 })
      expect(geometry.getPositionFromPageIndex(2)).toMatchObject({ x: 0 })
      expect(geometry.getPositionFromPageIndex(7)).toMatchObject({ x: 0 })
    })

    it("places an item narrower than a page at the right edge of its page in a right-to-left book", () => {
      const geometry = createGeometry({
        isRTL: true,
        itemSize: { width: 300, height: 400 },
      })

      expect(geometry.getPositionFromPageIndex(0)).toMatchObject({
        x: -200,
        y: 0,
      })
      expect(geometry.getPositionInPage(position(100, 50), 0)).toMatchObject({
        x: 300,
        y: 50,
      })
    })

    it("goes down the item for vertical writing", () => {
      const geometry = createGeometry({
        isUsingVerticalWriting: true,
        isRTL: true,
        itemSize: { width: 500, height: 1200 },
      })

      expect(geometry.getPositionFromPageIndex(1)).toMatchObject({
        x: 0,
        y: 400,
      })
    })

    it("ends the last page with the item", () => {
      for (const { params, lastPageStart } of [
        {
          params: {
            pageTurnDirection: "vertical",
            itemSize: { width: 500, height: 1000 },
          },
          lastPageStart: { x: 0, y: 600 },
        },
        {
          params: { isRTL: true, itemSize: { width: 1200, height: 400 } },
          lastPageStart: { x: 0, y: 0 },
        },
      ] as const) {
        const geometry = createGeometry(params)

        expect(
          geometry.getPositionFromPageIndex(geometry.numberOfPages - 1),
        ).toMatchObject(lastPageStart)
      }
    })

    it("goes down the item for a vertical page turn", () => {
      const geometry = createGeometry({
        pageTurnDirection: "vertical",
        isRTL: true,
        itemSize: { width: 500, height: 1200 },
      })

      expect(geometry.getPositionFromPageIndex(2)).toMatchObject({
        x: 0,
        y: 800,
      })
    })

    it("is the start of the page it gives the index of", () => {
      for (const params of [
        { itemSize: { width: 2000, height: 400 } },
        { itemSize: { width: 2000, height: 400 }, isRTL: true },
        { itemSize: { width: 2300, height: 400 } },
        { itemSize: { width: 2300, height: 400 }, isRTL: true },
        {
          itemSize: { width: 500, height: 1600 },
          isUsingVerticalWriting: true,
        },
        {
          itemSize: { width: 500, height: 1700 },
          isUsingVerticalWriting: true,
        },
      ]) {
        const geometry = createGeometry(params)

        for (
          let pageIndex = 0;
          pageIndex < geometry.numberOfPages;
          pageIndex += 1
        ) {
          expect(
            geometry.getPageIndexFromPosition(
              geometry.getPositionFromPageIndex(pageIndex),
            ),
          ).toBe(pageIndex)
        }
      }
    })

    it("is the start of the page it gives the index of, with a vertical page turn and horizontal writing", () => {
      for (const height of [1200, 1300]) {
        const geometry = createGeometry({
          pageTurnDirection: "vertical",
          itemSize: { width: 500, height },
        })

        for (
          let pageIndex = 0;
          pageIndex < geometry.numberOfPages;
          pageIndex += 1
        ) {
          expect(
            geometry.getPageIndexFromPosition(
              geometry.getPositionFromPageIndex(pageIndex),
            ),
          ).toBe(pageIndex)
        }
      }
    })
  })

  describe("getPositionInPage", () => {
    it("is relative to the start of the page", () => {
      expect(
        createGeometry({
          itemSize: { width: 1500, height: 400 },
        }).getPositionInPage(position(1100, 30), 2),
      ).toMatchObject({ x: 100, y: 30 })
      expect(
        createGeometry({
          isRTL: true,
          itemSize: { width: 1500, height: 400 },
        }).getPositionInPage(position(1100, 30), 0),
      ).toMatchObject({ x: 100, y: 30 })
      expect(
        createGeometry({
          isUsingVerticalWriting: true,
          itemSize: { width: 500, height: 1200 },
        }).getPositionInPage(position(30, 900), 2),
      ).toMatchObject({ x: 30, y: 100 })
    })
  })

  describe("snapPositionToPageGrid", () => {
    it("snaps each axis to the start of its page", () => {
      const geometry = createGeometry({
        itemSize: { width: 1500, height: 800 },
      })

      expect(geometry.snapPositionToPageGrid(position(0, 0))).toMatchObject({
        x: 0,
        y: 0,
      })
      expect(geometry.snapPositionToPageGrid(position(740, 410))).toMatchObject(
        {
          x: 500,
          y: 400,
        },
      )
    })

    it("holds a position outside the item on its first or last page", () => {
      const geometry = createGeometry({
        itemSize: { width: 1500, height: 800 },
      })

      expect(
        geometry.snapPositionToPageGrid(position(-200, -10)),
      ).toMatchObject({
        x: 0,
        y: 0,
      })
      expect(
        geometry.snapPositionToPageGrid(position(2000, 900)),
      ).toMatchObject({
        x: 1000,
        y: 400,
      })
    })

    it("snaps to the start of the last page where it overlaps the page before it", () => {
      expect(
        createGeometry({
          itemSize: { width: 1300, height: 1000 },
        }).snapPositionToPageGrid(position(900, 700)),
      ).toMatchObject({ x: 800, y: 600 })
    })

    it("is the item's start while the page has no size", () => {
      expect(
        createGeometry({
          viewportPageSize: { width: 0, height: 0 },
        }).snapPositionToPageGrid(position(300, 300)),
      ).toMatchObject({ x: 0, y: 0 })
    })
  })

  describe("the writing mode", () => {
    it("is read once, and not to snap a position to the page grid", () => {
      const isUsingVerticalWriting = vi.fn(() => false)
      const geometry = new SpineItemPageGeometry({
        itemSize: { width: 1500, height: 400 },
        viewportPageSize: { width: 500, height: 400 },
        isUsingVerticalWriting,
        isRTL: false,
        pageTurnDirection: "horizontal",
      })

      geometry.snapPositionToPageGrid(position(700, 0))

      expect(isUsingVerticalWriting).not.toHaveBeenCalled()

      geometry.getPageIndexFromPosition(position(700, 0))
      geometry.getPositionFromPageIndex(1)
      geometry.getPositionInPage(position(700, 0), 1)

      expect(isUsingVerticalWriting).toHaveBeenCalledTimes(1)
    })
  })
})

describe("clampPositionInSpineItem", () => {
  it("holds a position within the item", () => {
    const itemSize = { width: 1000, height: 800 }

    expect(clampPositionInSpineItem(position(-5, 900), itemSize)).toMatchObject(
      { x: 0, y: 800 },
    )
    expect(clampPositionInSpineItem(position(300, 20), itemSize)).toMatchObject(
      { x: 300, y: 20 },
    )
  })
})
