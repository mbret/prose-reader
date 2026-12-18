import "@prose-reader/react-reader/index.css"
import { ChakraProvider, defaultSystem } from "@chakra-ui/react"
import { type CreateReaderOptions, createReader } from "@prose-reader/core"
import { gesturesEnhancer } from "@prose-reader/enhancer-gestures"
import { ReactReader, ReactReaderProvider } from "@prose-reader/react-reader"
import { useCallback } from "react"
import { createRoot } from "react-dom/client"
import { openFixtureBook } from "../../fixtureBook"

const createAppReader = gesturesEnhancer(createReader)

const searchParams = new URLSearchParams(window.location.search)

/** `?quickMenu=open` opens the quick menu, which stays as the page opens it. */
const isQuickMenuOpen = searchParams.get("quickMenu") === "open"

/**
 * `?pageHeaderAndFooter=on` frames the pages with their header and footer,
 * with page margins large enough to hold them. Without it, the progress
 * floats in a corner, beside the floating time.
 */
const hasPageHeaderAndFooter = searchParams.get("pageHeaderAndFooter") === "on"

function App({
  book,
}: {
  book: Pick<CreateReaderOptions, "manifest" | "getResource">
}) {
  const createBookReader = useCallback(() => {
    const reader = createAppReader({
      ...book,
      ...(hasPageHeaderAndFooter && {
        pageMarginTop: 48,
        pageMarginBottom: 48,
      }),
      pageTurnAnimation: "none",
      layoutLayerTransition: false,
    })

    // @ts-expect-error export for the specs
    window.reader = reader

    return reader
  }, [book])

  return (
    <ChakraProvider value={defaultSystem}>
      <ReactReaderProvider createReader={createBookReader}>
        <ReactReader
          quickMenuOpen={isQuickMenuOpen}
          enableFloatingTime
          enablePageHeaderAndFooter={hasPageHeaderAndFooter}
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
