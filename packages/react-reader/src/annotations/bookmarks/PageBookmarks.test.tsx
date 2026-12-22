/* @vitest-environment jsdom */

import { ChakraProvider, defaultSystem } from "@chakra-ui/react"
import type { Annotation } from "@prose-reader/enhancer-annotations"
import { act, useState } from "react"
import { createRoot } from "react-dom/client"
import type { Subscription } from "rxjs"
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest"
import { ReaderContextProvider } from "../../context/ReaderContextProvider.tsx"
import { ReaderInContext } from "../../tests/ReaderInContext.tsx"
import { tapTopRightCorner } from "../../tests/tapTopRightCorner.ts"
import {
  installJsdomLayout,
  mountTextDocumentReader,
  type TextDocumentReader,
} from "../../tests/textDocumentReader.ts"
import { useSyncAnnotationsWithReader } from "../useSyncAnnotationsWithReader.ts"
import { PageBookmarks } from "./PageBookmarks.tsx"

installJsdomLayout()

/**
 * The reader locates a cfi it has not read yet on an idle callback. While
 * these callbacks are held, a list with such a cfi is not located. An empty
 * list, or one whose cfis are all read, is located without a callback.
 */
const idleCallbacks = (() => {
  const heldCallbacks = new Map<number, IdleRequestCallback>()
  let isHeld = false
  let lastHandle = 0

  const run = (callback: IdleRequestCallback) =>
    callback({ didTimeout: false, timeRemaining: () => 0 })

  return {
    request: (callback: IdleRequestCallback) => {
      lastHandle++
      const handle = lastHandle

      heldCallbacks.set(handle, callback)

      if (!isHeld) {
        setTimeout(() => {
          if (isHeld || !heldCallbacks.delete(handle)) return

          run(callback)
        })
      }

      return handle
    },
    cancel: (handle: number) => {
      heldCallbacks.delete(handle)
    },
    hold: () => {
      isHeld = true
    },
    release: () => {
      isHeld = false

      const callbacks = Array.from(heldCallbacks.values())

      heldCallbacks.clear()
      callbacks.forEach(run)
    },
  }
})()

beforeAll(() => {
  vi.stubGlobal("requestIdleCallback", idleCallbacks.request)
  vi.stubGlobal("cancelIdleCallback", idleCallbacks.cancel)
})

// The book has two spine items of one page each: /6/2 and /6/4.
const bookmarkAtStartOfFirstPage: Annotation = {
  id: "atStart",
  cfi: "epubcfi(/6/2!)",
}
const noteInTextOfFirstPage: Annotation = {
  id: "inText",
  cfi: "epubcfi(/6/2!/4/2/1:3)",
  notes: "A note",
}
const highlightOfFirstPage: Annotation = {
  id: "highlight",
  cfi: "epubcfi(/6/2!/4/2,/1:2,/1:11)",
}
const bookmarkOfSecondPage: Annotation = {
  id: "ofSecondPage",
  cfi: "epubcfi(/6/4!)",
}

describe("a tap on the top right corner of a page", () => {
  let container: HTMLDivElement
  let root: ReturnType<typeof createRoot>
  let reader: TextDocumentReader
  let annotationsOfApp: Annotation[]
  let setAnnotationsOfApp: (annotations: Annotation[]) => Promise<void>
  let locationSubscription: Subscription

  function App({ initialAnnotations }: { initialAnnotations: Annotation[] }) {
    const [annotations, setAnnotations] = useState(initialAnnotations)

    annotationsOfApp = annotations
    setAnnotationsOfApp = (nextAnnotations) =>
      act(async () => setAnnotations(nextAnnotations))

    return (
      <ChakraProvider value={defaultSystem}>
        <ReaderContextProvider
          annotations={annotations}
          onAnnotationCreate={(annotation) =>
            setAnnotations((previous) => [
              ...previous,
              { ...annotation, id: crypto.randomUUID() },
            ])
          }
          onAnnotationDelete={(id) =>
            setAnnotations((previous) =>
              previous.filter((annotation) => annotation.id !== id),
            )
          }
        >
          <ReaderInContext reader={reader} />
          <SyncAnnotationsWithReader />
          <PageBookmarks />
        </ReaderContextProvider>
      </ChakraProvider>
    )
  }

  function SyncAnnotationsWithReader() {
    useSyncAnnotationsWithReader()

    return null
  }

  /**
   * Resolves once the reader shows its first page and has located the
   * annotations. `onLocated` is called each time the located annotations
   * change.
   */
  const openBookWith = async (initialAnnotations: Annotation[]) => {
    reader = await mountTextDocumentReader()

    const onLocated = vi.fn()

    locationSubscription =
      reader.annotations.annotationsByItemPage$.subscribe(onLocated)

    await act(async () => {
      root.render(<App initialAnnotations={initialAnnotations} />)
    })
    await act(() => vi.waitFor(() => expect(onLocated).toHaveBeenCalled()))

    return { onLocated }
  }

  beforeEach(() => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
    container = document.createElement("div")
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(async () => {
    await act(async () => {
      idleCallbacks.release()
      root.unmount()
    })
    locationSubscription.unsubscribe()
    reader.destroy()
    document.body.replaceChildren()
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: false })
  })

  it("removes the bookmark that the tap before it made, before the reader locates it", async () => {
    const { onLocated } = await openBookWith([])

    idleCallbacks.hold()
    onLocated.mockClear()

    const numberOfAnnotationsAfterEachTap: number[] = []

    for (let tapIndex = 0; tapIndex < 3; tapIndex++) {
      await tapTopRightCorner(reader)
      numberOfAnnotationsAfterEachTap.push(annotationsOfApp.length)
    }

    expect(numberOfAnnotationsAfterEachTap).toEqual([1, 0, 1])
    expect(onLocated).not.toHaveBeenCalled()
  })

  /**
   * The bookmark of the second page is never located here, which holds back
   * every list that has it. Without it, the reader would locate the empty list
   * at once, and the second tap would not test an older location.
   */
  it("bookmarks the page again after a tap that removed its bookmark, before the reader locates the list without it", async () => {
    const { onLocated } = await openBookWith([bookmarkAtStartOfFirstPage])

    idleCallbacks.hold()
    onLocated.mockClear()
    await setAnnotationsOfApp([
      bookmarkAtStartOfFirstPage,
      bookmarkOfSecondPage,
    ])

    await tapTopRightCorner(reader)
    expect(annotationsOfApp).toEqual([bookmarkOfSecondPage])

    await tapTopRightCorner(reader)
    expect(annotationsOfApp).toEqual([
      bookmarkOfSecondPage,
      { id: expect.any(String), cfi: expect.any(String) },
    ])
    expect(onLocated).not.toHaveBeenCalled()
  })

  it("removes every bookmark of the page, with their notes, and no other annotation", async () => {
    await openBookWith([
      highlightOfFirstPage,
      bookmarkAtStartOfFirstPage,
      bookmarkOfSecondPage,
      noteInTextOfFirstPage,
    ])

    await tapTopRightCorner(reader)

    expect(annotationsOfApp).toEqual([
      highlightOfFirstPage,
      bookmarkOfSecondPage,
    ])
  })
})
