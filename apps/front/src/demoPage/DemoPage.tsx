import { Box, Text } from "@chakra-ui/react"
import { InlineLink } from "../landing/components/InlineLink"
import { PageIntro } from "../landing/components/PageIntro"
import { PageLayout } from "../landing/components/PageLayout"
import { links } from "../landing/links"
import { BookShelves } from "./bookShelf/BookShelves"
import { TEST_BENCH_SECTION_ID, TestBench } from "./testBench/TestBench"
import { useOpenOwnBook } from "./useOpenOwnBook"

const DropOverlay = () => (
  <Box
    position="fixed"
    inset="0"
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
      borderColor="brand.emphasized"
      borderRadius="l3"
      px="10"
      py="8"
      bg="bg"
    >
      <Text fontSize="lg" fontWeight="semibold">
        Drop the book to open it
      </Text>
    </Box>
  </Box>
)

/**
 * The demo's page: the sample books on shelves, each opening in the demo's
 * reader, then the test bench. A book of the visitor's dropped anywhere on
 * the page opens too.
 */
export const DemoPage = () => {
  const {
    getRootProps,
    getInputProps,
    isDragActive,
    open,
    isOpeningBook,
    hasRejectedFile,
  } = useOpenOwnBook()

  return (
    <Box {...getRootProps()}>
      <input {...getInputProps()} />
      <PageLayout>
        <PageIntro
          eyebrow="Demo"
          title="Try prose on real books"
          titleId="demo-page-title"
          lead={
            <>
              Each book opens in the demo, a reader built with prose and{" "}
              <InlineLink href={links.reactReader}>react-reader</InlineLink>,
              its React interface. To read a book of your own, open it from the{" "}
              <InlineLink href={`#${TEST_BENCH_SECTION_ID}`}>
                test bench
              </InlineLink>{" "}
              below.
            </>
          }
        />
        <BookShelves index={0} />
        <TestBench
          index={1}
          onOpenOwnBook={open}
          isOpeningBook={isOpeningBook}
          hasRejectedFile={hasRejectedFile}
        />
      </PageLayout>
      {isDragActive && <DropOverlay />}
    </Box>
  )
}
