import { describe, expect, it } from "vitest"
import { ViewportSlicePosition } from "../../viewport/types.ts"
import { SpinePosition } from "../types.ts"
import { getItemVisibilityForPosition } from "./getItemVisibilityForPosition.ts"

const viewportSize = { width: 505, height: 384 }

describe("Given an item that is one page on spread", () => {
  describe("when viewport is at less than the screen threshold", () => {
    describe("and restrictToScreen is false", () => {
      it("should recognize item", () => {
        const { visible } =
          getItemVisibilityForPosition({
            itemPosition: {
              bottom: 384,
              height: 384,
              left: -505,
              right: -252.5,
              top: 0,
              width: 252.5,
            },
            threshold: { type: "percentage", value: 0.3 },
            viewportPosition: ViewportSlicePosition.from(
              new SpinePosition({ x: -380, y: 0 }),
              viewportSize,
            ),
            restrictToScreen: false,
          }) ?? {}

        expect(visible).toBe(true)
      })
    })
  })

  describe("when viewport is at less than the screen threshold", () => {
    describe("and restrictToScreen is true", () => {
      it("should recognize item", () => {
        const { visible } =
          getItemVisibilityForPosition({
            itemPosition: {
              bottom: 384,
              height: 384,
              left: -505,
              right: -252.5,
              top: 0,
              width: 252.5,
            },
            threshold: { type: "percentage", value: 0.3 },
            viewportPosition: ViewportSlicePosition.from(
              new SpinePosition({ x: -380, y: 0 }),
              viewportSize,
            ),
            restrictToScreen: true,
          }) ?? {}

        expect(visible).toBe(false)
      })
    })
  })

  describe("when viewport is at more than the screen threshold", () => {
    describe("and restrictToScreen is true", () => {
      it("should recognize item", () => {
        const { visible } =
          getItemVisibilityForPosition({
            itemPosition: {
              bottom: 384,
              height: 384,
              left: -505,
              right: -252.5,
              top: 0,
              width: 252.5,
            },
            threshold: { type: "percentage", value: 0.3 },
            viewportPosition: ViewportSlicePosition.from(
              new SpinePosition({ x: -450, y: 0 }),
              viewportSize,
            ),
            restrictToScreen: true,
          }) ?? {}

        expect(visible).toBe(true)
      })
    })
  })
})
