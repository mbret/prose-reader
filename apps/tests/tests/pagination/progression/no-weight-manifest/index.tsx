import { createReader, type Manifest, type Reader } from "@prose-reader/core"
import { createRoot } from "react-dom/client"
import { useObserve } from "reactjrx"
import { of } from "rxjs"

function Progression({ reader }: { reader: Reader }) {
  const { data: pagination } = useObserve(reader.pagination.state$)

  return (
    <div
      style={{
        position: "absolute",
        left: "50%",
        top: "50%",
      }}
    >
      progression: {pagination?.percentageEstimateOfBook}
    </div>
  )
}

async function run() {
  const manifest: Manifest = {
    filename: "sample",
    mediaType: "text/plain",
    title: "sample",
    renditionLayout: "reflowable",
    renditionSpread: "none",
    readingDirection: "ltr",
    items: [],
    spineItems: [
      {
        id: "a.txt",
        href: "a.txt",
        containerUri: "a.txt",
        mediaType: "text/plain",
        index: 0,
      },
      {
        id: "b.txt",
        href: "b.txt",
        containerUri: "b.txt",
        mediaType: "text/plain",
        index: 1,
      },
    ],
  }

  const reader = createReader({
    layoutLayerTransition: false,
    pageTurnAnimation: "none",
  })

  reader.load({
    manifest,
    getResource: (item) => {
      return of(new Response(item.href))
    },
  })

  // biome-ignore lint/style/noNonNullAssertion: TODO
  reader.mount(document.getElementById(`app`)!)

  // @ts-expect-error export for debug
  window.reader = reader

  // biome-ignore lint/style/noNonNullAssertion: TODO
  createRoot(document.getElementById("reactRoot")!).render(
    <Progression reader={reader} />,
  )
}

run()
