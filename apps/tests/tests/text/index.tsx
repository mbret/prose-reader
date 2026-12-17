import { createArchiveFromText } from "@prose-reader/archive-reader"
import { createReader } from "@prose-reader/core"
import { openBook } from "@prose-reader/streamer"

async function run() {
  // A spec gives the text of the book in the url.
  const textOfBook =
    new URLSearchParams(window.location.search).get(`text`) ?? `test`
  const book = await openBook(await createArchiveFromText(textOfBook))

  const reader = createReader({
    ...book,
    pageTurnAnimation: "none",
    layoutLayerTransition: false,
  })

  // biome-ignore lint/style/noNonNullAssertion: TODO
  reader.mount(document.getElementById(`app`)!)

  // @ts-expect-error export for debug
  window.reader = reader
}

run()
