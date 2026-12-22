import { afterEach, describe, expect, expectTypeOf, it, vi } from "vitest"
import { isElement } from "./index.ts"

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("isElement", () => {
  it.each([
    ["HTML", "http://www.w3.org/1999/xhtml", "p"],
    ["SVG", "http://www.w3.org/2000/svg", "svg"],
    ["MathML", "http://www.w3.org/1998/Math/MathML", "math"],
  ])("accepts an element of %s", (_, namespace, name) => {
    expect(isElement(document.createElementNS(namespace, name))).toBe(true)
  })

  it("accepts an element of another window", () => {
    const frame = document.createElement("iframe")

    document.body.appendChild(frame)

    const elementOfFrame = frame.contentDocument?.createElement("p")

    frame.remove()

    expect(elementOfFrame instanceof Element).toBe(false)
    expect(isElement(elementOfFrame)).toBe(true)
  })

  it("refuses the other nodes, and what is not a node", () => {
    const valuesThatAreNotElements = [
      document,
      document.createTextNode("text"),
      document.createComment("comment"),
      document.createDocumentFragment(),
      window,
      {},
      "p",
      1,
      null,
      undefined,
    ]

    expect(valuesThatAreNotElements.filter(isElement)).toEqual([])
  })

  it("works in a runtime without a global Node", () => {
    const element = document.createElement("p")

    vi.stubGlobal("Node", undefined)

    expect(isElement(element)).toBe(true)
  })

  it("narrows to Element, not to HTMLElement", () => {
    const node: Node = document.createElement("p")

    if (!isElement(node)) throw new Error("not an element")

    expectTypeOf(node).toEqualTypeOf<Element>()
  })
})
