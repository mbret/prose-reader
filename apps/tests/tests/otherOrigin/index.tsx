import { createReader } from "@prose-reader/core"
import { openFixtureBookOfOtherOrigin } from "../fixtureBook"

/**
 * A book streamed from another origin than the page's, whose text is set in a
 * font it embeds (see `server/serveBooks.ts`).
 */
async function run() {
  const reader = createReader({
    ...(await openFixtureBookOfOtherOrigin(
      "accessible_epub_3-liberation-sans.epub",
    )),
    pageTurnAnimation: "none",
    layoutLayerTransition: false,
  })

  // biome-ignore lint/style/noNonNullAssertion: the page always has #app
  reader.mount(document.getElementById(`app`)!)

  // @ts-expect-error read by the spec
  window.reader = reader
}

run()
