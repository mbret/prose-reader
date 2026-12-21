import { describe, expect, it } from "vitest"
import { ViewportSlicePosition } from "../../viewport/types.ts"
import { UnboundSpinePosition } from "../types.ts"
import { isBoxShownBySlice } from "./isBoxShownBySlice.ts"

/** A viewport of 100 by 200 that starts 1000 down. */
const viewport = ViewportSlicePosition.from(
  new UnboundSpinePosition({ x: 0, y: 1000 }),
  { width: 100, height: 200 },
)

const createLine = ({
  top,
  height = 20,
  left = 10,
  width = 80,
}: {
  top: number
  height?: number
  left?: number
  width?: number
}) => ({ left, right: left + width, top, bottom: top + height })

describe("isBoxShownBySlice", () => {
  it.each([
    ["is in view", createLine({ top: 1100 }), true],
    ["has its lower half in view", createLine({ top: 990 }), true],
    ["has less than its lower half in view", createLine({ top: 989 }), false],
    ["has its upper half in view", createLine({ top: 1190 }), true],
    ["has less than its upper half in view", createLine({ top: 1191 }), false],
    ["ends where the viewport starts", createLine({ top: 980 }), false],
    ["has no height, in view", createLine({ top: 1100, height: 0 }), true],
    ["has no width, in view", createLine({ top: 1100, width: 0 }), true],
    [
      "has no width, where the viewport starts",
      createLine({ top: 1100, left: 0, width: 0 }),
      true,
    ],
    [
      "has no width, where the viewport ends",
      createLine({ top: 1100, left: 100, width: 0 }),
      false,
    ],
    ["has no height, above", createLine({ top: 999, height: 0 }), false],
    [
      "is taller than the viewport and fills half of it",
      createLine({ top: 1100, height: 5000 }),
      true,
    ],
    [
      "is taller than the viewport and fills less than half of it",
      createLine({ top: 1101, height: 5000 }),
      false,
    ],
    [
      "is as far down, on the page beside the one in view",
      createLine({ top: 1100, left: 110 }),
      false,
    ],
  ])("tells whether it shows a box that %s", (_, box, isShown) => {
    expect(isBoxShownBySlice(box, viewport)).toBe(isShown)
  })
})
