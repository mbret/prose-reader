import { Box } from "@chakra-ui/react"
import type { ReactNode } from "react"
import { PageContainer } from "./PageContainer"
import { Eyebrow, PageLead, PageTitle } from "./SectionHeading"

/**
 * The first section of a page other than the landing page, on a shaded band:
 * its eyebrow, its h1 and the paragraph under it, then `children`.
 */
export const PageIntro = ({
  eyebrow,
  title,
  titleId,
  lead,
  children,
}: {
  eyebrow: string
  title: ReactNode
  titleId: string
  lead: ReactNode
  children?: ReactNode
}) => (
  <Box as="section" aria-labelledby={titleId} bg="bg.subtle">
    <PageContainer
      pt="clamp(2.5rem, 6vw, 4.5rem)"
      pb="clamp(2.5rem, 6vw, 4.5rem)"
    >
      <Eyebrow>{eyebrow}</Eyebrow>
      <PageTitle id={titleId} mt="4" maxW="880px">
        {title}
      </PageTitle>
      <PageLead mt="6" maxW="640px">
        {lead}
      </PageLead>
      {children}
    </PageContainer>
  </Box>
)
