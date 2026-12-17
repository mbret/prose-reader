import {
  Box,
  Heading,
  HStack,
  IconButton,
  Link,
  Stack,
  Text,
} from "@chakra-ui/react"
import localforage from "localforage"
import { LuBookOpen, LuTrash2 } from "react-icons/lu"
import { Link as RouterLink } from "react-router"
import { useUploadedBooks } from "./useUploadedBooks"

/**
 * The books the user opened from their device. Nothing shows until there is
 * one.
 */
export const UploadedBooks = () => {
  const { data: uploadedBooks = [], refetch } = useUploadedBooks()

  if (uploadedBooks.length === 0) return null

  return (
    <Box as="section" aria-labelledby="shelf-your-books">
      <Heading as="h2" id="shelf-your-books" size="lg">
        Your books
      </Heading>
      <Text color="fg.muted" fontSize="sm" mt={1}>
        They stay in this browser.
      </Text>
      <Stack
        as="ul"
        listStyleType="none"
        gap={0}
        mt={4}
        borderWidth="1px"
        borderColor="border"
        borderRadius="l3"
        overflow="hidden"
      >
        {uploadedBooks.map(({ name, readerRoute }) => (
          <HStack
            as="li"
            key={name}
            gap={3}
            px={4}
            py={2}
            borderTopWidth={{ base: "1px", _first: "0" }}
            borderColor="border.muted"
          >
            <LuBookOpen aria-hidden />
            <Link
              asChild
              flex={1}
              minW={0}
              colorPalette="gray"
              fontWeight="medium"
            >
              <RouterLink to={readerRoute}>
                <Text as="span" truncate>
                  {name}
                </Text>
              </RouterLink>
            </Link>
            <IconButton
              aria-label={`Remove ${name}`}
              variant="ghost"
              colorPalette="gray"
              size="sm"
              onClick={async () => {
                await localforage.removeItem(name)

                refetch()
              }}
            >
              <LuTrash2 />
            </IconButton>
          </HStack>
        ))}
      </Stack>
    </Box>
  )
}
