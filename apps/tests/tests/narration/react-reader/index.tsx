import "@prose-reader/react-reader/index.css"
import { ChakraProvider, defaultSystem } from "@chakra-ui/react"
import { type CreateReaderOptions, createReader } from "@prose-reader/core"
import { gesturesEnhancer } from "@prose-reader/enhancer-gestures"
import {
  narrationEnhancer,
  type SpeechEngine,
  type SpeechEvent,
  speech,
} from "@prose-reader/enhancer-narration"
import { ReactReader, ReactReaderProvider } from "@prose-reader/react-reader"
import { useCallback } from "react"
import { createRoot } from "react-dom/client"
import { Observable } from "rxjs"
import { NUMBERED_SENTENCES_BOOK } from "../../../server/numberedSentences"
import { openFixtureBook } from "../../fixtureBook"

const createAppReader = narrationEnhancer(gesturesEnhancer(createReader))

let startVoiceOfTextBeingSpoken = () => {}

/** A voice that starts each text when a spec says so, and never ends it. */
const engine: SpeechEngine = {
  speak: () =>
    new Observable<SpeechEvent>((subscriber) => {
      startVoiceOfTextBeingSpoken = () => subscriber.next({ type: "start" })
    }),
}

function App({
  book,
}: {
  book: Pick<CreateReaderOptions, "manifest" | "getResource">
}) {
  const createBookReader = useCallback(() => {
    const reader = createAppReader({
      ...book,
      pageTurnAnimation: "none",
      layoutLayerTransition: false,
      narration: { sources: [speech({ engine })] },
    })

    // @ts-expect-error export for the specs
    window.reader = reader

    return reader
  }, [book])

  return (
    <ChakraProvider value={defaultSystem}>
      <ReactReaderProvider createReader={createBookReader}>
        <ReactReader quickMenuOpen />
      </ReactReaderProvider>
    </ChakraProvider>
  )
}

async function run() {
  const book = await openFixtureBook(NUMBERED_SENTENCES_BOOK)

  // @ts-expect-error export for the specs
  window.startVoiceOfTextBeingSpoken = () => startVoiceOfTextBeingSpoken()

  // biome-ignore lint/style/noNonNullAssertion: the page holds the element
  createRoot(document.getElementById("app")!).render(<App book={book} />)
}

run()
