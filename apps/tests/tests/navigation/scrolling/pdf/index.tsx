import { createReader } from "@prose-reader/core"
import { pdfEnhancer } from "@prose-reader/enhancer-pdf"
import { generateManifestFromArchive } from "@prose-reader/streamer"
import pdfjsViewerInlineCss from "pdfjs-dist/web/pdf_viewer.css?inline"
import { of } from "rxjs"
import { openPdfFixtureArchive } from "../../../pdfFixture"

async function run() {
  const archive = await openPdfFixtureArchive("sample-3.pdf")
  const manifest = await generateManifestFromArchive(archive)

  const createReaderWithEnhancers = pdfEnhancer(createReader)

  const query = new URLSearchParams(window.location.search)
  const cfi = query.get("cfi")

  const reader = createReaderWithEnhancers({
    pageTurnAnimation: "none",
    pageTurnMode: "scrollable",
    layoutLayerTransition: false,
    pdf: {
      pdfjsViewerInlineCss,
      getArchiveForItem: () => {
        return of(archive)
      },
    },
  })

  reader.load(
    { manifest },
    { target: cfi ? { type: "cfi", value: cfi } : undefined },
  )

  // biome-ignore lint/style/noNonNullAssertion: TODO
  reader.mount(document.getElementById(`app`)!)

  // @ts-expect-error export for debug
  window.reader = reader
}

run()
