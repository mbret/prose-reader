import {
  Box,
  Flex,
  Heading,
  Link,
  SimpleGrid,
  Text,
  VisuallyHidden,
} from "@chakra-ui/react"
import { ArrowLink } from "../landing/components/ArrowLink"
import { PageContainer } from "../landing/components/PageContainer"
import { PageLayout } from "../landing/components/PageLayout"
import {
  Eyebrow,
  PageLead,
  PageTitle,
  SectionIntro,
} from "../landing/components/SectionHeading"
import { CallToAction } from "../landing/sections/CallToAction"
import { featureGroups } from "./featureGroups"

const FeatureGroupsNav = () => (
  <Flex as="nav" aria-label="Feature groups" wrap="wrap" gap="2" mt="8">
    {featureGroups.map(({ id, eyebrow }) => (
      <Link
        key={id}
        href={`#${id}`}
        display="inline-flex"
        alignItems="center"
        h="11"
        px="4"
        rounded="full"
        borderWidth="1px"
        borderColor="border.emphasized"
        bg="bg"
        color="fg"
        fontSize="sm"
        fontWeight="medium"
        _hover={{
          borderColor: "brand.emphasized",
          color: "brand.fg",
          textDecoration: "none",
        }}
      >
        {eyebrow}
      </Link>
    ))}
  </Flex>
)

/**
 * Every feature of prose, grouped, each with a link to its guide in the docs.
 */
export const FeaturesPage = () => (
  <PageLayout>
    <PageContainer
      as="section"
      aria-labelledby="features-page-title"
      pt="clamp(1.5rem, 4vw, 3.5rem)"
      pb="clamp(2.5rem, 6vw, 4.5rem)"
    >
      <Eyebrow>Features</Eyebrow>
      <PageTitle id="features-page-title" mt="4" maxW="880px">
        Everything prose does to build an EPUB, comic or PDF reader
      </PageTitle>
      <PageLead mt="6" maxW="640px">
        The engine renders, paginates and navigates the book. Its enhancers add
        what a reading app needs on top: gestures, annotations, search, read
        aloud and more. Each feature below links to the guide that shows how to
        use it.
      </PageLead>
      <FeatureGroupsNav />
    </PageContainer>
    {featureGroups.map(({ id, eyebrow, title, description, features }) => (
      <Box
        as="section"
        key={id}
        id={id}
        aria-labelledby={`${id}-title`}
        borderTopWidth="1px"
        borderColor="border.muted"
        _odd={{ bg: "bg.subtle" }}
      >
        <PageContainer py="clamp(3rem, 7vw, 5.5rem)">
          <SectionIntro eyebrow={eyebrow} title={title} titleId={`${id}-title`}>
            {description}
          </SectionIntro>
          <SimpleGrid columns={{ base: 1, md: 2, lg: 3 }} gap="5" mt="10">
            {features.map((feature) => (
              <Flex
                as="article"
                key={feature.title}
                direction="column"
                gap="2.5"
                p={{ base: "5", md: "6" }}
                borderWidth="1px"
                borderColor="border"
                rounded="2xl"
                bg="bg"
              >
                <Heading as="h3" fontFamily="body" fontSize="lg">
                  {feature.title}
                </Heading>
                <Text color="fg.muted" fontSize="15px" lineHeight="1.55">
                  {feature.description}
                </Text>
                <ArrowLink href={feature.guideUrl} mt="auto">
                  Read the guide
                  <VisuallyHidden>: {feature.title}</VisuallyHidden>
                </ArrowLink>
              </Flex>
            ))}
          </SimpleGrid>
        </PageContainer>
      </Box>
    ))}
    <Box borderTopWidth="1px" borderColor="border.muted">
      <CallToAction />
    </Box>
  </PageLayout>
)
