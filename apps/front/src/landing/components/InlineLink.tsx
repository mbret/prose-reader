import { Link, type LinkProps } from "@chakra-ui/react"

/**
 * A link inside a sentence: accent colored and underlined.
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
