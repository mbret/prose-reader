import { describe, expect, it, vi } from "vitest"
import { Context } from "../../context/Context.ts"
import { ReaderSettingsManager } from "../../settings/ReaderSettingsManager.ts"
import { createTestManifest } from "../../tests/utils.ts"
import { ViewportSlicePosition } from "../../viewport/types.ts"
import { Viewport } from "../../viewport/Viewport.ts"
import { SpinePosition } from "../types.ts"
import { getItemVisibilityForPosition } from "./getItemVisibilityForPosition.ts"

const context = new Context(createTestManifest())
const settingsManager = new ReaderSettingsManager({}, context)
const viewport = new Viewport(context, settingsManager)

vi.spyOn(viewport.value.element, "clientWidth", "get").mockReturnValue(505)
vi.spyOn(viewport.value.element, "clientHeight", "get").mockReturnValue(384)

viewport.layout()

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
              viewport.absoluteViewport,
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
              viewport.absoluteViewport,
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
              viewport.absoluteViewport,
            ),
            restrictToScreen: true,
          }) ?? {}

        expect(visible).toBe(true)
      })
    })
  })
})

describe("Given an item at an edge of the viewport", () => {
  const viewportPosition = ViewportSlicePosition.from({
    x: 100,
    y: 100,
    width: 100,
    height: 100,
  })
  const isItemVisibleAt = (
    { left, top }: { left: number; top: number },
    thresholdPercentage: number,
  ) =>
    getItemVisibilityForPosition({
      itemPosition: {
        left,
        top,
        right: left + 100,
        bottom: top + 100,
        width: 100,
        height: 100,
      },
      threshold: { type: "percentage", value: thresholdPercentage },
      viewportPosition,
    }).visible

  it.each([
    { edge: "left", left: 50, top: 100 },
    { edge: "right", left: 150, top: 100 },
    { edge: "top", left: 100, top: 50 },
    { edge: "bottom", left: 100, top: 150 },
  ])(
    "should recognize it at the $edge edge when exactly the threshold is in view",
    ({ left, top }) => {
      expect(isItemVisibleAt({ left, top }, 0.5)).toBe(true)
    },
  )

  it.each([
    { edge: "right", left: 200, top: 100 },
    { edge: "bottom", left: 100, top: 200 },
  ])(
    "should not recognize it when it starts at the $edge edge",
    ({ left, top }) => {
      expect(isItemVisibleAt({ left, top }, 0)).toBe(false)
    },
  )
})
