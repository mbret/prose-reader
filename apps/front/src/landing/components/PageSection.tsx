import { Box } from "@chakra-ui/react"
import type { ReactNode } from "react"
import { PageContainer } from "./PageContainer"

/**
 * A full-width band of a page, below a line. Shade every other one, so that
 * consecutive sections stand apart.
 */
export const PageSection = ({
  id,
  titleId,
  shaded,
  children,
}: {
  id?: string
  titleId: string
  shaded: boolean
  children: ReactNode
}) => (
  <Box
    as="section"
    id={id}
    aria-labelledby={titleId}
    borderTopWidth="1px"
    borderColor="border.muted"
    bg={shaded ? "bg.subtle" : undefined}
  >
    <PageContainer py="clamp(3rem, 7vw, 5.5rem)">{children}</PageContainer>
  </Box>
)
