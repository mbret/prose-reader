import { describe, expect, it } from "vitest"
import {
  createFullTestReader,
  installReaderTestEnvironment,
} from "../tests/readerHarness.ts"

installReaderTestEnvironment()

describe("injectScopedCSS", () => {
  it("puts the style in the reader's document, with every id replaced, until it is removed", () => {
    const foreignDocument = document.implementation.createHTMLDocument()
    const reader = createFullTestReader({ ownerDocument: foreignDocument })
    const styleId = `my-enhancer-${reader.id}`

    const removeStyle = reader.utils.injectScopedCSS(
      "my-enhancer",
      `[a="\${id}"] [b="\${id}"] {}`,
    )

    expect(foreignDocument.getElementById(styleId)?.textContent).toBe(
      `[a="${reader.id}"] [b="${reader.id}"] {}`,
    )
    expect(document.getElementById(styleId)).toBeNull()

    removeStyle()

    expect(foreignDocument.getElementById(styleId)).toBeNull()
  })

  it("removes every style left once the reader is destroyed", () => {
    const reader = createFullTestReader()
    const styleIds = ["first-enhancer", "second-enhancer"].map((scope) => {
      reader.utils.injectScopedCSS(scope, "p {}")

      return `${scope}-${reader.id}`
    })
    const readInjectedStyles = () =>
      styleIds.filter((styleId) => document.getElementById(styleId))

    expect(readInjectedStyles()).toEqual(styleIds)

    reader.destroy()

    expect(readInjectedStyles()).toEqual([])
  })
})
