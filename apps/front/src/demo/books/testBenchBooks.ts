import { getReaderRouteOfSampleBook } from "../../demoBooks"

/**
 * A sample book of the test bench, or one of its reading modes, with the codes
 * of the glossary that describe it.
 */
export type TestBenchBook = { name: string; link: string; codes: string[] }

export const COMICS: TestBenchBook[] = [
  {
    link: getReaderRouteOfSampleBook("haruko-comic.zip"),
    name: "Manga, horizontal scrolling",
    codes: ["FXL", "RTL"],
  },
  {
    link: `${getReaderRouteOfSampleBook("haruko-comic.zip")}?vertical`,
    name: "Manga, vertical scrolling",
    codes: ["FXL", "RTL"],
  },
  {
    link: `${getReaderRouteOfSampleBook("haruko-comic.zip")}?free&vertical`,
    name: "Manga, vertical free scrolling",
    codes: ["FXL", "RTL"],
  },
  {
    link: `${getReaderRouteOfSampleBook("rendition-flow-webtoon-one-page.epub")}?free&vertical`,
    name: "Webtoon (one big image), vertical free scrolling",
    codes: ["RFL", "LTR"],
  },
  {
    link: `${getReaderRouteOfSampleBook("rendition-flow-webtoon.epub")}?free&vertical`,
    name: "Webtoon, vertical free scrolling",
    codes: ["RFL", "LTR"],
  },
  {
    link: getReaderRouteOfSampleBook("sample.cbz"),
    name: "sample.cbz",
    codes: ["EN", "LTR", "FXL"],
  },
]

export const PDFS: TestBenchBook[] = [
  {
    name: `sample-3.pdf`,
    codes: ["EN", "LTR", "FXL"],
    link: getReaderRouteOfSampleBook("sample-3.pdf"),
  },
]

export const AUDIOBOOKS: TestBenchBook[] = [
  {
    name: `Aesop Fables, Volume One (LibriVox)`,
    codes: ["EN", "LTR", "AUDIO"],
    link: getReaderRouteOfSampleBook("aesop_fables_volume_one_librivox.zip"),
  },
]

export const EPUBS: TestBenchBook[] = [
  {
    name: `pride-and-prejudice.epub`,
    codes: ["EN", "LTR", "RFL"],
    link: getReaderRouteOfSampleBook("pride-and-prejudice.epub"),
  },
  {
    name: `accessible_epub_3.epub`,
    codes: ["EN", "LTR", "RFL"],
    link: getReaderRouteOfSampleBook("accessible_epub_3.epub"),
  },
  {
    name: `sous-le-vent.epub`,
    codes: ["FR", "LTR", "FXL"],
    link: getReaderRouteOfSampleBook("sous-le-vent.epub"),
  },
  {
    name: `moby-dick_txt.txt`,
    codes: ["EN", "LTR", "TXT"],
    link: getReaderRouteOfSampleBook("moby-dick_txt.txt"),
  },

  {
    name: `cc-shared-culture.epub`,
    codes: ["EN", "LTR", "MEDIA"],
    link: getReaderRouteOfSampleBook("cc-shared-culture.epub"),
  },
  {
    name: `Accessibility-Tests-Mathematics.epub`,
    codes: ["EN", "LTR", "RFL"],
    link: getReaderRouteOfSampleBook("Accessibility-Tests-Mathematics.epub"),
  },
  {
    name: `regime-anticancer-arabic.epub`,
    codes: ["AR", "RTL", "RFL"],
    link: getReaderRouteOfSampleBook("regime-anticancer-arabic.epub"),
  },
  {
    name: `mymedia_lite.epub`,
    codes: ["JP", "RTL", "RFL"],
    link: getReaderRouteOfSampleBook("mymedia_lite.epub"),
  },
  {
    name: `haruko-html-jpeg.epub`,
    codes: ["JP", "RTL", "FXL(P)"],
    link: getReaderRouteOfSampleBook("haruko-html-jpeg.epub"),
  },
]
