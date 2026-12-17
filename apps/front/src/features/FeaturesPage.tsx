import { Box, Flex, Link, SimpleGrid } from "@chakra-ui/react"
import { FeatureCard } from "../landing/components/FeatureCard"
import { PageIntro } from "../landing/components/PageIntro"
import { PageLayout } from "../landing/components/PageLayout"
import { PageSection } from "../landing/components/PageSection"
import { SectionIntro } from "../landing/components/SectionHeading"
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
    <PageIntro
      eyebrow="Features"
      title="Everything prose does to build an EPUB, comic or PDF reader"
      titleId="features-page-title"
      lead="The engine renders, paginates and navigates the book. Its enhancers add what a reading app needs on top: gestures, annotations, search, read aloud and more. Each feature below links to the guide that shows how to use it."
    >
      <FeatureGroupsNav />
    </PageIntro>
    {featureGroups.map(
      ({ id, eyebrow, title, description, features }, index) => (
        <PageSection
          key={id}
          id={id}
          titleId={`${id}-title`}
          shaded={index % 2 === 1}
        >
          <SectionIntro eyebrow={eyebrow} title={title} titleId={`${id}-title`}>
            {description}
          </SectionIntro>
          <SimpleGrid columns={{ base: 1, md: 2, lg: 3 }} gap="5" mt="10">
            {features.map((feature) => (
              <FeatureCard
                key={feature.title}
                title={feature.title}
                description={feature.description}
                href={feature.guideUrl}
                linkTopic={feature.title}
              />
            ))}
          </SimpleGrid>
        </PageSection>
      ),
    )}
    <Box borderTopWidth="1px" borderColor="border.muted">
      <CallToAction />
    </Box>
  </PageLayout>
)
