import { createReader } from "@prose-reader/core"
import { openFixtureBook } from "../../fixtureBook"

async function run() {
  const book = await openFixtureBook("accessible_epub_3.epub")

  const reader = createReader({
    ...book,
    // One page fills the window, so a page is as wide as the window.
    spreadMode: "never",
    pageTurnAnimation: "none",
    layoutLayerTransition: false,
  })

  // biome-ignore lint/style/noNonNullAssertion: the page always has #app
  reader.mount(document.getElementById(`app`)!)

  // @ts-expect-error export for the spec
  window.reader = reader
}

run()
