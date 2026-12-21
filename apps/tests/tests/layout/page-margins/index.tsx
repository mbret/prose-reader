import { createReader } from "@prose-reader/core"
import { openFixtureBook } from "../../fixtureBook"
import {
  getFileOfRequestedBook,
  TEXT_DIRECTION_BOOKS,
} from "../../utils/scenarioBooks"

async function run() {
  const book = await openFixtureBook(
    getFileOfRequestedBook(TEXT_DIRECTION_BOOKS, "ltr"),
  )

  const reader = createReader({
    // One page fills the window, so a page is as wide as the window.
    spreadMode: "never",
    pageTurnAnimation: "none",
    layoutLayerTransition: false,
  })

  reader.load(book)

  // biome-ignore lint/style/noNonNullAssertion: the page always has #app
  reader.mount(document.getElementById(`app`)!)

  // @ts-expect-error export for the spec
  window.reader = reader
}

run()
