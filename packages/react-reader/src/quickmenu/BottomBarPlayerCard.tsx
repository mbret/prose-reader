import { HStack } from "@chakra-ui/react"
import type { ReactNode } from "react"

/**
 * A row of the bottom bar for the controls of a player: a card in the middle
 * of the bar, as wide as the bar on a narrow screen.
 */
export const BottomBarPlayerCard = ({ children }: { children: ReactNode }) => (
  <HStack px={4} justifyContent="center" width="100%">
    <HStack
      width="100%"
      maxW={400}
      gap={3}
      borderRadius="md"
      bg="bg.muted"
      px={3}
      py={2}
    >
      {children}
    </HStack>
  </HStack>
)
