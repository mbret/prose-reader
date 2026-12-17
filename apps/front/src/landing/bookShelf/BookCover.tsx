import { Box, Image, Text } from "@chakra-ui/react"
import type { ShelfBook } from "./shelfBooks"

const COVER_SHADOW =
  "0 1px 2px rgba(28, 26, 23, 0.18), 0 6px 16px -6px rgba(28, 26, 23, 0.35)"

/**
 * A book's cover in a box of the shape of a paperback, 2:3. A cover of another
 * shape keeps it, and stands on the bottom of the box like a book on a shelf.
 * A book without a cover gets one drawn from its title, sized in units of the
 * box's width (`cqw`) so that it scales with the box.
 */
export const BookCover = ({ book }: { book: ShelfBook }) => (
  <Box
    aspectRatio="2 / 3"
    containerType="inline-size"
    display="flex"
    alignItems="flex-end"
    justifyContent="center"
  >
    {book.cover.kind === "image" ? (
      <Image
        src={book.cover.src}
        alt=""
        loading="lazy"
        maxW="100%"
        maxH="100%"
        borderRadius="xs"
        boxShadow={COVER_SHADOW}
        className="book-cover"
      />
    ) : (
      <Box
        className="book-cover"
        width="100%"
        height="100%"
        display="flex"
        flexDirection="column"
        justifyContent="space-between"
        p="9cqw"
        borderRadius="xs"
        boxShadow={COVER_SHADOW}
        bg={book.cover.background}
        color="paper"
        fontFamily="heading"
        lang={book.lang}
      >
        <Text
          fontFamily="body"
          fontSize="6.5cqw"
          fontWeight="semibold"
          letterSpacing="0.14em"
          textTransform="uppercase"
          opacity={0.75}
        >
          {book.format}
        </Text>
        <Text
          fontSize="13cqw"
          fontWeight="semibold"
          lineHeight="1.1"
          letterSpacing="-0.01em"
          textWrap="balance"
        >
          {book.title}
        </Text>
        <Text fontSize="7.5cqw" opacity={0.85}>
          {book.author}
        </Text>
      </Box>
    )}
  </Box>
)
