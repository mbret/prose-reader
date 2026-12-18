import {
  ReactReader,
  ReactReaderProvider,
  useReader,
} from "@prose-reader/react-reader"
import "@prose-reader/react-reader/index.css"
import { type ComponentProps, memo, useCallback, useEffect } from "react"
import { useParams, useSearchParams } from "react-router"
import { signal, useSignalState, useSignalValue } from "reactjrx"
import { DEMO_BASE_PATH } from "../../constants"
import { useDocumentTitle } from "../useDocumentTitle"
import { useServiceWorkerReady } from "../useServiceWorkerReady"
import { restoreAnnotations, usePersistAnnotations } from "./annotations"
import { BookError } from "./BookError"
import { BookLoading } from "./BookLoading"
import { isMenuOpenSignal, MenuDialog } from "./navigation/MenuDialog"
import { useBookBoundariesReachedToast } from "./navigation/useBookBoundariesReachedToast"
import { useBookSettings } from "./settings/useBookSettings"
import { useReactReaderSettingsProps } from "./settings/useReactReaderSettingsProps"
import { useSettings } from "./settings/useSettings"
import { useUpdateReaderSettings } from "./settings/useUpdateReaderSettings"
import { isQuickMenuOpenSignal, useResetStateOnUnMount } from "./states"
import { isClientStreamedBook } from "./streaming"
import { useCreateReader } from "./useCreateReader"
import { useManifest } from "./useManifest"
import { usePersistReadingPosition } from "./usePersistReadingPosition"

/**
 * Leaves the reader for the demo's page. When the reader was opened from it,
 * in this tab, the browser goes back in its history, so the page comes back
 * as the visitor left it, scrolled to the book they picked. A reader opened
 * from anywhere else, such as a shared link, opens the demo's page.
 */
const goBackToDemoPage = () => {
  const referrer = document.referrer ? new URL(document.referrer) : undefined
  const wasOpenedFromDemoPage =
    referrer?.origin === window.location.origin &&
    referrer.pathname === DEMO_BASE_PATH

  if (wasOpenedFromDemoPage && window.history.length > 1) {
    window.history.back()
  } else {
    window.location.assign(DEMO_BASE_PATH)
  }
}

const ReaderScreenView = memo(function ReaderScreenView({
  bookKey,
  hasManifestError,
  isClientStreamed,
}: {
  bookKey: string
  hasManifestError: boolean
  isClientStreamed: boolean
}) {
  const reader = useReader()
  const serviceWorkerReady = useServiceWorkerReady()
  const waitingForServiceWorker = !isClientStreamed && !serviceWorkerReady
  const [localSettings, setLocalSettings] = useSettings()
  const isQuickMenuOpen = useSignalValue(isQuickMenuOpenSignal)

  useUpdateReaderSettings({ localSettings })
  usePersistReadingPosition(bookKey)
  useBookBoundariesReachedToast()

  useEffect(
    function exposeReaderForDebugging() {
      window.reader = reader

      return function hideReaderFromConsole() {
        window.reader = undefined
      }
    },
    [reader],
  )

  const onItemClick = useCallback(
    (
      item: Parameters<
        NonNullable<ComponentProps<typeof ReactReader>["onItemClick"]>
      >[0],
    ) => {
      if (item === "more") {
        isMenuOpenSignal.next(true)
      }
      if (item === "back") {
        goBackToDemoPage()
      }
    },
    [],
  )

  return (
    <ReactReader
      onItemClick={onItemClick}
      quickMenuOpen={isQuickMenuOpen}
      onQuickMenuOpenChange={isQuickMenuOpenSignal.update}
      slots={{
        container: {
          props: {
            height: "100%",
            width: "100%",
            position: "relative",
          },
        },
      }}
    >
      {hasManifestError && <BookError bookKey={bookKey} />}
      {!reader && !hasManifestError && (
        <BookLoading waitingForServiceWorker={waitingForServiceWorker} />
      )}
      <MenuDialog
        localSettings={localSettings}
        setLocalSettings={setLocalSettings}
      />
    </ReactReader>
  )
})

export const ReaderScreen = memo(() => {
  const { url: bookKey = `` } = useParams<`url`>()
  const [searchParams] = useSearchParams()
  const isClientStreamed = isClientStreamedBook(bookKey, searchParams)
  const { data: manifest, error: manifestError } = useManifest(
    bookKey,
    isClientStreamed,
  )
  const [annotations, annotationsSignal] = useSignalState(() =>
    signal({
      default: restoreAnnotations(bookKey),
    }),
  )
  const [_, __, bookSettingsSignal] = useBookSettings(bookKey)
  const createReader = useCreateReader(manifest, bookKey, isClientStreamed)
  const reactReaderSettingsProps =
    useReactReaderSettingsProps(bookSettingsSignal)

  useDocumentTitle(manifest?.title ?? `Reader - prose reader demo`)
  useResetStateOnUnMount()
  usePersistAnnotations(annotationsSignal, bookKey)

  return (
    <ReactReaderProvider
      createReader={createReader}
      {...reactReaderSettingsProps}
      annotations={annotations}
      onAnnotationCreate={(annotation) => {
        annotationsSignal.update([
          ...annotations,
          { ...annotation, id: crypto.randomUUID() },
        ])
      }}
      onAnnotationUpdate={(annotation) => {
        annotationsSignal.update((state) =>
          state.map((a) =>
            a.id === annotation.id ? { ...a, ...annotation } : a,
          ),
        )
      }}
      onAnnotationDelete={(id) => {
        annotationsSignal.update((state) => state.filter((a) => a.id !== id))
      }}
    >
      <ReaderScreenView
        bookKey={bookKey}
        hasManifestError={!!manifestError}
        isClientStreamed={isClientStreamed}
      />
    </ReactReaderProvider>
  )
})
