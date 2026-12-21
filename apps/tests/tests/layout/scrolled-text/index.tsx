import { type Book, createReader } from "@prose-reader/core"
import { openFixtureBook } from "../../fixtureBook"
import {
  getFileOfRequestedBook,
  TEXT_DIRECTION_BOOKS,
} from "../../utils/scenarioBooks"

/**
 * A text book, read the way the url asks: `book` is the direction of its text,
 * `flow=scrolled-continuous` makes the book declare that flow, `pageTurnMode`
 * is the setting of that name, and the book opens at `cfi`. With
 * `fixedLayoutCover=true`, its first document is a page of fixed layout. Only
 * the chapters the reader shows load, so a chapter loading above the one a
 * spec looks at does not move it.
 */
async function run() {
  const query = new URLSearchParams(window.location.search)
  const { manifest, getResource } = await openFixtureBook(
    getFileOfRequestedBook(TEXT_DIRECTION_BOOKS, "ltr"),
  )
  const hasFixedLayoutCover = query.get("fixedLayoutCover") === "true"
  const book: Book = {
    manifest: {
      ...manifest,
      ...(query.get("flow") === "scrolled-continuous" && {
        renditionFlow: "scrolled-continuous",
      }),
      spineItems: manifest.spineItems.map((spineItem) =>
        hasFixedLayoutCover && spineItem.index === 0
          ? { ...spineItem, renditionLayout: "pre-paginated" }
          : spineItem,
      ),
    },
    getResource,
  }

  const reader = createReader({
    pageTurnAnimation: "none",
    layoutLayerTransition: false,
    numberOfAdjacentSpineItemToPreLoad: 0,
    ...(query.get("pageTurnMode") === "scrollable" && {
      pageTurnMode: "scrollable",
    }),
  })

  const cfi = query.get("cfi")

  reader.load(book, cfi ? { target: { type: "cfi", value: cfi } } : undefined)

  // biome-ignore lint/style/noNonNullAssertion: the page always has #app
  reader.mount(document.getElementById(`app`)!)

  // @ts-expect-error read by the spec
  window.reader = reader
}

run()
