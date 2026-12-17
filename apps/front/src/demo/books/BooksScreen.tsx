import {
  Box,
  Button,
  Link as ChakraLink,
  Container,
  Heading,
  HStack,
  Stack,
  Text,
} from "@chakra-ui/react"
import { LuArrowLeft, LuFolderOpen } from "react-icons/lu"
import { BOOK_SHELF_PATH } from "../../constants"
import { BookTable } from "./BookTable"
import { Glossary } from "./Glossary"
import { AUDIOBOOKS, COMICS, EPUBS, PDFS } from "./testBenchBooks"
import { UploadedBooks } from "./UploadedBooks"
import { useOpenOwnBook } from "./useOpenOwnBook"

/**
 * The demo's first screen, a test bench: every sample book, with the reading
 * modes that exercise the engine, and the books the user opened from their
 * device. A book dropped anywhere on the screen opens too. Visitors pick a
 * book from the shelf of the landing page instead.
 */
export const BooksScreen = () => {
  const { getRootProps, getInputProps, isDragActive, open } = useOpenOwnBook()

  return (
    <Box {...getRootProps()} minH="100%" position="relative">
      <input {...getInputProps()} />
      <Container maxW="4xl" py={4}>
        <ChakraLink
          href="/"
          color="fg.muted"
          textStyle="sm"
          _hover={{ color: "fg" }}
        >
          <LuArrowLeft />
          Home
        </ChakraLink>

        <Heading as="h1" size="4xl" mt={2}>
          Test bench
        </Heading>

        <Text mt={2} color="fg.muted" maxW="2xl">
          Every sample book, with the reading modes that exercise the engine:
          scrolling, right to left, fixed layout and more. Use them to check a
          change or to reproduce a bug. To see prose at its best, start from the{" "}
          <ChakraLink href={BOOK_SHELF_PATH} variant="underline" color="fg">
            book shelf
          </ChakraLink>
          .
        </Text>

        <HStack mt={6} gap={4} wrap="wrap">
          <Button onClick={open}>
            <LuFolderOpen />
            Open your own book
          </Button>
          <Text color="fg.muted" textStyle="sm">
            EPUB, CBZ, CBR, PDF or TXT.
            <Text as="span" hideBelow="md">
              {" "}
              You can also drop it on this page.
            </Text>
          </Text>
        </HStack>

        <Stack gap={6} mt={8}>
          <UploadedBooks />
          <Glossary />
          <BookTable items={EPUBS} title="EPUB" />
          <BookTable items={COMICS} title="Comics" />
          <BookTable items={PDFS} title="PDF" />
          <BookTable items={AUDIOBOOKS} title="Audiobooks" />
        </Stack>
      </Container>

      {isDragActive && (
        <Box
          position="fixed"
          inset={0}
          zIndex="overlay"
          display="flex"
          alignItems="center"
          justifyContent="center"
          bg="bg/90"
          pointerEvents="none"
        >
          <Box
            borderWidth="2px"
            borderStyle="dashed"
            borderColor="border.emphasized"
            borderRadius="l3"
            px={10}
            py={8}
            bg="bg"
          >
            <Text fontSize="lg" fontWeight="semibold">
              Drop the book to open it
            </Text>
          </Box>
        </Box>
      )}
    </Box>
  )
}
