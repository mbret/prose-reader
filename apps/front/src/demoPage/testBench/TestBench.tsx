import { Box, Button, Flex, Heading, Stack, Text } from "@chakra-ui/react"
import { LuFolderOpen } from "react-icons/lu"
import { PageSection } from "../../landing/components/PageSection"
import { SectionIntro } from "../../landing/components/SectionHeading"
import { CodesGlossary } from "./CodesGlossary"
import { TestCasesTable } from "./TestCasesTable"
import { YourBooks } from "./YourBooks"

export const TEST_BENCH_SECTION_ID = "test-bench"

/**
 * Where a developer opens a book of their own, finds the ones they opened
 * before, and the books and reading modes the shelves leave out.
 */
export const TestBench = ({
  index,
  onOpenOwnBook,
  isOpeningBook,
  hasRejectedFile,
}: {
  index: number
  onOpenOwnBook: () => void
  isOpeningBook: boolean
  hasRejectedFile: boolean
}) => (
  <PageSection
    id={TEST_BENCH_SECTION_ID}
    titleId="test-bench-title"
    index={index}
  >
    <SectionIntro
      eyebrow="Test bench"
      title="Your books and test cases"
      titleId="test-bench-title"
    >
      Open a book from your device: it stays in this browser. The test cases are
      more books and reading modes that exercise the engine. Use them to check a
      change or to reproduce a bug.
    </SectionIntro>
    <Flex mt="8" gap="4" wrap="wrap" align="center">
      <Button
        size="lg"
        rounded="xl"
        fontWeight="semibold"
        loading={isOpeningBook}
        loadingText="Opening the book"
        onClick={onOpenOwnBook}
      >
        <LuFolderOpen aria-hidden />
        Open your own book
      </Button>
      <Text color="fg.subtle" fontSize="sm">
        EPUB, CBZ, CBR, Kindle (MOBI, AZW3), PDF or TXT.
        <Text as="span" hideBelow="md">
          {" "}
          You can also drop it on this page.
        </Text>
      </Text>
    </Flex>
    {hasRejectedFile && (
      <Text role="alert" mt="3" color="fg.error" fontSize="sm">
        This file cannot be opened. Open one EPUB, CBZ, CBR, Kindle (MOBI,
        AZW3), PDF or TXT file.
      </Text>
    )}
    <Stack gap={{ base: "10", md: "12" }} mt={{ base: "10", md: "12" }}>
      <YourBooks />
      <Box as="section" aria-labelledby="test-cases-title">
        <Heading as="h3" id="test-cases-title" fontFamily="body" fontSize="xl">
          Test cases
        </Heading>
        <Box mt="4">
          <TestCasesTable />
        </Box>
        <Box mt="5">
          <CodesGlossary />
        </Box>
      </Box>
    </Stack>
  </PageSection>
)
