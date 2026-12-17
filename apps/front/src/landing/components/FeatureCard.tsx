import { Flex, Heading, Text, VisuallyHidden } from "@chakra-ui/react"
import type { ReactNode } from "react"
import { ArrowLink } from "./ArrowLink"

export const FeatureCard = ({
  icon,
  title,
  description,
  href,
  linkTopic,
}: {
  icon?: ReactNode
  title: string
  description: string
  href: string
  /**
   * Ends the card's "Learn more" for screen readers and search engines, which
   * would otherwise read the same text for every card.
   */
  linkTopic: string
}) => (
  <Flex
    as="article"
    direction="column"
    gap="2.5"
    p={{ base: "5", md: "6" }}
    borderWidth="1px"
    borderColor="border"
    rounded="2xl"
    bg="bg"
  >
    {icon}
    <Heading
      as="h3"
      mt={icon === undefined ? undefined : "1.5"}
      fontFamily="body"
      fontSize="lg"
    >
      {title}
    </Heading>
    <Text color="fg.muted" fontSize="15px" lineHeight="1.55">
      {description}
    </Text>
    <ArrowLink href={href} mt="auto">
      Learn more<VisuallyHidden> about {linkTopic}</VisuallyHidden>
    </ArrowLink>
  </Flex>
)
