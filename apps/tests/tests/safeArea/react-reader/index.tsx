import "@prose-reader/react-reader/index.css"
import { ChakraProvider, defaultSystem } from "@chakra-ui/react"
import { type Book, createReader } from "@prose-reader/core"
import { gesturesEnhancer } from "@prose-reader/enhancer-gestures"
import { ReactReader, ReactReaderProvider } from "@prose-reader/react-reader"
import { createRoot } from "react-dom/client"
import { openFixtureBook } from "../../fixtureBook"

const createAppReader = gesturesEnhancer(createReader)

/** `?quickMenu=open` opens the quick menu, which stays as the page opens it. */
const isQuickMenuOpen =
  new URLSearchParams(window.location.search).get("quickMenu") === "open"

const createReaderForProvider = () => {
  const reader = createAppReader({
    pageTurnAnimation: "none",
    layoutLayerTransition: false,
  })

  // @ts-expect-error export for the specs
  window.reader = reader

  return reader
}

function App({ book }: { book: Book }) {
  return (
    <ChakraProvider value={defaultSystem}>
      <ReactReaderProvider createReader={createReaderForProvider} book={book}>
        {/* Without the page header and footer, the progress floats in a
        corner, beside the floating time. */}
        <ReactReader
          quickMenuOpen={isQuickMenuOpen}
          enableFloatingTime
          enablePageHeaderAndFooter={false}
        />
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
