import { memo } from "react"
import {
  isSettingsDialog,
  type ReaderViewProps,
  useReaderViewContext,
} from "../context/ReaderViewContext.ts"
import { useReaderContextValue } from "../context/useReaderContext.ts"
import { BottomBar } from "./BottomBar.tsx"
import { TopBar } from "./TopBar.tsx"

export const QuickMenu = memo(
  ({
    onItemClick,
  }: {
    onItemClick: NonNullable<ReaderViewProps["onItemClick"]>
  }) => {
    const { quickMenuOpen, openedDialog } = useReaderViewContext()
    const { selectedHighlight } = useReaderContextValue(["selectedHighlight"])
    const areBarsShown = quickMenuOpen && !isSettingsDialog(openedDialog)

    return (
      <>
        <TopBar
          open={areBarsShown && !selectedHighlight}
          onItemClick={onItemClick}
        />
        <BottomBar open={areBarsShown} onItemClick={onItemClick} />
      </>
    )
  },
)
