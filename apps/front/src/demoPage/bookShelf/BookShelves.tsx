import { Box, Grid, Heading, Stack } from "@chakra-ui/react"
import { PageContainer } from "../../landing/components/PageContainer"
import { PageBand } from "../../landing/components/PageSection"
import { BookCard } from "./BookCard"
import { SHELVES } from "./shelfBooks"

/**
 * The sample books with their covers, each opening in the reader, on shelves
 * by kind of book.
 */
export const BookShelves = ({ index }: { index: number }) => (
  <PageBand index={index}>
    <PageContainer py="clamp(3rem, 7vw, 5.5rem)">
      <Stack gap={{ base: "12", md: "16" }}>
        {SHELVES.map((shelf) => (
          <Box
            key={shelf.id}
            as="section"
            aria-labelledby={`shelf-${shelf.id}`}
          >
            <Heading
              as="h2"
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
    </PageContainer>
  </PageBand>
)
