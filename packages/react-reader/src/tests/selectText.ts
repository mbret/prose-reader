import type { Reader } from "@prose-reader/core"
import { act } from "react"
import { expect, vi } from "vitest"

/**
 * Waits for `assertion` to pass inside `act`: the reader emits on its own
 * timers, and what the components render from it must be flushed.
 */
export const waitForInAct = <Result>(assertion: () => Result) =>
  act(() => vi.waitFor(assertion))

const getDocumentOfFirstItem = (reader: Reader) => {
  const frameDocument = reader.spineItemsManager
    .get(0)
    ?.renderer.getDocumentFrame()?.contentDocument
  const frameWindow = frameDocument?.defaultView
  const text = frameDocument?.querySelector("p")?.firstChild

  if (!frameDocument || !frameWindow || !text) {
    throw new Error("the first item has no text to select")
  }

  return { frameDocument, frameWindow, text }
}

/** Leaves the pointer unreleased, as when the user is still dragging. */
export const selectText = async (reader: Reader) => {
  const { frameDocument, text } = getDocumentOfFirstItem(reader)

  await act(async () => {
    frameDocument.getSelection()?.setBaseAndExtent(text, 2, text, 11)
  })
  await waitForInAct(() =>
    expect(reader.selection.getSelection()?.type).toBe("change"),
  )
}

/**
 * Selects text in the first item's document, then releases the pointer, as
 * a user does. The reader then holds the selection with the event that
 * ended it, which is what the Annotate button reads.
 */
export const selectTextAndRelease = async (reader: Reader) => {
  const { frameDocument, frameWindow } = getDocumentOfFirstItem(reader)

  await selectText(reader)
  await act(async () => {
    frameDocument.dispatchEvent(new frameWindow.PointerEvent("pointerdown"))
    frameDocument.dispatchEvent(new frameWindow.PointerEvent("pointerup"))
  })
  await waitForInAct(() =>
    expect(reader.selection.getSelection()?.type).toBe("over"),
  )
}

export const clearSelection = async (reader: Reader) => {
  const { frameDocument } = getDocumentOfFirstItem(reader)

  await act(async () => {
    frameDocument.getSelection()?.removeAllRanges()
  })
  await waitForInAct(() =>
    expect(reader.selection.getSelection()).toBeUndefined(),
  )
}
