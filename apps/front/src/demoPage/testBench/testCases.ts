import { getReaderHrefOfSampleBook } from "../demoReader"

/**
 * A book of `public/epubs`, or one of its reading modes, that exercises a case
 * of the engine the shelf leaves out, with the codes that describe it.
 */
export type TestCase = {
  name: string
  /** What the case checks, in a few words. */
  checks: string
  codes: string[]
  href: string
}

export const TEST_CASES: TestCase[] = [
  {
    name: "Manga, vertical scrolling",
    checks: "Pre-paginated pages that turn down",
    codes: ["RTL", "FXL"],
    href: getReaderHrefOfSampleBook("haruko-comic.zip", "vertical"),
  },
  {
    name: "Manga, vertical free scrolling",
    checks: "Pre-paginated pages in one scroll",
    codes: ["RTL", "FXL"],
    href: getReaderHrefOfSampleBook("haruko-comic.zip", "free&vertical"),
  },
  {
    name: "haruko-html-jpeg.epub",
    checks: "A manga made of XHTML pages that each hold an image",
    codes: ["JP", "RTL", "FXL(P)"],
    href: getReaderHrefOfSampleBook("haruko-html-jpeg.epub"),
  },
  {
    name: "rendition-flow-webtoon-one-page.epub",
    checks: "A webtoon made of one very tall image",
    codes: ["LTR", "RFL"],
    href: getReaderHrefOfSampleBook(
      "rendition-flow-webtoon-one-page.epub",
      "free&vertical",
    ),
  },
  {
    name: "Accessibility-Tests-Mathematics.epub",
    checks: "MathML formulas",
    codes: ["EN", "LTR", "RFL"],
    href: getReaderHrefOfSampleBook("Accessibility-Tests-Mathematics.epub"),
  },
  {
    name: "moby-dick_txt.txt",
    checks: "A plain text file, paginated",
    codes: ["EN", "LTR", "TXT"],
    href: getReaderHrefOfSampleBook("moby-dick_txt.txt"),
  },
]
