import "@prose-reader/react-reader/index.css"
import { ChakraProvider, defaultSystem } from "@chakra-ui/react"
import { type CreateReaderOptions, createReader } from "@prose-reader/core"
import {
  type Annotation,
  annotationsEnhancer,
} from "@prose-reader/enhancer-annotations"
import { gesturesEnhancer } from "@prose-reader/enhancer-gestures"
import { ReactReader, ReactReaderProvider } from "@prose-reader/react-reader"
import { useCallback, useState } from "react"
import { createRoot } from "react-dom/client"
import { openFixtureBook } from "../tests/fixtureBook"

const createAppReader = gesturesEnhancer(annotationsEnhancer(createReader))

/** The smallest app a person could run the W3C tests in. */
function App({
  book,
}: {
  book: Pick<CreateReaderOptions, "manifest" | "getResource">
}) {
  const [annotations, setAnnotations] = useState<Annotation[]>([])

  const createBookReader = useCallback(() => {
    const reader = createAppReader({
      ...book,
      pageTurnAnimation: "none",
      layoutLayerTransition: false,
    })

    // @ts-expect-error export for the specs
    window.reader = reader

    return reader
  }, [book])

  return (
    <ChakraProvider value={defaultSystem}>
      <ReactReaderProvider
        createReader={createBookReader}
        annotations={annotations}
        onAnnotationCreate={(annotation) => {
          setAnnotations((previous) => [
            ...previous,
            { ...annotation, id: crypto.randomUUID() },
          ])
        }}
      >
        <ReactReader />
      </ReactReaderProvider>
    </ChakraProvider>
  )
}

const bookName = new URLSearchParams(window.location.search).get("book")

if (!bookName) throw new Error("the url names no book")

// biome-ignore lint/style/noNonNullAssertion: the page holds the element
const root = createRoot(document.getElementById("app")!)

openFixtureBook(bookName).then(
  (book) => {
    root.render(<App book={book} />)
  },
  (error: unknown) => {
    root.render(<p role="alert">{`This book cannot be opened: ${error}`}</p>)
  },
)
