import { Button, Flex } from "@chakra-ui/react"
import { BOOK_SHELF_PATH } from "../constants"
import { ArrowLink } from "../landing/components/ArrowLink"
import { PageContainer } from "../landing/components/PageContainer"
import { PageLayout } from "../landing/components/PageLayout"
import {
  Eyebrow,
  PageLead,
  PageTitle,
} from "../landing/components/SectionHeading"
import { links } from "../landing/links"

/**
 * What the website answers, with a 404 status, for a path it has no page for.
 */
export const NotFound = () => (
  <PageLayout>
    <PageContainer py="clamp(4rem, 12vw, 8rem)">
      <Eyebrow>404</Eyebrow>
      <PageTitle mt="4">Page not found</PageTitle>
      <PageLead mt="6">
        There is no page at this address. It may have moved, or the link that
        brought you here may be wrong.
      </PageLead>
      <Flex wrap="wrap" align="center" columnGap="8" rowGap="4" mt="8">
        <Button asChild size="xl" rounded="xl" fontWeight="semibold">
          <a href="/">Go to the home page</a>
        </Button>
        <ArrowLink href={links.docs}>Read the docs</ArrowLink>
        <ArrowLink href={BOOK_SHELF_PATH}>Try the demo</ArrowLink>
      </Flex>
    </PageContainer>
  </PageLayout>
)
