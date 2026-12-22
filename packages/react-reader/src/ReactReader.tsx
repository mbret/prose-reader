import {
  Box,
  type BoxProps,
  Presence,
  useControllableState,
} from "@chakra-ui/react"
import {
  type ComponentProps,
  memo,
  type ReactNode,
  useCallback,
  useMemo,
  useState,
} from "react"
import { AnnotateControls } from "./annotations/AnnotateControls.tsx"
import { AnnotationDrawer } from "./annotations/AnnotationDrawer.tsx"
import { AnnotationsDialog } from "./annotations/AnnotationsDialog.tsx"
import { PageBookmarks } from "./annotations/bookmarks/PageBookmarks.tsx"
import { usePreventInteractionOnSelection } from "./annotations/usePreventInteractionOnSelection.ts"
import { Spine } from "./common/Spine.tsx"
import { Toaster } from "./components/ui/toaster.tsx"
import {
  type ReaderDialog,
  ReaderViewContext,
  type ReaderViewContextType,
  type ReaderViewProps,
  useReaderViewContext,
} from "./context/ReaderViewContext.ts"
import { FontSizeControlsDialog } from "./fonts/FontSizeControlsDialog.tsx"
import { GalleryDialog } from "./gallery/GalleryDialog.tsx"
import { HelpDialog } from "./help/HelpDialog.tsx"
import { LayoutDialog } from "./layout/LayoutDialog.tsx"
import { FloatingTime } from "./navigation/FloatingTime.tsx"
import { PageHeadersAndFooters } from "./navigation/pageHeaderAndFooter/PageHeadersAndFooters.tsx"
import { SpreadRotationHint } from "./navigation/SpreadRotationHint.tsx"
import { useInterceptExternalLinks } from "./navigation/useInterceptExternalLinks.ts"
import { useNotifications } from "./notifications/useNotifications.ts"
import { QuickMenu } from "./quickmenu/QuickMenu.tsx"
import { useQuickMenuToggleGesture } from "./quickmenu/useQuickMenuToggleGesture.ts"
import { ReaderElement } from "./ReaderElement.tsx"
import { RefitDialog } from "./refit/RefitDialog.tsx"
import { SearchDialog } from "./search/SearchDialog.tsx"
import { ThemeDialog } from "./theme/ThemeDialog.tsx"
import { TableOfContentsDialog } from "./toc/TableOfContentsDialog.tsx"
import { ZoomControls } from "./zoom/ZoomControls.tsx"

const ANIMATION_NAME_IN_OUT = { _open: "fade-in", _closed: "fade-out" }

const Effects = memo(() => {
  useInterceptExternalLinks()
  useNotifications()
  useQuickMenuToggleGesture()
  usePreventInteractionOnSelection()

  return null
})

const InnerReactReader = memo(
  ({
    children,
    ...rest
  }: {
    children: React.ReactNode
  } & BoxProps) => {
    const {
      enableFloatingTime,
      onItemClick,
      quickMenuOpen,
      onQuickMenuOpenChange,
      openedDialog,
      onOpenedDialogChange,
    } = useReaderViewContext()

    const onNavigate = useCallback(() => {
      onOpenedDialogChange(undefined)
      onQuickMenuOpenChange(false)
    }, [onOpenedDialogChange, onQuickMenuOpenChange])

    const openDialogOfItemAndReportItem: NonNullable<typeof onItemClick> =
      useCallback(
        (item) => {
          if (item !== "more" && item !== "back") {
            onOpenedDialogChange(item)
          }
          onItemClick?.(item)
        },
        [onOpenedDialogChange, onItemClick],
      )

    const closeDialogOnDismiss = useCallback(
      (open: boolean) => {
        if (!open) onOpenedDialogChange(undefined)
      },
      [onOpenedDialogChange],
    )

    return (
      <>
        <Effects />
        <Box
          position="absolute"
          top={0}
          left={0}
          height="100%"
          width="100%"
          overflow="hidden"
          data-prose-react-reader
          {...rest}
        >
          {children}
          <Spine>
            <PageBookmarks />
          </Spine>
          <PageHeadersAndFooters />
          <SpreadRotationHint />
          <GalleryDialog
            open={openedDialog === "gallery"}
            setOpen={closeDialogOnDismiss}
          />
          <RefitDialog
            open={openedDialog === "refit"}
            setOpen={closeDialogOnDismiss}
          />
          <LayoutDialog
            open={openedDialog === "layout"}
            setOpen={closeDialogOnDismiss}
          />
          <ThemeDialog
            open={openedDialog === "theme"}
            setOpen={closeDialogOnDismiss}
          />
          <QuickMenu onItemClick={openDialogOfItemAndReportItem} />
          <ZoomControls />
          <AnnotateControls />
          <AnnotationDrawer />
          <FontSizeControlsDialog
            open={openedDialog === "fontSize"}
            setOpen={closeDialogOnDismiss}
          />
          <HelpDialog
            open={openedDialog === "help"}
            setOpen={closeDialogOnDismiss}
          />
          <TableOfContentsDialog
            open={openedDialog === "toc"}
            setOpen={closeDialogOnDismiss}
            onNavigate={onNavigate}
          />
          <SearchDialog
            open={openedDialog === "search"}
            setOpen={closeDialogOnDismiss}
            onNavigate={onNavigate}
          />
          <AnnotationsDialog
            openWith={
              openedDialog === "annotations" || openedDialog === "bookmarks"
                ? openedDialog
                : undefined
            }
            setOpen={closeDialogOnDismiss}
            onNavigate={onNavigate}
          />
          <Presence
            present={enableFloatingTime && !quickMenuOpen}
            animationName={ANIMATION_NAME_IN_OUT}
            animationDuration="slow"
          >
            <FloatingTime />
          </Presence>
          <Toaster />
        </Box>
      </>
    )
  },
)

export type ReactReaderProps = ReaderViewProps & {
  /**
   * Renders after the element of the reader. Position it absolutely to show
   * it over the book.
   */
  children?: ReactNode
  slots?: {
    container?: {
      props?: Omit<ComponentProps<typeof InnerReactReader>, "children">
    }
  }
}

/**
 * Shows the reader of the `ReactReaderProvider` above, with react-reader's
 * menus. Hiding it, in an `<Activity>` for example, keeps the reader.
 */
export const ReactReader = memo(function ReactReader({
  children,
  slots,
  enableFloatingTime,
  enableFloatingProgress = true,
  enablePageHeaderAndFooter = true,
  onItemClick,
  quickMenuOpen,
  onQuickMenuOpenChange,
}: ReactReaderProps) {
  const [isQuickMenuOpen, setIsQuickMenuOpen] = useControllableState({
    value: quickMenuOpen,
    defaultValue: false,
    onChange: onQuickMenuOpenChange,
  })
  const [openedDialog, setOpenedDialog] = useState<ReaderDialog>()
  const readerView = useMemo(
    (): ReaderViewContextType => ({
      enableFloatingTime,
      enableFloatingProgress,
      enablePageHeaderAndFooter,
      onItemClick,
      quickMenuOpen: isQuickMenuOpen,
      onQuickMenuOpenChange: setIsQuickMenuOpen,
      openedDialog,
      onOpenedDialogChange: setOpenedDialog,
    }),
    [
      enableFloatingTime,
      enableFloatingProgress,
      enablePageHeaderAndFooter,
      onItemClick,
      isQuickMenuOpen,
      setIsQuickMenuOpen,
      openedDialog,
    ],
  )
  const { container: { props: containerProps = {} } = {} } = slots ?? {}

  return (
    <ReaderViewContext.Provider value={readerView}>
      <InnerReactReader {...containerProps}>
        <ReaderElement />
        {children}
      </InnerReactReader>
    </ReaderViewContext.Provider>
  )
})
