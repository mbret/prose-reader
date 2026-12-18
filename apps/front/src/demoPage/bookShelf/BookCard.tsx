import { LinkBox, LinkOverlay, Stack, Text } from "@chakra-ui/react"
import { BookCover } from "./BookCover"
import type { ShelfBook } from "./shelfBooks"

/**
 * A book of the shelf: its cover, what it is and what it shows. The title is the
 * link, and its overlay makes the whole card open the book.
 */
export const BookCard = ({ book }: { book: ShelfBook }) => (
  <LinkBox
    as="article"
    borderRadius="l2"
    css={{
      "&:has(a:focus-visible)": {
        outline: "2px solid",
        outlineColor: "colorPalette.focusRing",
        outlineOffset: "6px",
      },
      "& .book-cover": {
        transition: "transform 200ms ease, box-shadow 200ms ease",
      },
      "&:hover .book-cover": {
        transform: "translateY(-4px)",
      },
      "@media (prefers-reduced-motion: reduce)": {
        "& .book-cover": { transition: "none" },
        "&:hover .book-cover": { transform: "none" },
      },
    }}
  >
    <BookCover book={book} />
    <Stack gap={1} mt={4}>
      <Text
        color="brand.fg"
        fontSize="xs"
        fontWeight="semibold"
        letterSpacing="0.08em"
        textTransform="uppercase"
      >
        {book.format}
      </Text>
      <Stack gap={0.5} lang={book.lang} dir="auto">
        <LinkOverlay asChild _focusVisible={{ outline: "none" }}>
          <a href={book.href}>
            <Text
              as="span"
              display="block"
              fontWeight="semibold"
              lineHeight="1.3"
              lineClamp={2}
            >
              {book.title}
            </Text>
          </a>
        </LinkOverlay>
        <Text color="fg.muted" fontSize="sm" truncate>
          {book.author}
        </Text>
      </Stack>
      <Text color="fg.subtle" fontSize="sm" lineHeight="1.45" mt={1}>
        {book.highlight}
      </Text>
    </Stack>
  </LinkBox>
)
