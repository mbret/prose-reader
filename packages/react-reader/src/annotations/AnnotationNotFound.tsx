import { Text } from "@chakra-ui/react"
import { LuTriangleAlert } from "react-icons/lu"

/**
 * Says that an annotation shows nowhere in the book, because its cfi cannot
 * be read.
 */
export const AnnotationNotFound = () => (
  <Text
    as="span"
    display="inline-flex"
    alignItems="center"
    gap={1}
    color="fg.error"
    fontSize="sm"
  >
    <LuTriangleAlert aria-hidden />
    Not found in this book
  </Text>
)
