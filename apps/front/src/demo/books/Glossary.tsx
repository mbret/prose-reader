import { Box, Heading, Text } from "@chakra-ui/react"

const CODES = [
  ["LTR", "left to right"],
  ["RTL", "right to left"],
  ["RFL", "fully reflowable"],
  ["RFL(P)", "partially reflowable"],
  ["FXL", "fully pre-paginated (fixed layout)"],
  ["FXL(P)", "partially pre-paginated (fixed layout)"],
  ["TXT", ".txt file (reflowable)"],
  ["MEDIA", "contains media (audio, video)"],
  ["AUDIO", "audiobook"],
  ["EN, FR, AR, JP", "language of the book"],
] as const

export const Glossary = () => (
  <Box
    as="section"
    aria-labelledby="test-bench-codes"
    borderWidth="1px"
    borderColor="border"
    borderRadius="l3"
    bg="bg.subtle"
    p={{ base: 4, md: 5 }}
  >
    <Heading as="h2" id="test-bench-codes" size="sm">
      Codes
    </Heading>
    <Box
      as="dl"
      mt={3}
      display="grid"
      gridTemplateColumns={{ base: "1fr", md: "repeat(2, auto 1fr)" }}
      columnGap={4}
      rowGap={1.5}
      fontSize="sm"
    >
      {CODES.map(([code, meaning]) => (
        <Box key={code} display="contents">
          <Text as="dt" fontFamily="mono" fontWeight="semibold">
            {code}
          </Text>
          <Text as="dd" color="fg.muted" mb={{ base: 2, md: 0 }}>
            {meaning}
          </Text>
        </Box>
      ))}
    </Box>
  </Box>
)
