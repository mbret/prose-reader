import { Presence } from "@chakra-ui/react"
import { memo } from "react"
import {
  type ReaderViewProps,
  useReaderViewContext,
} from "../context/ReaderViewContext.ts"
import { useReaderContextValue } from "../context/useReaderContext.ts"
import { FloatingTime } from "../navigation/FloatingTime.tsx"
import { BottomBar } from "./BottomBar.tsx"
import { TopBar } from "./TopBar.tsx"

const ANIMATION_NAME_IN_OUT = { _open: "fade-in", _closed: "fade-out" }

export const QuickMenu = memo(
  ({
    onItemClick,
  }: {
    onItemClick: NonNullable<ReaderViewProps["onItemClick"]>
  }) => {
    const {
      quickMenuOpen,
      refitMenuOpen,
      fontSizeMenuOpen,
      enableFloatingTime,
    } = useReaderViewContext()
    const { selectedHighlight } = useReaderContextValue(["selectedHighlight"])
    const isBottomBarOpen = quickMenuOpen && !refitMenuOpen && !fontSizeMenuOpen
    const isFloatingTimeShown =
      (enableFloatingTime || quickMenuOpen) && !isBottomBarOpen

    return (
      <>
        <TopBar
          open={isBottomBarOpen && !selectedHighlight}
          onItemClick={onItemClick}
        />
        <BottomBar open={isBottomBarOpen} onItemClick={onItemClick} />
        <Presence
          present={isFloatingTimeShown}
          animationName={ANIMATION_NAME_IN_OUT}
          animationDuration="slow"
        >
          <FloatingTime />
        </Presence>
      </>
    )
  },
)
