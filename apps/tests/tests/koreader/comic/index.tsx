import { createArchiveFromZip } from "@prose-reader/archive-reader"
import { cbzEnhancer, streamerHooks } from "@prose-reader/cbz"
import { createReader } from "@prose-reader/core"
import { koreaderEnhancer } from "@prose-reader/enhancer-koreader"
import { openBook } from "@prose-reader/streamer"

/**
 * A comic opened the way a library app opens one: the archive sorted by name,
 * its panorama split by the cbz streamer hooks, and the halves' cfis
 * rewritten by the cbz enhancer.
 */
async function run() {
  const response = await fetch("http://localhost:3333/epubs/koreader-pages.cbz")
  const archive = await createArchiveFromZip(await response.blob(), {
    name: "koreader-pages.cbz",
    orderByAlpha: true,
  })
  const book = await openBook(archive, { hooks: streamerHooks })

  const reader = koreaderEnhancer(cbzEnhancer(createReader))({
    ...book,
    pageTurnAnimation: "none",
    layoutLayerTransition: false,
  })

  // biome-ignore lint/style/noNonNullAssertion: TODO
  reader.mount(document.getElementById(`app`)!)

  // @ts-expect-error export for the spec
  window.reader = reader
}

run()
