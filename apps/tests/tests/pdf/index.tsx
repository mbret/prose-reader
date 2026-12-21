import { createReader } from "@prose-reader/core"
import { gesturesEnhancer } from "@prose-reader/enhancer-gestures"
import { pdfEnhancer } from "@prose-reader/enhancer-pdf"
import { generateManifestFromArchive } from "@prose-reader/streamer"
import pdfjsViewerInlineCss from "pdfjs-dist/web/pdf_viewer.css?inline"
import { lastValueFrom, of } from "rxjs"
import { openPdfFixtureArchive } from "../pdfFixture"

async function run() {
  // `?file=` opens another fixture than the default one
  const file =
    new URLSearchParams(window.location.search).get("file") ?? "sample-3.pdf"
  const archive = await openPdfFixtureArchive(file)
  const manifest = await generateManifestFromArchive(archive)

  const createReaderWithEnhancers = gesturesEnhancer(pdfEnhancer(createReader))

  const reader = createReaderWithEnhancers({
    pageTurnAnimation: "none",
    layoutLayerTransition: false,
    pdf: {
      pdfjsViewerInlineCss,
      getArchiveForItem: () => {
        return of(archive)
      },
    },
  })

  reader.load({ manifest })

  // biome-ignore lint/style/noNonNullAssertion: TODO
  reader.mount(document.getElementById(`app`)!)

  // @ts-expect-error export for debug
  window.reader = reader
  // @ts-expect-error export for debug
  window.lastValueFrom = lastValueFrom
}

run()
