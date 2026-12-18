import { Box } from "@chakra-ui/react"
import { memo } from "react"
import { TimeIndicator } from "../quickmenu/TimeIndicator.tsx"

export const FloatingTime = memo(() => {
  return (
    <Box
      position="absolute"
      left="env(safe-area-inset-left)"
      bottom="env(safe-area-inset-bottom)"
      p={2}
      color="white"
      WebkitTextStroke="2px black"
      paintOrder="stroke fill"
      pointerEvents="none"
      letterSpacing={1}
    >
      <TimeIndicator />
    </Box>
  )
})
