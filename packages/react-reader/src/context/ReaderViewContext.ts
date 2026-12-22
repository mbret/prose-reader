import {
  createContext,
  type Dispatch,
  type SetStateAction,
  useContext,
} from "react"

export type ReaderViewProps = {
  enableFloatingTime?: boolean
  /**
   * Shows the progress in the book in a corner, while no page of the view has
   * a header or a footer. `true` by default.
   */
  enableFloatingProgress?: boolean
  /**
   * Frames each page of reflowable text with a header and a footer in its
   * margins: the chapter title above the text, and the pages left in the
   * chapter and the progress in the book below it. A page needs top and
   * bottom margins (`pageMarginTop` and `pageMarginBottom`) of 32 pixels or
   * more to hold them, past the part under a notch or the system bars. `true`
   * by default.
   */
  enablePageHeaderAndFooter?: boolean
  onItemClick?: (
    item:
      | "annotations"
      | "search"
      | "help"
      | "toc"
      | "bookmarks"
      | "more"
      | "back"
      | "gallery"
      | "layout"
      | "theme",
  ) => void
  /**
   * The quick menu's open state. While it is `undefined`, react-reader keeps
   * its own.
   */
  quickMenuOpen?: boolean
  /** Called with the quick menu's open state each time it changes. */
  onQuickMenuOpenChange?: (open: boolean) => void
}

type QuickMenuItem = Parameters<NonNullable<ReaderViewProps["onItemClick"]>>[0]

export type ReaderDialog =
  Exclude<QuickMenuItem, "more" | "back"> | "fontSize" | "refit"

/**
 * The quick menu hides its bars while one of these is open, so that the page
 * shows what the user changes.
 */
const SETTINGS_DIALOGS: readonly (ReaderDialog | undefined)[] = [
  "fontSize",
  "refit",
  "layout",
  "theme",
]

export const isSettingsDialog = (dialog: ReaderDialog | undefined) =>
  SETTINGS_DIALOGS.includes(dialog)

export type ReaderViewContextType = {
  enableFloatingTime: boolean | undefined
  enableFloatingProgress: boolean
  enablePageHeaderAndFooter: boolean
  onItemClick: ReaderViewProps["onItemClick"]
  quickMenuOpen: boolean
  onQuickMenuOpenChange: Dispatch<SetStateAction<boolean>>
  openedDialog: ReaderDialog | undefined
  onOpenedDialogChange: (dialog: ReaderDialog | undefined) => void
}

export const ReaderViewContext = createContext<
  ReaderViewContextType | undefined
>(undefined)

export const useReaderViewContext = () => {
  const readerView = useContext(ReaderViewContext)

  if (!readerView) {
    throw new Error(`react-reader's menus render inside ReactReader`)
  }

  return readerView
}
