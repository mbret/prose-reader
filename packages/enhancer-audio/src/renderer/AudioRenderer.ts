import {
  DocumentRenderer,
  type DocumentRendererLayoutParams,
  setStylePropertyIfChanged,
} from "@prose-reader/core"
import { EMPTY, of } from "rxjs"

export class AudioRenderer extends DocumentRenderer {
  onCreateDocument() {
    const ownerDocument = this.containerElement.ownerDocument
    const rootElement = ownerDocument.createElement(`div`)

    rootElement.style.cssText = `
      box-sizing: border-box;
      width: 100%;
      height: 100%;
      display: block;
    `
    rootElement.setAttribute(`data-prose-reader-audio-page`, this.item.id)

    return of(rootElement)
  }

  onLoadDocument() {
    this.attach()

    return EMPTY
  }

  onUnload() {}

  onLayout({ layoutInputs }: DocumentRendererLayoutParams) {
    const { width, height } = layoutInputs.pageSize
    const rootElement = this.documentContainer

    if (rootElement) {
      setStylePropertyIfChanged(rootElement.style, `width`, `${width}px`)
      setStylePropertyIfChanged(rootElement.style, `height`, `${height}px`)
    }

    return of({ width, height })
  }

  onRenderHeadless() {
    return EMPTY
  }

  getDocumentFrame() {
    return undefined
  }

  get mayContainText() {
    return false
  }

  /**
   * Audio spine items are always pre-paginated (one track per page).
   * Mixed audio/text books with reflowable audio chapters may need
   * to revisit this if that use case arises.
   */
  get renditionLayout(): `pre-paginated` {
    return `pre-paginated`
  }
}
