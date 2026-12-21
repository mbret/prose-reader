import { createArchiveFromText } from "@prose-reader/archive-reader"
import { createReader } from "@prose-reader/core"
import { generateManifestFromArchive, Streamer } from "@prose-reader/streamer"

async function run() {
  // A spec gives the text of the book in the url.
  const textOfBook =
    new URLSearchParams(window.location.search).get(`text`) ?? `test`
  const archive = await createArchiveFromText(textOfBook)
  const streamer = new Streamer({
    getArchive: async () => archive,
    cleanArchiveAfter: 5 * 60 * 1000,
  })

  const manifest = await generateManifestFromArchive(archive)

  const createReaderWithEnhancers = createReader

  const reader = createReaderWithEnhancers({
    pageTurnAnimation: "none",
    layoutLayerTransition: false,
  })

  reader.load({
    manifest,
    getResource: (item) => streamer.fetchResource({ resourcePath: item.href }),
  })

  // biome-ignore lint/style/noNonNullAssertion: TODO
  reader.mount(document.getElementById(`app`)!)

  // @ts-expect-error export for debug
  window.reader = reader
}

run()
