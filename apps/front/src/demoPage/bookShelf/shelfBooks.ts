import { getReaderHrefOfSampleBook } from "../demoReader"
import accessibleEpub3Cover from "./covers/accessible-epub-3.webp"
import aliceInWonderlandCover from "./covers/alice-in-wonderland.webp"
import eyesOfTheBirdCover from "./covers/eyes-of-the-bird.webp"
import garibanNoHanashiCover from "./covers/gariban-no-hanashi.webp"
import harukoCover from "./covers/haruko.webp"
import prideAndPrejudiceCover from "./covers/pride-and-prejudice.webp"
import privateICover from "./covers/private-i.webp"
import regimeAnticancerArabicCover from "./covers/regime-anticancer-arabic.webp"
import sharedCultureCover from "./covers/shared-culture.webp"
import sousLeVentCover from "./covers/sous-le-vent.webp"

/**
 * The book's own cover, resized to 400 pixels wide, or, for a book without
 * one, a cover drawn from its title on a background of the brand.
 */
export type ShelfBookCover =
  | { kind: "image"; src: string }
  | { kind: "generated"; background: "ink" | "brand.700" }

export type ShelfBook = {
  title: string
  author: string
  /** The language of the book, when it is not English. */
  lang?: string
  /** What kind of book it is, in a word or two. */
  format: string
  /** What the book shows of prose, in one sentence. */
  highlight: string
  cover: ShelfBookCover
  /** Where the demo opens the book. */
  href: string
}

export type Shelf = {
  id: string
  title: string
  books: ShelfBook[]
}

export const SHELVES: Shelf[] = [
  {
    id: "books",
    title: "Books",
    books: [
      {
        title: "Pride and Prejudice",
        author: "Jane Austen",
        format: "EPUB",
        highlight: "A classic novel, paginated like a printed book.",
        cover: { kind: "image", src: prideAndPrejudiceCover },
        href: getReaderHrefOfSampleBook("pride-and-prejudice.epub"),
      },
      {
        title: "Alice’s Adventures in Wonderland",
        author: "Lewis Carroll",
        format: "Kindle MOBI",
        highlight: "A Kindle book, converted to EPUB in the browser.",
        cover: { kind: "image", src: aliceInWonderlandCover },
        href: getReaderHrefOfSampleBook("alice-in-wonderland.mobi"),
      },
      {
        title: "Accessible EPUB 3",
        author: "Matt Garrish",
        format: "EPUB",
        highlight: "A technical book with notes, code samples and links.",
        cover: { kind: "image", src: accessibleEpub3Cover },
        href: getReaderHrefOfSampleBook("accessible_epub_3.epub"),
      },
      {
        title: "ガリ版の話",
        author: "津野海太郎",
        lang: "ja",
        format: "EPUB",
        highlight: "Japanese set in vertical lines, read from right to left.",
        cover: { kind: "image", src: garibanNoHanashiCover },
        href: getReaderHrefOfSampleBook("mymedia_lite.epub"),
      },
      {
        title: "النظام الغذائي الصحيح للوقاية من السرطان",
        author: "David Khayat",
        lang: "ar",
        format: "EPUB",
        highlight: "Arabic text, with pages that turn from right to left.",
        cover: { kind: "image", src: regimeAnticancerArabicCover },
        href: getReaderHrefOfSampleBook("regime-anticancer-arabic.epub"),
      },
      {
        title: "Sous le vent",
        author: "Jean-Bernard Pouy, Joe G. Pinelli",
        lang: "fr",
        format: "Fixed-layout EPUB",
        highlight:
          "An illustrated novel, laid out page by page by its publisher.",
        cover: { kind: "image", src: sousLeVentCover },
        href: getReaderHrefOfSampleBook("sous-le-vent.epub"),
      },
    ],
  },
  {
    id: "comics",
    title: "Comics and manga",
    books: [
      {
        title: "ハルコさんの彼氏",
        author: "倉塚りこ",
        lang: "ja",
        format: "Manga",
        highlight: "Pages turn from right to left, as in Japan.",
        cover: { kind: "image", src: harukoCover },
        href: getReaderHrefOfSampleBook("haruko-comic.zip"),
      },
      {
        title: "鳥の眼",
        author: "ムライ",
        lang: "ja",
        format: "Webtoon",
        highlight: "One long strip that scrolls down without pages.",
        cover: { kind: "image", src: eyesOfTheBirdCover },
        href: getReaderHrefOfSampleBook(
          "rendition-flow-webtoon.epub",
          "free&vertical",
        ),
      },
      {
        title: "Private i",
        author: "Laurent Hrybyk",
        format: "CBZ",
        highlight: "A comic book archive, the format most comics come in.",
        cover: { kind: "image", src: privateICover },
        href: getReaderHrefOfSampleBook("sample.cbz"),
      },
    ],
  },
  {
    id: "media",
    title: "Audio, video and PDF",
    books: [
      {
        title: "Creative Commons: A Shared Culture",
        author: "Jesse Dylan",
        format: "EPUB with video",
        highlight: "Videos that play inside the page.",
        cover: { kind: "image", src: sharedCultureCover },
        href: getReaderHrefOfSampleBook("cc-shared-culture.epub"),
      },
      {
        title: "Aesop’s Fables, Volume One",
        author: "LibriVox",
        format: "Audiobook",
        highlight: "Nine recorded fables, with a player and a waveform.",
        cover: { kind: "generated", background: "ink" },
        href: getReaderHrefOfSampleBook("aesop_fables_volume_one_librivox.zip"),
      },
      {
        title: "Sample report",
        author: "A two-page document",
        format: "PDF",
        highlight: "A PDF, rendered page by page with pdf.js.",
        cover: { kind: "generated", background: "brand.700" },
        href: getReaderHrefOfSampleBook("sample-3.pdf"),
      },
    ],
  },
]
