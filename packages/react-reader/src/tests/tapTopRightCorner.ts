import { act } from "react"
import { map } from "rxjs"
import { expect, vi } from "vitest"
import { type TextDocumentReader, viewport } from "./textDocumentReader.ts"

/**
 * Taps the top right corner of the page the reader shows, with the mouse.
 * Resolves once the reader recognized the tap, and the app rendered what
 * react-reader reported of it.
 */
export const tapTopRightCorner = async (reader: TextDocumentReader) => {
  const target = reader.context.value.rootElement

  if (!target) throw new Error("the reader is not mounted")

  const onTapRecognized = vi.fn()
  const stopObservingTaps = reader.gestures.hooks.register(
    "beforeTapGesture",
    ({ event$ }) =>
      event$.pipe(
        map(() => {
          onTapRecognized()

          return true
        }),
      ),
  )

  for (const type of ["pointerdown", "pointerup"] as const) {
    await act(async () => {
      target.dispatchEvent(
        new PointerEvent(type, {
          pointerId: 1,
          isPrimary: true,
          pointerType: "mouse",
          button: 0,
          buttons: type === "pointerup" ? 0 : 1,
          clientX: viewport.width - 1,
          clientY: 1,
          bubbles: true,
          cancelable: true,
        }),
      )
    })
  }

  await act(() =>
    vi.waitFor(() => expect(onTapRecognized).toHaveBeenCalledTimes(1)),
  )
  stopObservingTaps()
}
