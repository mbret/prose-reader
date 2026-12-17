/* @vitest-environment happy-dom */

import { ChakraProvider, defaultSystem } from "@chakra-ui/react"
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { LabelledIconButton } from "./LabelledIconButton.tsx"

describe(`LabelledIconButton`, () => {
  let container: HTMLDivElement
  let root: ReturnType<typeof createRoot>

  const getTextsOfShownTooltips = () =>
    [...document.querySelectorAll<HTMLElement>(`[role="tooltip"]`)]
      .filter((tooltip) => !tooltip.hidden)
      .map((tooltip) => tooltip.textContent)

  /** Longer than the delay of a tooltip, to open and to close. */
  const waitForTooltipDelay = () => vi.advanceTimersByTimeAsync(1000)

  beforeEach(() => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
    vi.useFakeTimers()
    container = document.createElement(`div`)
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(async () => {
    await act(async () => {
      root.unmount()
    })
    container.remove()
    vi.useRealTimers()
  })

  it(`names its button with its label, and shows the label in a tooltip while the pointer is over the button`, async () => {
    await act(async () => {
      root.render(
        <ChakraProvider value={defaultSystem}>
          <LabelledIconButton label="Table of contents">
            <svg />
          </LabelledIconButton>
        </ChakraProvider>,
      )
    })
    const button = container.querySelector(`button`)
    const tooltipsBeforePointer = getTextsOfShownTooltips()

    await act(async () => {
      button?.dispatchEvent(
        new PointerEvent(`pointermove`, {
          bubbles: true,
          pointerType: `mouse`,
        }),
      )
      await waitForTooltipDelay()
    })
    const tooltipsWhilePointerIsOver = getTextsOfShownTooltips()

    await act(async () => {
      // React reads a pointer that leaves from the `pointerout` event.
      button?.dispatchEvent(
        new PointerEvent(`pointerout`, {
          bubbles: true,
          pointerType: `mouse`,
          relatedTarget: document.body,
        }),
      )
      await waitForTooltipDelay()
    })

    expect({
      nameOfButton: button?.getAttribute(`aria-label`),
      tooltipsBeforePointer,
      tooltipsWhilePointerIsOver,
      tooltipsOncePointerLeft: getTextsOfShownTooltips(),
    }).toEqual({
      nameOfButton: `Table of contents`,
      tooltipsBeforePointer: [],
      tooltipsWhilePointerIsOver: [`Table of contents`],
      tooltipsOncePointerLeft: [],
    })
  })
})
