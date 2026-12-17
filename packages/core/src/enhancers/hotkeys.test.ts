import { combineLatest, filter, firstValueFrom } from "rxjs"
import { describe, expect, it, vi } from "vitest"
import {
  createFullTestReader,
  createPrePaginatedManifest,
  installReaderTestEnvironment,
  mountTestReader,
  renderTextDocuments,
} from "../tests/readerHarness.ts"

installReaderTestEnvironment()

const createReaderWatchingPageTurns = (
  options: Parameters<typeof createFullTestReader>[0] = {},
) => {
  const reader = createFullTestReader(options)
  const turnLeftOrTop = vi.spyOn(reader.navigation, "turnLeftOrTop")
  const turnRightOrBottom = vi.spyOn(reader.navigation, "turnRightOrBottom")

  mountTestReader(reader)

  const getPageTurns = () => ({
    left: turnLeftOrTop.mock.calls.length,
    right: turnRightOrBottom.mock.calls.length,
  })

  return { reader, getPageTurns }
}

const pressKey = (
  target: EventTarget,
  key: string,
  init: KeyboardEventInit = {},
) => {
  const keyDown = new KeyboardEvent("keydown", {
    key,
    bubbles: true,
    cancelable: true,
    ...init,
  })

  target.dispatchEvent(keyDown)
  target.dispatchEvent(
    new KeyboardEvent("keyup", { key, bubbles: true, cancelable: true }),
  )

  return keyDown
}

/** The element, in the body of its document, with the focus. */
const appendFocusedElement = (element: HTMLElement) => {
  element.ownerDocument.body.appendChild(element)
  element.focus()

  return element
}

const getDocumentOfLoadedSpineItem = async (
  reader: ReturnType<typeof createFullTestReader>,
) => {
  await firstValueFrom(
    combineLatest(
      reader.spineItemsManager.items.map((item) => item.watch("loadStatus")),
    ).pipe(filter((statuses) => statuses.includes("loaded"))),
  )

  const loadedDocument = reader.spineItemsManager.items.find(
    (item) => item.loadedDocument,
  )?.loadedDocument

  if (!loadedDocument) throw new Error("no spine item is loaded")

  return loadedDocument
}

describe("hotkeys", () => {
  it("turns the page with the arrow keys of the page turn direction, once for each press", () => {
    const { getPageTurns } = createReaderWatchingPageTurns()

    const arrowRight = pressKey(document, "ArrowRight")
    pressKey(document, "ArrowLeft")
    pressKey(document, "ArrowDown")

    expect(getPageTurns()).toEqual({ left: 1, right: 1 })
    expect(arrowRight.defaultPrevented).toBe(true)
  })

  it("turns the page with ArrowUp and ArrowDown when pages turn vertically", () => {
    const { getPageTurns } = createReaderWatchingPageTurns({
      pageTurnDirection: "vertical",
    })

    pressKey(document, "ArrowDown")
    pressKey(document, "ArrowUp")
    pressKey(document, "ArrowRight")

    expect(getPageTurns()).toEqual({ left: 1, right: 1 })
  })

  it("leaves the keys to the browser in scrollable mode", () => {
    const { getPageTurns } = createReaderWatchingPageTurns({
      pageTurnMode: "scrollable",
    })

    const arrowDown = pressKey(document, "ArrowDown")

    expect(getPageTurns()).toEqual({ left: 0, right: 0 })
    expect(arrowDown.defaultPrevented).toBe(false)
  })

  it("never turns the page on a key that the app's page uses, or that is not a plain press", () => {
    const { getPageTurns } = createReaderWatchingPageTurns()
    const editableElement = document.createElement("div")
    editableElement.contentEditable = "true"
    const elementsUsingArrowKeys = [
      document.createElement("input"),
      document.createElement("textarea"),
      document.createElement("select"),
      editableElement,
    ]

    const keyDownsLeftToApp = [
      ...elementsUsingArrowKeys.map((element) =>
        pressKey(appendFocusedElement(element), "ArrowRight"),
      ),
      pressKey(document, "ArrowRight", { repeat: true }),
      pressKey(document, "ArrowLeft", { altKey: true }),
      pressKey(document, "ArrowRight", { shiftKey: true }),
      pressKey(document, "ArrowRight", { ctrlKey: true }),
      pressKey(document, "ArrowRight", { metaKey: true }),
    ]

    // A widget of the app that handles the key prevents its default.
    const slider = appendFocusedElement(document.createElement("div"))
    slider.addEventListener("keydown", (event) => event.preventDefault())
    pressKey(slider, "ArrowRight")

    expect(getPageTurns()).toEqual({ left: 0, right: 0 })
    expect(
      keyDownsLeftToApp.map(({ defaultPrevented }) => defaultPrevented),
    ).toEqual(keyDownsLeftToApp.map(() => false))

    for (const element of [...elementsUsingArrowKeys, slider]) element.remove()
  })

  it("turns the page with a key pressed in the document of a loaded spine item", async () => {
    const { reader, getPageTurns } = createReaderWatchingPageTurns({
      getRenderer: renderTextDocuments,
    })
    const loadedDocument = await getDocumentOfLoadedSpineItem(reader)

    pressKey(loadedDocument, "ArrowRight")
    pressKey(
      appendFocusedElement(loadedDocument.createElement("input")),
      "ArrowLeft",
    )

    expect(getPageTurns()).toEqual({ left: 0, right: 1 })
  })

  it("turns the page in the reading order with Page Up and Page Down", () => {
    const { getPageTurns } = createReaderWatchingPageTurns()

    const pageDown = pressKey(document, "PageDown")
    pressKey(document, "PageDown")
    pressKey(document, "PageUp")

    expect(getPageTurns()).toEqual({ left: 1, right: 2 })
    expect(pageDown.defaultPrevented).toBe(true)
  })

  it("turns to the left with Page Down in a right-to-left book, and down when pages turn vertically", () => {
    const rightToLeftManifest = {
      ...createPrePaginatedManifest(),
      readingDirection: "rtl" as const,
    }
    const horizontalReader = createReaderWatchingPageTurns({
      manifest: rightToLeftManifest,
    })

    pressKey(document, "PageDown")

    expect(horizontalReader.getPageTurns()).toEqual({ left: 1, right: 0 })

    horizontalReader.reader.destroy()

    const verticalReader = createReaderWatchingPageTurns({
      manifest: rightToLeftManifest,
      pageTurnDirection: "vertical",
    })

    pressKey(document, "PageDown")

    expect(verticalReader.getPageTurns()).toEqual({ left: 0, right: 1 })
  })

  it("turns the page with the keys of pageTurnKeys only, and with none once the app updates it to {}", () => {
    const { reader, getPageTurns } = createReaderWatchingPageTurns({
      pageTurnKeys: { j: "next", k: "previous" },
    })

    pressKey(document, "ArrowRight")
    pressKey(document, "PageDown")
    pressKey(document, "j")
    pressKey(document, "j")
    pressKey(document, "k")

    expect(getPageTurns()).toEqual({ left: 1, right: 2 })

    reader.settings.update({ pageTurnKeys: {} })
    const keyDownsAfterUpdate = [
      pressKey(document, "j"),
      pressKey(document, "ArrowRight"),
    ]

    expect(getPageTurns()).toEqual({ left: 1, right: 2 })
    expect(
      keyDownsAfterUpdate.map(({ defaultPrevented }) => defaultPrevented),
    ).toEqual([false, false])
  })

  it("gives the key downs of the page and of each loaded spine item, except those in an element that takes keyboard input", async () => {
    const { reader } = createReaderWatchingPageTurns({
      getRenderer: renderTextDocuments,
    })
    const loadedDocument = await getDocumentOfLoadedSpineItem(reader)
    const keyDowns: { key: string; target: EventTarget | null }[] = []

    reader.hotkeys.keyDown$.subscribe(({ key, target }) => {
      keyDowns.push({ key, target })
    })

    pressKey(document, "t")
    pressKey(loadedDocument.body, "t", { shiftKey: true })
    const inputOfPage = appendFocusedElement(document.createElement("input"))
    pressKey(inputOfPage, "x")
    pressKey(
      appendFocusedElement(loadedDocument.createElement("textarea")),
      "y",
    )

    expect(keyDowns).toEqual([
      { key: "t", target: document },
      { key: "t", target: loadedDocument.body },
    ])

    inputOfPage.remove()
  })
})
