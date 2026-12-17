import { Link, type LinkProps } from "@chakra-ui/react"

/**
 * A link inside a sentence. Chakra's `Link` is `inline-flex`, which keeps a
 * long link from wrapping with the words around it.
 */
export const InlineLink = (props: LinkProps) => (
  <Link
    display="inline"
    color="brand.fg"
    fontWeight="medium"
    textDecoration="underline"
    {...props}
  />
)
