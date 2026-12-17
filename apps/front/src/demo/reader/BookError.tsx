import { Button, Stack, Text } from "@chakra-ui/react"
import { LuArrowLeft } from "react-icons/lu"
import { Link } from "react-router"

/**
 * Where the book was to be read from, from the key in the reader's path:
 * the url of a sample book, or the `file://` url of a book from the device.
 */
const getBookSourceOfKey = (bookKey: string) => {
  try {
    return decodeURIComponent(atob(bookKey))
  } catch {
    return bookKey
  }
}

export const BookError = ({ bookKey }: { bookKey: string }) => {
  return (
    <Stack
      position="absolute"
      inset={0}
      alignItems="center"
      justifyContent="center"
      gap={3}
      p={4}
      textAlign="center"
      bg="bg"
      color="fg"
    >
      <Text fontSize="lg" fontWeight="semibold">
        This book cannot be opened
      </Text>
      <Text color="fg.muted" maxW="md" wordBreak="break-word">
        The demo could not load {getBookSourceOfKey(bookKey)}. If the book is on
        another website, that website must allow requests from this one (CORS).
      </Text>
      <Button asChild variant="outline" mt={2}>
        <Link to="/">
          <LuArrowLeft />
          Back to the books
        </Link>
      </Button>
    </Stack>
  )
}
