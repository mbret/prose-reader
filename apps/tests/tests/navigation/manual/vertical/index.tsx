import { createReader } from "@prose-reader/core"
import { openFixtureBook } from "../../../fixtureBook"

async function run() {
  const book = await openFixtureBook("sample.cbz")

  const query = new URLSearchParams(window.location.search)
  const cfi = query.get("cfi")

  const reader = createReader({
    pageTurnAnimation: "none",
    pageTurnDirection: "vertical",
    layoutLayerTransition: false,
  })

  reader.load(book, { target: cfi ? { type: "cfi", value: cfi } : undefined })

  // biome-ignore lint/style/noNonNullAssertion: TODO
  reader.mount(document.getElementById(`app`)!)

  // @ts-expect-error export for debug
  window.reader = reader
}

run()
