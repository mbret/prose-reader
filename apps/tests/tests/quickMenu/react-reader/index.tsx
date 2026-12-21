import "@prose-reader/react-reader/index.css"
import { ChakraProvider, defaultSystem } from "@chakra-ui/react"
import { type Book, createReader } from "@prose-reader/core"
import { annotationsEnhancer } from "@prose-reader/enhancer-annotations"
import { galleryEnhancer } from "@prose-reader/enhancer-gallery"
import { gesturesEnhancer } from "@prose-reader/enhancer-gestures"
import { narrationEnhancer } from "@prose-reader/enhancer-narration"
import { searchEnhancer } from "@prose-reader/enhancer-search"
import { ReactReader, ReactReaderProvider } from "@prose-reader/react-reader"
import { createRoot } from "react-dom/client"
import { NEVER } from "rxjs"
import { openFixtureBook } from "../../fixtureBook"

/**
 * A reader with the enhancers that add controls to the quick menu: the
 * search adds a button to the bottom bar, and the narration a Read aloud
 * button that shows a row of controls.
 */
const createAppReader = narrationEnhancer(
  galleryEnhancer(
    searchEnhancer(annotationsEnhancer(gesturesEnhancer(createReader))),
  ),
)

const createReaderForProvider = () => {
  const reader = createAppReader({
    pageTurnAnimation: "none",
    layoutLayerTransition: false,
    narration: { sources: [{ getNarrationOfSpineItem: () => NEVER }] },
  })

  // @ts-expect-error export for the specs
  window.reader = reader

  return reader
}

function App({ book }: { book: Book }) {
  return (
    <ChakraProvider value={defaultSystem}>
      <ReactReaderProvider createReader={createReaderForProvider} book={book}>
        <ReactReader quickMenuOpen />
      </ReactReaderProvider>
    </ChakraProvider>
  )
}

async function run() {
  const book = await openFixtureBook("accessible_epub_3.epub")

  // biome-ignore lint/style/noNonNullAssertion: the page holds the element
  createRoot(document.getElementById("app")!).render(<App book={book} />)
}

run()
