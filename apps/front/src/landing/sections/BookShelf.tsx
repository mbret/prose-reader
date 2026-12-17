import { Box, Flex, Grid, Heading, Stack, Text } from "@chakra-ui/react"
import { BOOK_SHELF_SECTION_ID, DEMO_BASE_PATH } from "../../constants"
import { BookCard } from "../bookShelf/BookCard"
import { OpenOwnBookButton } from "../bookShelf/OpenOwnBookButton"
import { SHELVES } from "../bookShelf/shelfBooks"
import { ArrowLink } from "../components/ArrowLink"
import { InlineLink } from "../components/InlineLink"
import { PageContainer } from "../components/PageContainer"
import { SectionIntro } from "../components/SectionHeading"
import { links } from "../links"

/**
 * The demo's front door: sample books with their covers, each opening in the
 * demo's reader, and a way to open a book of one's own. Every "Try the demo"
 * link points here.
 */
export const BookShelf = () => (
  <Box
    as="section"
    id={BOOK_SHELF_SECTION_ID}
    aria-labelledby="book-shelf-title"
    borderBlockWidth="1px"
    borderColor="border.muted"
    bg="bg.subtle"
    scrollMarginTop="4"
  >
    <PageContainer py="clamp(3.5rem, 8vw, 6.5rem)">
      <SectionIntro
        eyebrow="Demo"
        title="Try it on real books"
        titleId="book-shelf-title"
      >
        Each book opens in the demo, a reader built with prose and{" "}
        <InlineLink href={links.reactReader}>react-reader</InlineLink>, its
        React interface. Pick one, or open a book of your own: it stays in your
        browser.
      </SectionIntro>
      <Flex mt="8" gap="4" wrap="wrap" align="center">
        <OpenOwnBookButton size="lg" rounded="xl" fontWeight="semibold" />
        <Text color="fg.subtle" fontSize="sm">
          EPUB, CBZ, CBR, PDF or TXT.
        </Text>
      </Flex>
      <Stack gap={{ base: "12", md: "16" }} mt={{ base: "12", md: "16" }}>
        {SHELVES.map((shelf) => (
          <Box
            key={shelf.id}
            as="section"
            aria-labelledby={`shelf-${shelf.id}`}
          >
            <Heading
              as="h3"
              id={`shelf-${shelf.id}`}
              fontFamily="body"
              fontSize="xl"
            >
              {shelf.title}
            </Heading>
            <Grid
              as="ul"
              listStyleType="none"
              mt="6"
              gridTemplateColumns="repeat(auto-fill, minmax(min(11rem, 40vw), 1fr))"
              columnGap={{ base: "5", md: "8" }}
              rowGap={{ base: "8", md: "10" }}
            >
              {shelf.books.map((book) => (
                <li key={book.href}>
                  <BookCard book={book} />
                </li>
              ))}
            </Grid>
          </Box>
        ))}
      </Stack>
      <ArrowLink href={DEMO_BASE_PATH} mt="10">
        See every test book and reading mode
      </ArrowLink>
    </PageContainer>
  </Box>
)
