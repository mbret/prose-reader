import { createReader } from "@prose-reader/core"
import { streamerEnhancer } from "@prose-reader/enhancer-streamer"

/**
 * Opens a fixture of `public/epubs` with the streamer enhancer, from its url,
 * or from a `File` that the page makes of it: `?book=<name>&from=file`.
 */
async function run() {
  const query = new URLSearchParams(window.location.search)
  const bookName = query.get("book") ?? "sample.cbz"
  const bookUrl = `/epubs/${encodeURIComponent(bookName)}`
  const book =
    query.get("from") === "file"
      ? new File([await (await fetch(bookUrl)).blob()], bookName)
      : bookUrl

  const createBookReader = streamerEnhancer(createReader)
  const reader = await createBookReader({
    book,
    pageTurnAnimation: "none",
    layoutLayerTransition: false,
  })

  // biome-ignore lint/style/noNonNullAssertion: the page always has #app
  reader.mount(document.getElementById(`app`)!)

  // @ts-expect-error read by the spec
  window.reader = reader
}

run()
