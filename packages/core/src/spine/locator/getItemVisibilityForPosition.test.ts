import { BehaviorSubject } from "rxjs"
import { describe, expect, it, vi } from "vitest"
import { BookContext } from "../../book/BookContext.ts"
import { Context } from "../../context/Context.ts"
import { ReaderSettingsManager } from "../../settings/ReaderSettingsManager.ts"
import { createTestManifest } from "../../tests/utils.ts"
import { ViewportSlicePosition } from "../../viewport/types.ts"
import { Viewport } from "../../viewport/Viewport.ts"
import { SpinePosition } from "../types.ts"
import { getItemVisibilityForPosition } from "./getItemVisibilityForPosition.ts"

const context = new Context()
const bookContext = new BookContext({ manifest: createTestManifest() })
const bookContext$ = new BehaviorSubject(bookContext)
const settingsManager = new ReaderSettingsManager({}, bookContext$)
const viewport = new Viewport(context, bookContext$, settingsManager)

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
