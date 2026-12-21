import { createReader } from "@prose-reader/core"
import { openFixtureBook } from "../../fixtureBook"

async function run() {
  const book = await openFixtureBook("documents-at-root.epub")

  const reader = createReader({
    pageTurnAnimation: "none",
    layoutLayerTransition: false,
  })

  reader.load(book)

  const container = document.getElementById(`app`)

  if (!container) throw new Error("the page has no app element")

  reader.mount(container)

  // @ts-expect-error export for the specs
  window.reader = reader
}

run()
