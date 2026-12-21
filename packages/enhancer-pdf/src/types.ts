/// <reference types="vite/client" />

import type { Archive } from "@prose-reader/archive-reader"
import type { Manifest } from "@prose-reader/core"
import type { Observable } from "rxjs"

export type EnhancerOptions = {
  pdf: {
    pdfjsViewerInlineCss: string
  }
}

/** The fields that the pdf enhancer reads on the book given to `load()`. */
export type PdfEnhancerBook = {
  /**
   * Emits the pdf archive, from `createArchiveFromPdf`, that a spine item
   * whose container path ends in `.pdf` shows a page of. The archive must
   * stay open while the reader shows the book. The enhancer calls it and
   * subscribes when it first reads a page of the item, and again on the
   * next read after it errors. It unsubscribes when the reader shows another
   * book or is destroyed, so `Streamer.accessArchive` holds the archive
   * exactly that long. A book without pdf items needs none.
   */
  getArchiveForItem?: (
    item: Manifest["spineItems"][number],
  ) => Observable<Archive>
}
