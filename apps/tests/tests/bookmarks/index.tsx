import { createReader } from "@prose-reader/core"
import {
  type Annotation,
  annotationsEnhancer,
} from "@prose-reader/enhancer-annotations"
import { gesturesEnhancer } from "@prose-reader/enhancer-gestures"
import { pdfEnhancer } from "@prose-reader/enhancer-pdf"
import { generateManifestFromArchive } from "@prose-reader/streamer"
import pdfjsViewerInlineCss from "pdfjs-dist/web/pdf_viewer.css?inline"
import { createRoot } from "react-dom/client"
import { useObserve } from "reactjrx"
import { BehaviorSubject, of } from "rxjs"
import { openPdfFixtureArchive } from "../pdfFixture"

const createReaderWithEnhancers = gesturesEnhancer(
  pdfEnhancer(annotationsEnhancer(createReader)),
)

function Bookmarks({
  reader,
  annotations$,
}: {
  reader: ReturnType<typeof createReaderWithEnhancers>
  annotations$: BehaviorSubject<Annotation[]>
}) {
  const { data: pagination } = useObserve(
    () => reader.pagination.state$,
    [reader],
  )
  const { data: annotationsByItemPage } = useObserve(
    () => reader.annotations.annotationsByItemPage$,
    [reader],
  )
  const { spineItemIndex, pageIndexInSpineItem } = pagination?.begin ?? {}
  // This scenario only makes annotations of whole pages.
  const bookmarkForPage =
    spineItemIndex === undefined || pageIndexInSpineItem === undefined
      ? undefined
      : annotationsByItemPage
          ?.get(spineItemIndex)
          ?.get(pageIndexInSpineItem)?.[0]

  return (
    <button
      type="button"
      id="mark"
      style={{
        position: "absolute",
        left: "50%",
        top: "50%",
        border: "1px solid red",
        backgroundColor: bookmarkForPage ? "green" : "red",
        width: 100,
        height: 100,
        color: "white",
      }}
      onClick={() => {
        if (bookmarkForPage) {
          annotations$.next(
            annotations$.value.filter(
              (annotation) => annotation.id !== bookmarkForPage.id,
            ),
          )
        } else {
          const annotation = reader.annotations.createAnnotation({
            absolutePageIndex: pagination?.begin.absolutePageIndex ?? 0,
          })

          if (annotation) {
            annotations$.next([
              ...annotations$.value,
              { ...annotation, id: crypto.randomUUID() },
            ])
          }
        }
      }}
    >
      Page {pagination?.begin.absolutePageIndex}
    </button>
  )
}

async function run() {
  const archive = await openPdfFixtureArchive("sample-3.pdf")
  const manifest = await generateManifestFromArchive(archive)
  const annotations$ = new BehaviorSubject<Annotation[]>([])

  const reader = createReaderWithEnhancers({
    pageTurnAnimation: "none",
    layoutLayerTransition: false,
    pdf: {
      pdfjsViewerInlineCss,
      getArchiveForItem: () => {
        return of(archive)
      },
    },
    annotations: {
      annotations$,
    },
  })

  reader.load({ manifest })

  // biome-ignore lint/style/noNonNullAssertion: TODO
  createRoot(document.getElementById("bookmarks")!).render(
    <Bookmarks reader={reader} annotations$={annotations$} />,
  )

  // biome-ignore lint/style/noNonNullAssertion: TODO
  reader.mount(document.getElementById(`app`)!)

  // @ts-expect-error export for debug
  window.reader = reader
}

run()
