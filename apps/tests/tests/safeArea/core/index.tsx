import { createReader } from "@prose-reader/core"
import { openFixtureBook } from "../../fixtureBook"

/**
 * A reflowable book in a reader that fills a page drawn under the notch and
 * the system bars, with the default page margins.
 */
async function run() {
  const book = await openFixtureBook("accessible_epub_3.epub")

  const reader = createReader({
    ...book,
    pageTurnAnimation: "none",
    layoutLayerTransition: false,
  })

  // biome-ignore lint/style/noNonNullAssertion: the page always has #app
  reader.mount(document.getElementById(`app`)!)

  // @ts-expect-error read by the spec
  window.reader = reader
}

run()
