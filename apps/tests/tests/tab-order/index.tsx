import { createReader } from "@prose-reader/core"
import { openFixtureBook } from "../fixtureBook"
import { TEXT_DIRECTION_BOOKS } from "../utils/scenarioBooks"

async function run() {
  const book = await openFixtureBook(TEXT_DIRECTION_BOOKS.ltr)

  const reader = createReader({
    pageTurnAnimation: "none",
    layoutLayerTransition: false,
  })

  reader.load(book)

  // biome-ignore lint/style/noNonNullAssertion: the page always has #app
  reader.mount(document.getElementById(`app`)!)

  // @ts-expect-error read by the spec
  window.reader = reader
}

run()
