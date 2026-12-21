import { cbzEnhancer } from "@prose-reader/cbz"
import { createReader, type NavigationTarget } from "@prose-reader/core"
import { annotationsEnhancer } from "@prose-reader/enhancer-annotations"
import { audioEnhancer } from "@prose-reader/enhancer-audio"
import { galleryEnhancer } from "@prose-reader/enhancer-gallery"
import { gesturesEnhancer } from "@prose-reader/enhancer-gestures"
import {
  browserVoices,
  narrationEnhancer,
  speech,
} from "@prose-reader/enhancer-narration"
import { pdfEnhancer } from "@prose-reader/enhancer-pdf"
import { refitEnhancer } from "@prose-reader/enhancer-refit"
import { searchEnhancer } from "@prose-reader/enhancer-search"
import { BOOKMARK_AREA_DATA_ATTRIBUTE } from "@prose-reader/react-reader"
import pdfjsViewerInlineCss from "pdfjs-dist/web/pdf_viewer.css?inline"
import { useMemo } from "react"
import { useSearchParams } from "react-router"
import { webStreamer } from "../streamer/webStreamer"
import { getReadingPositionKey } from "./usePersistReadingPosition"

export type ReaderInstance = ReturnType<typeof createAppReader>

declare module "@prose-reader/react-reader" {
  interface Register {
    reader: ReaderInstance
  }
}

declare global {
  interface Window {
    reader?: ReaderInstance
  }
}

export const createAppReader = narrationEnhancer(
  refitEnhancer(
    galleryEnhancer(
      pdfEnhancer(
        annotationsEnhancer(
          gesturesEnhancer(
            searchEnhancer(
              audioEnhancer(
                // __
                cbzEnhancer(createReader),
              ),
            ),
          ),
        ),
      ),
    ),
  ),
)

export const useCreateReader = (bookKey: string) => {
  const [searchParams] = useSearchParams()

  return useMemo(
    () =>
      function createReaderOfDemo() {
        const readerOptions: Parameters<typeof createAppReader>[0] = {
          pageTurnAnimation: `slide`,
          pageTurnDirection: searchParams.has("vertical")
            ? `vertical`
            : `horizontal`,
          pageTurnMode: searchParams.has("free") ? `scrollable` : `controlled`,
          gestures: {
            ignore: [
              // ignore gestures within the bookmark area
              `[${BOOKMARK_AREA_DATA_ATTRIBUTE}]`,
            ],
          },
          pdf: {
            pdfjsViewerInlineCss,
            getArchiveForItem: () => webStreamer.accessArchive(bookKey),
          },
          narration: {
            sources: [
              speech({ engine: browserVoices({ includeRemoteVoices: true }) }),
            ],
          },
        }

        return createAppReader(readerOptions)
      },
    [bookKey, searchParams],
  )
}

/**
 * Where the demo opens a book: the reading position it saved for it, read
 * when the reader loads the book.
 */
export const getSavedReadingPositionTarget = (
  bookKey: string,
): NavigationTarget<"cfi"> | undefined => {
  const readingPosition = localStorage.getItem(getReadingPositionKey(bookKey))

  return readingPosition ? { type: "cfi", value: readingPosition } : undefined
}
