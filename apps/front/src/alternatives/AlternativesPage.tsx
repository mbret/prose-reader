import { Box, Heading, List, SimpleGrid, Table, Text } from "@chakra-ui/react"
import type { IconType } from "react-icons"
import { LuMinus, LuPlus } from "react-icons/lu"
import { ArrowLink } from "../landing/components/ArrowLink"
import { InlineLink } from "../landing/components/InlineLink"
import { PageContainer } from "../landing/components/PageContainer"
import { PageLayout } from "../landing/components/PageLayout"
import {
  Eyebrow,
  PageLead,
  PageTitle,
  SectionTitle,
} from "../landing/components/SectionHeading"
import { links } from "../landing/links"
import { CallToAction } from "../landing/sections/CallToAction"
import { alternatives, comparedOn } from "./alternatives"

const featuresUrl = (groupId: string) => `${links.features}#${groupId}`

const choices: { library: string; when: string }[] = [
  {
    library: "prose",
    when: "to read EPUB, comics and PDF with one engine, entirely in the browser if you want, under the MIT license.",
  },
  {
    library: "foliate-js",
    when: "to read Kindle formats (MOBI, AZW3) or FB2, if an unstable API is acceptable.",
  },
  {
    library: "Readium Web",
    when: "if your apps already use Readium's Android or iOS toolkits, and you can run its Go server.",
  },
  {
    library: "Colibrio",
    when: "for a commercial SDK with native kits for Android and iOS.",
  },
  {
    library: "epub.js",
    when: "only for a project that already uses it.",
  },
]

const sectionPaddingY = "clamp(3rem, 7vw, 5.5rem)"

const TradeOffList = ({
  title,
  icon: Icon,
  items,
}: {
  title: string
  icon: IconType
  items: string[]
}) => (
  <Box>
    <Heading as="h3" fontFamily="body" fontSize="md">
      {title}
    </Heading>
    <List.Root variant="plain" gap="2.5" mt="3">
      {items.map((item) => (
        <List.Item key={item} alignItems="flex-start" color="fg.muted">
          <List.Indicator asChild color="brand.fg" mt="1">
            <Icon aria-hidden />
          </List.Indicator>
          {item}
        </List.Item>
      ))}
    </List.Root>
  </Box>
)

const ComparisonTable = () => (
  <Table.ScrollArea
    mt="10"
    borderWidth="1px"
    borderColor="border"
    rounded="2xl"
    bg="bg"
  >
    <Table.Root minW="760px" size="lg" whiteSpace="normal">
      <Table.Caption srOnly>
        prose and the other ebook reader libraries for the browser
      </Table.Caption>
      <Table.Header>
        <Table.Row bg="bg.subtle">
          <Table.ColumnHeader>Library</Table.ColumnHeader>
          <Table.ColumnHeader>License</Table.ColumnHeader>
          <Table.ColumnHeader>Formats</Table.ColumnHeader>
          <Table.ColumnHeader>Status</Table.ColumnHeader>
        </Table.Row>
      </Table.Header>
      <Table.Body>
        <Table.Row bg="brand.50">
          <Table.Cell
            as="th"
            scope="row"
            fontWeight="semibold"
            whiteSpace="nowrap"
          >
            prose
          </Table.Cell>
          <Table.Cell whiteSpace="nowrap">MIT</Table.Cell>
          <Table.Cell>
            EPUB 3, comics (CBZ, CBR), PDF, plain text, audiobooks, and{" "}
            <InlineLink href={featuresUrl("formats")}>your own</InlineLink>
          </Table.Cell>
          <Table.Cell>Active</Table.Cell>
        </Table.Row>
        {alternatives.map(({ id, name, license, formats, status }) => (
          <Table.Row key={id}>
            <Table.Cell
              as="th"
              scope="row"
              fontWeight="semibold"
              whiteSpace="nowrap"
            >
              <InlineLink href={`#${id}`}>{name}</InlineLink>
            </Table.Cell>
            <Table.Cell whiteSpace="nowrap">{license}</Table.Cell>
            <Table.Cell>{formats}</Table.Cell>
            <Table.Cell>{status}</Table.Cell>
          </Table.Row>
        ))}
      </Table.Body>
    </Table.Root>
  </Table.ScrollArea>
)

/**
 * How prose compares with the other libraries that render ebooks in a
 * browser.
 */
export const AlternativesPage = () => (
  <PageLayout>
    <PageContainer
      as="section"
      aria-labelledby="alternatives-page-title"
      pt="clamp(1.5rem, 4vw, 3.5rem)"
      pb={sectionPaddingY}
    >
      <Eyebrow>Alternatives</Eyebrow>
      <PageTitle id="alternatives-page-title" mt="4" maxW="880px">
        prose vs epub.js,{" "}
        <Box as="span" whiteSpace="nowrap">
          foliate-js
        </Box>
        , Readium and Colibrio
      </PageTitle>
      <PageLead mt="6" maxW="640px">
        This page compares prose with the other libraries that render ebooks in
        a browser. For each one, it lists what it does better or worse than
        prose, not everything it can do.
      </PageLead>
      <Text mt="4" maxW="640px" color="fg.subtle" fontSize="sm">
        The facts come from each project's README, website and npm releases, as
        of {comparedOn}. If you are a library author who wants to be showcased
        here, please <InlineLink href={links.contact}>contact us</InlineLink>.
      </Text>
      <ComparisonTable />
      <Box mt="10" maxW="760px">
        <Heading as="h2" fontFamily="body" fontSize="xl">
          What prose offers
        </Heading>
        <List.Root gap="2.5" mt="4" ps="5" color="fg.muted" lineHeight="1.6">
          <List.Item>
            One engine for{" "}
            <InlineLink href={featuresUrl("formats")}>
              EPUB, comics, PDF, plain text and audiobooks
            </InlineLink>
            , read{" "}
            <InlineLink href={featuresUrl("layout")}>
              page by page or scrolled
            </InlineLink>
            .
          </List.Item>
          <List.Item>
            No server needed: the{" "}
            <InlineLink href={featuresUrl("books")}>streamer</InlineLink> serves
            a book from a service worker in the browser, from your Node server,
            or from a React Native app.
          </List.Item>
          <List.Item>
            Packages for{" "}
            <InlineLink href={featuresUrl("platforms")}>
              React and React Native
            </InlineLink>
            .
          </List.Item>
          <List.Item>
            <InlineLink href={featuresUrl("extending")}>Enhancers</InlineLink>{" "}
            for annotations, search, gestures, read aloud and KOReader progress
            sync.
          </List.Item>
        </List.Root>
      </Box>
    </PageContainer>
    {alternatives.map(({ id, name, introduction, pros, cons }) => (
      <Box
        as="section"
        key={id}
        id={id}
        aria-labelledby={`${id}-title`}
        borderTopWidth="1px"
        borderColor="border.muted"
        _odd={{ bg: "bg.subtle" }}
      >
        <PageContainer py={sectionPaddingY}>
          <SectionTitle id={`${id}-title`}>{name}</SectionTitle>
          <Text
            mt="4"
            maxW="640px"
            color="fg.muted"
            fontSize="lg"
            lineHeight="1.6"
            textWrap="pretty"
          >
            {introduction}
          </Text>
          <SimpleGrid columns={{ base: 1, md: 2 }} gap="8" mt="8">
            <TradeOffList title="Pros" icon={LuPlus} items={pros} />
            <TradeOffList title="Cons" icon={LuMinus} items={cons} />
          </SimpleGrid>
        </PageContainer>
      </Box>
    ))}
    <Box
      as="section"
      aria-labelledby="which-one-title"
      borderTopWidth="1px"
      borderColor="border.muted"
    >
      <PageContainer py={sectionPaddingY}>
        <SectionTitle id="which-one-title">Which one to choose</SectionTitle>
        <List.Root
          gap="3"
          mt="6"
          ps="5"
          maxW="760px"
          color="fg.muted"
          fontSize="lg"
          lineHeight="1.6"
        >
          {choices.map(({ library, when }) => (
            <List.Item key={library}>
              <Box as="strong" color="fg">
                {library}
              </Box>{" "}
              {when}
            </List.Item>
          ))}
        </List.Root>
        <ArrowLink href={links.features} mt="4">
          See every feature of prose
        </ArrowLink>
      </PageContainer>
    </Box>
    <Box borderTopWidth="1px" borderColor="border.muted">
      <CallToAction />
    </Box>
  </PageLayout>
)
