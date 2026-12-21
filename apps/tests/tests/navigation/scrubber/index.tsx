import "@prose-reader/react-reader/index.css"
import { ChakraProvider, defaultSystem } from "@chakra-ui/react"
import { type Book, createReader } from "@prose-reader/core"
import { gesturesEnhancer } from "@prose-reader/enhancer-gestures"
import { ReactReader, ReactReaderProvider } from "@prose-reader/react-reader"
import { createRoot } from "react-dom/client"
import { openFixtureBook } from "../../fixtureBook"
import { getFileOfRequestedBook } from "../../utils/scenarioBooks"
import { SCRUBBER_BOOKS } from "./scrubberBooks"

const createAppReader = gesturesEnhancer(createReader)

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
        <ReactReader quickMenuOpen />
      </ReactReaderProvider>
    </ChakraProvider>
  )
}

async function run() {
  const book = await openFixtureBook(
    getFileOfRequestedBook(SCRUBBER_BOOKS, "pre-paginated-rtl"),
  )

  // biome-ignore lint/style/noNonNullAssertion: the page holds the element
  createRoot(document.getElementById("app")!).render(<App book={book} />)
}

run()
