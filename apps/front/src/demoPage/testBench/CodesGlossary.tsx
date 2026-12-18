import { Box, Text } from "@chakra-ui/react"

/** What each code of the test cases means. */
const CODES = [
  ["LTR", "left to right"],
  ["RTL", "right to left"],
  ["RFL", "reflowable"],
  ["FXL", "pre-paginated (fixed layout)"],
  ["FXL(P)", "partially pre-paginated"],
  ["TXT", "plain text file"],
  ["EN, JP", "language of the book"],
] as const

export const CodesGlossary = () => (
  <Box
    as="dl"
    display="grid"
    gridTemplateColumns={{ base: "auto 1fr", md: "repeat(2, auto 1fr)" }}
    columnGap="4"
    rowGap="1.5"
    fontSize="sm"
  >
    {CODES.map(([code, meaning]) => (
      <Box key={code} display="contents">
        <Text as="dt" fontFamily="mono" fontWeight="semibold">
          {code}
        </Text>
        <Text as="dd" color="fg.muted">
          {meaning}
        </Text>
      </Box>
    ))}
  </Box>
)
