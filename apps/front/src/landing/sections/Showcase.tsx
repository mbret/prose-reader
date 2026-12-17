import { Box, Heading, Image, SimpleGrid, Text } from "@chakra-ui/react"
import { DEMO_BASE_PATH } from "../../constants"
import highlights800 from "../../screenshots/desktop/highlights-800.webp"
import highlights1600 from "../../screenshots/desktop/highlights-1600.webp"
import mangaGallery800 from "../../screenshots/desktop/manga-gallery-800.webp"
import mangaGallery1600 from "../../screenshots/desktop/manga-gallery-1600.webp"
import mangaSpread800 from "../../screenshots/desktop/manga-spread-800.webp"
import mangaSpread1600 from "../../screenshots/desktop/manga-spread-1600.webp"
import pdf800 from "../../screenshots/desktop/pdf-800.webp"
import pdf1600 from "../../screenshots/desktop/pdf-1600.webp"
import reflowableWithMenu800 from "../../screenshots/desktop/reflowable-with-menu-800.webp"
import reflowableWithMenu1600 from "../../screenshots/desktop/reflowable-with-menu-1600.webp"
import search800 from "../../screenshots/desktop/search-800.webp"
import search1600 from "../../screenshots/desktop/search-1600.webp"
import { ArrowLink } from "../components/ArrowLink"
import { PageContainer } from "../components/PageContainer"
import { SectionIntro } from "../components/SectionHeading"

/**
 * Screenshots of the demo from `pnpm run screenshots`, saved 800 and 1600
 * pixels wide.
 */
const screens = [
  {
    title: "Reflowable EPUB",
    description:
      "The text flows into pages that fit the screen. The menus come with the React reader.",
    image: { small: reflowableWithMenu800, large: reflowableWithMenu1600 },
    alt: "A chapter of Accessible EPUB 3 on two pages, with the reader's menu open",
  },
  {
    title: "Manga, right to left",
    description: "Comic archives read in their own direction, as spreads.",
    image: { small: mangaSpread800, large: mangaSpread1600 },
    alt: "Two pages of a manga side by side, read from right to left",
  },
  {
    title: "PDF",
    description: "PDF pages laid out like the pages of any other book.",
    image: { small: pdf800, large: pdf1600 },
    alt: "A PDF report on two pages, with a photograph and columns of text",
  },
  {
    title: "Highlights and notes",
    description: "Select text to highlight it and write a note beside it.",
    image: { small: highlights800, large: highlights1600 },
    alt: "Two highlighted paragraphs in a chapter of Accessible EPUB 3",
  },
  {
    title: "Search",
    description: "Find a word in the whole book, with the page of each match.",
    image: { small: search800, large: search1600 },
    alt: "The search panel listing the pages where a word appears in the book",
  },
  {
    title: "Gallery",
    description: "Every page of the book at a glance, to jump to any of them.",
    image: { small: mangaGallery800, large: mangaGallery1600 },
    alt: "The gallery panel showing the pages of a manga as thumbnails",
  },
]

export const Showcase = () => (
  <Box
    as="section"
    aria-labelledby="showcase-title"
    borderBlockWidth="1px"
    borderColor="border.muted"
    bg="bg.subtle"
  >
    <PageContainer py="clamp(3.5rem, 8vw, 6.5rem)">
      <SectionIntro
        eyebrow="In the demo"
        title="Every kind of book, in one reader"
        titleId="showcase-title"
      >
        Each screen below is the demo, a reader built with prose and its React
        package. Open it with one of its books or with your own.
      </SectionIntro>
      <ArrowLink href={DEMO_BASE_PATH} mt="4">
        Open the demo
      </ArrowLink>
      <SimpleGrid columns={{ base: 1, md: 2, lg: 3 }} gap="8" mt="10">
        {screens.map(({ title, description, image, alt }) => (
          <Box as="figure" key={title} minW="0">
            <Box
              rounded="xl"
              overflow="hidden"
              borderWidth="1px"
              borderColor="border"
              bg="bg"
              boxShadow="0 24px 48px -28px rgba(28, 26, 23, 0.35)"
            >
              <Image
                src={image.large}
                srcSet={`${image.small} 800w, ${image.large} 1600w`}
                sizes="(min-width: 64em) 25rem, (min-width: 48em) 50vw, 100vw"
                alt={alt}
                htmlWidth={1600}
                htmlHeight={1000}
                loading="lazy"
                w="full"
                h="auto"
              />
            </Box>
            <Box as="figcaption" mt="4">
              <Heading as="h3" fontFamily="body" fontSize="lg">
                {title}
              </Heading>
              <Text mt="1.5" color="fg.muted" fontSize="15px" lineHeight="1.55">
                {description}
              </Text>
            </Box>
          </Box>
        ))}
      </SimpleGrid>
    </PageContainer>
  </Box>
)
