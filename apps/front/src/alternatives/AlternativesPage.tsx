import {
  Box,
  Heading,
  List,
  SimpleGrid,
  Table,
  type TableCellProps,
  Text,
} from "@chakra-ui/react"
import type { IconType } from "react-icons"
import { LuMinus, LuPlus } from "react-icons/lu"
import { featureGroupUrl } from "../features/featureGroups"
import { ArrowLink } from "../landing/components/ArrowLink"
import { InlineLink } from "../landing/components/InlineLink"
import { PageIntro } from "../landing/components/PageIntro"
import { PageLayout } from "../landing/components/PageLayout"
import { PageSection } from "../landing/components/PageSection"
import { SectionIntro } from "../landing/components/SectionHeading"
import { links } from "../landing/links"
import { CallToAction } from "../landing/sections/CallToAction"
import { alternatives, comparedOn } from "./alternatives"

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

const LibraryCell = (props: TableCellProps) => (
  <Table.Cell
    as="th"
    scope="row"
    fontWeight="semibold"
    whiteSpace="nowrap"
    {...props}
  />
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
          <LibraryCell>prose</LibraryCell>
          <Table.Cell whiteSpace="nowrap">MIT</Table.Cell>
          <Table.Cell>
            EPUB 3, comics (CBZ, CBR), PDF, plain text, audiobooks, and{" "}
            <InlineLink href={featureGroupUrl("formats")}>your own</InlineLink>
          </Table.Cell>
          <Table.Cell>Active</Table.Cell>
        </Table.Row>
        {alternatives.map(({ id, name, license, formats, status }) => (
          <Table.Row key={id}>
            <LibraryCell>
              <InlineLink href={`#${id}`}>{name}</InlineLink>
            </LibraryCell>
            <Table.Cell whiteSpace="nowrap">{license}</Table.Cell>
            <Table.Cell>{formats}</Table.Cell>
            <Table.Cell>{status}</Table.Cell>
          </Table.Row>
        ))}
      </Table.Body>
    </Table.Root>
  </Table.ScrollArea>
)

const isLastSectionShaded = alternatives.length % 2 === 1

/**
 * How prose compares with the other libraries that render ebooks in a
 * browser.
 */
export const AlternativesPage = () => (
  <PageLayout>
    <PageIntro
      eyebrow="Alternatives"
      title={
        <>
          prose vs epub.js,{" "}
          <Box as="span" whiteSpace="nowrap">
            foliate-js
          </Box>
          , Readium and Colibrio
        </>
      }
      titleId="alternatives-page-title"
      lead="This page compares prose with the other libraries that render ebooks in a browser. For each one, it lists what it does better or worse than prose, not everything it can do."
    >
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
            <InlineLink href={featureGroupUrl("formats")}>
              EPUB, comics, PDF, plain text and audiobooks
            </InlineLink>
            , read{" "}
            <InlineLink href={featureGroupUrl("layout")}>
              page by page or scrolled
            </InlineLink>
            .
          </List.Item>
          <List.Item>
            No server needed: the{" "}
            <InlineLink href={featureGroupUrl("books")}>streamer</InlineLink>{" "}
            serves a book from a service worker in the browser, from your Node
            server, or from a React Native app.
          </List.Item>
          <List.Item>
            Packages for{" "}
            <InlineLink href={featureGroupUrl("platforms")}>
              React and React Native
            </InlineLink>
            .
          </List.Item>
          <List.Item>
            <InlineLink href={featureGroupUrl("extending")}>
              Enhancers
            </InlineLink>{" "}
            for annotations, search, gestures,{" "}
            <InlineLink href={featureGroupUrl("audio")}>read aloud</InlineLink>{" "}
            and{" "}
            <InlineLink href={featureGroupUrl("navigation")}>
              KOReader progress sync
            </InlineLink>
            .
          </List.Item>
        </List.Root>
      </Box>
    </PageIntro>
    {alternatives.map(({ id, name, introduction, pros, cons }, index) => (
      <PageSection
        key={id}
        id={id}
        titleId={`${id}-title`}
        shaded={index % 2 === 1}
      >
        <SectionIntro title={name} titleId={`${id}-title`}>
          {introduction}
        </SectionIntro>
        <SimpleGrid columns={{ base: 1, md: 2 }} gap="8" mt="8">
          <TradeOffList title="Pros" icon={LuPlus} items={pros} />
          <TradeOffList title="Cons" icon={LuMinus} items={cons} />
        </SimpleGrid>
      </PageSection>
    ))}
    <PageSection titleId="which-one-title" shaded={isLastSectionShaded}>
      <SectionIntro title="Which one to choose" titleId="which-one-title" />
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
    </PageSection>
    <Box borderTopWidth="1px" borderColor="border.muted">
      <CallToAction />
    </Box>
  </PageLayout>
)
