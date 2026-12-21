import { createReader } from "@prose-reader/core"
import { openFixtureBook } from "../fixtureBook"

async function run() {
  const [firstBook, nextBook] = await Promise.all([
    openFixtureBook("sample.cbz"),
    openFixtureBook("haruko-html-jpeg.epub"),
  ])

  const reader = createReader({
    pageTurnAnimation: "none",
    layoutLayerTransition: false,
  })

  reader.load(firstBook)

  // biome-ignore lint/style/noNonNullAssertion: TODO
  reader.mount(document.getElementById(`app`)!)

  // @ts-expect-error export for debug
  window.reader = reader
  // @ts-expect-error export for the spec, which switches the book
  window.loadNextBook = () => reader.load(nextBook)
}

run()
