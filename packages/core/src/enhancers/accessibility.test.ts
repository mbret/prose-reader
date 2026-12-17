import { combineLatest, filter, firstValueFrom } from "rxjs"
import { describe, expect, it } from "vitest"
import type { DocumentRendererParams } from "../spineItem/renderer/DocumentRenderer.ts"
import {
  createFullTestReader,
  installReaderTestEnvironment,
  mountTestReader,
  TextDocumentRenderer,
} from "../tests/readerHarness.ts"
import { createFrameElement } from "./html/renderer/createFrameElement.ts"
import { CONTAINER_HTML_PREFIX as PLACEHOLDER_CLASS_NAME } from "./layout/createPlaceholderPages.ts"

installReaderTestEnvironment()

/** A text document titled after its spine item's id, but for the second one. */
class TitledTextDocumentRenderer extends TextDocumentRenderer {
  onLoadDocument() {
    const documentLoad$ = super.onLoadDocument()
    const frameDocument = this.getDocumentFrame()?.contentDocument

    if (frameDocument && this.item.index !== 1) {
      frameDocument.title = `Title of ${this.item.id}`
    }

    return documentLoad$
  }
}

const everyItemLoaded = (reader: ReturnType<typeof createFullTestReader>) =>
  firstValueFrom(
    combineLatest(
      reader.spineItemsManager.items.map((item) => item.watch("loadStatus")),
    ).pipe(
      filter((statuses) => statuses.every((status) => status === "loaded")),
    ),
  )

describe("accessibility", () => {
  it("names the frame of a spine item after the title of its document", async () => {
    const reader = createFullTestReader({
      getRenderer: () => (props: DocumentRendererParams) =>
        new TitledTextDocumentRenderer(props),
    })
    const [firstItem] = reader.context.manifest.spineItems

    mountTestReader(reader)
    await everyItemLoaded(reader)

    const labelsOfFrames = reader.spineItemsManager.items.map((item) =>
      item.renderer.getDocumentFrame()?.getAttribute("aria-label"),
    )

    expect(labelsOfFrames).toEqual([`Title of ${firstItem?.id}`, null])
  })

  it("makes no landmark of the frame of a spine item", () => {
    expect(createFrameElement(document).hasAttribute("role")).toBe(false)
  })

  it("hides the placeholder of every spine item from screen readers", () => {
    const reader = createFullTestReader()

    mountTestReader(reader)

    const placeholders = reader.spineItemsManager.items.map((item) =>
      item.element.querySelector(`.${PLACEHOLDER_CLASS_NAME}`),
    )

    expect(
      placeholders.map((placeholder) =>
        placeholder?.getAttribute("aria-hidden"),
      ),
    ).toEqual(placeholders.map(() => "true"))
  })
})
