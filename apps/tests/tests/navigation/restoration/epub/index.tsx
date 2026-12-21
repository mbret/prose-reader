import { createReader, type ReadingPosition } from "@prose-reader/core"
import { openFixtureBook } from "../../../fixtureBook"
import { recordChapterDocumentsWhenLoaded } from "./chapterDocumentsWhenLoaded"

async function run() {
  const query = new URLSearchParams(window.location.search)
  // `server/serveBooks.ts` makes the book with lazy images.
  const book = await openFixtureBook(
    query.has("lazyImages")
      ? "accessible_epub_3-lazy-images.epub"
      : "accessible_epub_3.epub",
  )

  const cfi = query.get("cfi")
  const preload = query.get("preload")
  const pageMarginLeft = query.get("pageMarginLeft")
  const pageMarginRight = query.get("pageMarginRight")
  const pageMaxTextWidth = query.get("pageMaxTextWidth")

  const reader = createReader({
    ...book,
    target: cfi ? { type: "cfi", value: cfi } : undefined,
    ...(preload !== null && {
      numberOfAdjacentSpineItemToPreLoad: Number(preload),
    }),
    ...(pageMarginLeft !== null && { pageMarginLeft: Number(pageMarginLeft) }),
    ...(pageMarginRight !== null && {
      pageMarginRight: Number(pageMarginRight),
    }),
    ...(pageMaxTextWidth !== null && {
      pageMaxTextWidth:
        pageMaxTextWidth === "false" ? false : Number(pageMaxTextWidth),
    }),
    pageTurnAnimation: "none",
    layoutLayerTransition: false,
  })

  // Every reading position from the reader's creation on, earlier than a spec
  // can subscribe.
  const readingPositions: ReadingPosition[] = []

  reader.navigation.readingPosition$.subscribe((readingPosition) => {
    readingPositions.push(readingPosition)
  })

  const chapterDocumentsWhenLoaded = recordChapterDocumentsWhenLoaded(reader)

  // biome-ignore lint/style/noNonNullAssertion: TODO
  reader.mount(document.getElementById(`app`)!)

  // @ts-expect-error export for debug
  window.reader = reader
  // @ts-expect-error export for the specs
  window.readingPositions = readingPositions
  // @ts-expect-error export for the specs
  window.chapterDocumentsWhenLoaded = chapterDocumentsWhenLoaded
}

run()
