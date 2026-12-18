import { Box, Presence, Text } from "@chakra-ui/react"
import { useReaderViewContext } from "../context/ReaderViewContext.ts"
import { usePagination } from "../pagination/usePagination.ts"
import { getDisplayableBookProgress } from "./getDisplayableBookProgress.ts"

const ANIMATION_NAME_IN_OUT = { _open: "fade-in", _closed: "fade-out" }

export const FloatingProgress = () => {
  const { enableFloatingProgress, quickMenuOpen } = useReaderViewContext()
  const pagination = usePagination()
  const displayableProgress = getDisplayableBookProgress(
    pagination?.percentageEstimateOfBook ?? 0,
  )

  if (
    pagination?.percentageEstimateOfBook === undefined ||
    !enableFloatingProgress
  )
    return null

  return (
    <Presence
      present={!quickMenuOpen}
      animationName={ANIMATION_NAME_IN_OUT}
      animationDuration="moderate"
    >
      <Box
        position="absolute"
        right="env(safe-area-inset-right)"
        bottom="env(safe-area-inset-bottom)"
        p={2}
        WebkitTextStroke="2px black"
        paintOrder="stroke fill"
        pointerEvents="none"
        letterSpacing={1}
        color="white"
      >
        <Text fontSize="sm">{displayableProgress} %</Text>
      </Box>
    </Presence>
  )
}
