import {
  Box,
  Heading,
  HStack,
  IconButton,
  Link,
  Stack,
  Text,
} from "@chakra-ui/react"
import { LuBookOpen, LuTrash2 } from "react-icons/lu"
import { useUploadedBooks } from "./useUploadedBooks"

/**
 * The books the visitor opened from their device, to open them again. Nothing
 * shows until there is one.
 */
export const YourBooks = () => {
  const { uploadedBooks, removeBook } = useUploadedBooks()

  if (uploadedBooks.length === 0) return null

  return (
    <Box as="section" aria-labelledby="your-books-title">
      <Heading as="h3" id="your-books-title" fontFamily="body" fontSize="xl">
        Your books
      </Heading>
      <Text color="fg.muted" fontSize="sm" mt="1">
        They stay in this browser.
      </Text>
      <Stack
        as="ul"
        listStyleType="none"
        gap="0"
        mt="4"
        bg="bg"
        borderWidth="1px"
        borderColor="border"
        borderRadius="l3"
        overflow="hidden"
      >
        {uploadedBooks.map(({ name, href }) => (
          <HStack
            as="li"
            key={name}
            gap="3"
            ps="4"
            pe="2"
            py="1"
            borderTopWidth={{ base: "1px", _first: "0" }}
            borderColor="border.muted"
          >
            <LuBookOpen aria-hidden />
            <Link
              href={href}
              flex="1"
              minW="0"
              minH="11"
              color="fg"
              fontWeight="medium"
            >
              <Text as="span" truncate>
                {name}
              </Text>
            </Link>
            <IconButton
              aria-label={`Remove ${name}`}
              variant="ghost"
              colorPalette="gray"
              onClick={() => removeBook(name)}
            >
              <LuTrash2 />
            </IconButton>
          </HStack>
        ))}
      </Stack>
    </Box>
  )
}
