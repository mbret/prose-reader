import { createReader } from "@prose-reader/core"
import { gesturesEnhancer } from "@prose-reader/enhancer-gestures"
import { openFixtureBook } from "../../fixtureBook"
import { getFileOfRequestedBook } from "../../utils/scenarioBooks"

const PAN_BOOKS = { comic: "sample.cbz", text: "accessible_epub_3.epub" }

async function run() {
  const book = await openFixtureBook(getFileOfRequestedBook(PAN_BOOKS, "comic"))
  const query = new URLSearchParams(window.location.search)
  const panNavigation = query.get("panNavigation") === "swipe" ? "swipe" : "pan"

  const createReaderWithEnhancers = gesturesEnhancer(createReader)

  const reader = createReaderWithEnhancers({
    ...book,
    pageTurnAnimation: "none",
    layoutLayerTransition: false,
    gestures: { panNavigation },
  })

  // biome-ignore lint/style/noNonNullAssertion: TODO
  reader.mount(document.getElementById(`app`)!)

  // @ts-expect-error export for debug
  window.reader = reader
}

run()
