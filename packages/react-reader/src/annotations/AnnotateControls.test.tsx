/* @vitest-environment jsdom */

import { ChakraProvider, defaultSystem } from "@chakra-ui/react"
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { ReaderContextProvider } from "../context/ReaderContextProvider.tsx"
import { ReaderInContext } from "../tests/ReaderInContext.tsx"
import {
  clearSelection,
  selectText,
  selectTextAndRelease,
  waitForInAct,
} from "../tests/selectText.ts"
import {
  installJsdomLayout,
  mountTextDocumentReader,
  type TextDocumentReader,
} from "../tests/textDocumentReader.ts"
import { AnnotateControls } from "./AnnotateControls.tsx"

installJsdomLayout()

describe("AnnotateControls", () => {
  let container: HTMLDivElement
  let root: ReturnType<typeof createRoot>
  let reader: TextDocumentReader

  /**
   * jsdom never ends the animation that hides the menu, so this reads the
   * state the menu animates to.
   */
  const isMenuShown = () => {
    const annotateButton = [...document.querySelectorAll("button")].find(
      (element) => element.textContent === "Annotate",
    )

    return !!annotateButton?.closest(`[data-state="open"]`)
  }

  beforeEach(async () => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
    container = document.createElement("div")
    document.body.appendChild(container)
    root = createRoot(container)
    reader = await mountTextDocumentReader()

    await act(async () => {
      root.render(
        <ChakraProvider value={defaultSystem}>
          <ReaderContextProvider annotations={[]}>
            <ReaderInContext reader={reader} />
            <AnnotateControls />
          </ReaderContextProvider>
        </ChakraProvider>,
      )
    })
  })

  afterEach(async () => {
    await act(async () => {
      root.unmount()
    })
    reader.destroy()
    document.body.replaceChildren()
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: false })
  })

  it("shows the menu from the release of the pointer to the end of the selection, and not while the next selection is made", async () => {
    await selectText(reader)

    expect(isMenuShown()).toBe(false)

    await selectTextAndRelease(reader)
    await waitForInAct(() => expect(isMenuShown()).toBe(true))

    await clearSelection(reader)
    await waitForInAct(() => expect(isMenuShown()).toBe(false))

    await selectText(reader)

    expect(isMenuShown()).toBe(false)

    await selectTextAndRelease(reader)
    await waitForInAct(() => expect(isMenuShown()).toBe(true))
  })
})
