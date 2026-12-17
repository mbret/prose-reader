import { Box, type BoxProps } from "@chakra-ui/react"
import type { ReactNode } from "react"
import { PageContainer } from "./PageContainer"

/**
 * A full-width band of a page, after its shaded intro. The bands alternate,
 * the first one plain, so that a change of color, not a line, marks where one
 * ends. `index` is the band's position after the intro, from 0.
 */
export const PageBand = ({ index, ...props }: BoxProps & { index: number }) => (
  <Box bg={index % 2 === 1 ? "bg.subtle" : undefined} {...props} />
)

/**
 * A band of a page that holds one section, titled by the element `titleId`
 * names.
 */
export const PageSection = ({
  id,
  titleId,
  index,
  children,
}: {
  id?: string
  titleId: string
  index: number
  children: ReactNode
}) => (
  <PageBand as="section" id={id} aria-labelledby={titleId} index={index}>
    <PageContainer py="clamp(3rem, 7vw, 5.5rem)">{children}</PageContainer>
  </PageBand>
)
