import { docsUrl, links } from "../landing/links"

type Feature = {
  title: string
  description: string
  guideUrl: string
}

type FeatureGroup = {
  /**
   * The id of the group's section, which the page's table of contents and
   * other pages link to, as in `/features#formats`.
   */
  id: string
  eyebrow: string
  title: string
  description: string
  features: readonly Feature[]
}

export const featureGroups = [
  {
    id: "formats",
    eyebrow: "Formats",
    title: "EPUB, comics, PDF and audiobooks in one engine",
    description:
      "One reader opens every format, with the same navigation, pagination and enhancers. When you need another format, add it yourself.",
    features: [
      {
        title: "EPUB 3",
        description:
          "Reflowable and fixed-layout books that follow the EPUB 3.3 specification, right-to-left and vertical writing included.",
        guideUrl: docsUrl("/learn/contents-supports#epub"),
      },
      {
        title: "Comics and manga",
        description:
          "CBZ and CBR archives or a list of image URLs, read right to left for manga, with two-page scans split into single pages.",
        guideUrl: docsUrl("/enhancers/cbz-and-comics-archives"),
      },
      {
        title: "Kindle books",
        description:
          "MOBI and AZW3 books without DRM, converted to EPUB in the browser one chapter at a time, with no server and no Calibre.",
        guideUrl: docsUrl("/learn/contents-supports#mobi"),
      },
      {
        title: "PDF",
        description:
          "PDF documents rendered with pdf.js, page by page, through an optional enhancer that a reader without PDF does not ship.",
        guideUrl: docsUrl("/learn/pdf"),
      },
      {
        title: "Plain text",
        description: "Plain-text files open as a reflowable book.",
        guideUrl: docsUrl("/archive-reader#from-plain-text"),
      },
      {
        title: "Audiobooks",
        description:
          "MP3, M4B, AAC, Ogg, FLAC and other audio tracks, read as the chapters of a book.",
        guideUrl: docsUrl("/enhancers/audio#supported-formats"),
      },
      {
        title: "Your own formats",
        description:
          "Write an archive for a new container and a renderer for a new kind of page, and prose reads it like any other book.",
        guideUrl: docsUrl("/archive-reader#the-archive-contract"),
      },
    ],
  },
  {
    id: "layout",
    eyebrow: "Layout",
    title: "Pagination, spreads and scrolling",
    description:
      "prose lays the book out in pages that fit the screen, and lays it out again when the screen or a setting changes.",
    features: [
      {
        title: "Pagination",
        description:
          "The pages on screen, the chapter, the number of pages and the progress through the book, ready to show in your interface.",
        guideUrl: docsUrl("/learn/pagination"),
      },
      {
        title: "Two-page spreads",
        description:
          "Show two pages side by side in landscape, always or never, within what the book allows.",
        guideUrl: docsUrl("/learn/viewport"),
      },
      {
        title: "Page turns or continuous scrolling",
        description:
          "Turn one page at a time, or scroll from top to bottom through webtoons, comics and PDF. Switch at any time without losing the page.",
        guideUrl: docsUrl("/learn/page-turn-mode"),
      },
      {
        title: "Page turn animations",
        description:
          "Slide, fade or no animation, with horizontal or vertical page turns and a duration you choose.",
        guideUrl: docsUrl("/learn/settings"),
      },
      {
        title: "Themes and typography",
        description:
          "Bright, sepia and night themes, with the font size, line height, font weight and text alignment of your choice, or the book's own.",
        guideUrl: docsUrl("/learn/style-and-css#theme"),
      },
      {
        title: "Zoom",
        description:
          "Zoom into a page, or out to see several pages at once, with a pinch on a touch screen.",
        guideUrl: docsUrl("/learn/zoom"),
      },
      {
        title: "Narrower view when scrolling",
        description:
          "Narrow the view to a desktop width, a tablet width or one you choose, to see more pages of a comic or a webtoon at once.",
        guideUrl: docsUrl("/enhancers/refit"),
      },
      {
        title: "Your own styles",
        description:
          "Style the reader with CSS through stable data attributes, with rules scoped to one reader.",
        guideUrl: docsUrl("/learn/style-and-css"),
      },
    ],
  },
  {
    id: "navigation",
    eyebrow: "Navigation",
    title: "Navigation, gestures and reading position",
    description:
      "Move through the book with taps, swipes, keys or your own controls, and open it again where the user left it.",
    features: [
      {
        title: "Reading position",
        description:
          "Save where the user is and open the book there again, on another screen size or with other settings.",
        guideUrl: docsUrl("/learn/navigation#reading-position"),
      },
      {
        title: "Go anywhere in the book",
        description:
          "Go to a chapter of the table of contents, a page, a CFI or a URL of the book.",
        guideUrl: docsUrl("/core-api/navigation"),
      },
      {
        title: "Gestures",
        description:
          "Swipe, pan or tap to turn the page and pinch to zoom, with each gesture reported to your app.",
        guideUrl: docsUrl("/enhancers/gestures"),
      },
      {
        title: "Keyboard",
        description:
          "The arrow keys turn the page in the direction the pages turn.",
        guideUrl: docsUrl("/learn/page-turn-mode#controlled-mode"),
      },
      {
        title: "Links in the book",
        description:
          "Links to the book itself navigate on their own, and you decide what external and email links do.",
        guideUrl: docsUrl("/learn/links"),
      },
      {
        title: "Start and end of the book",
        description:
          "Know when the user reaches the first or the last page, to show what comes next.",
        guideUrl: docsUrl("/core-api/utilities"),
      },
      {
        title: "Page thumbnails",
        description:
          "Copy the first page of a chapter at the size you choose, to build a gallery of pages.",
        guideUrl: docsUrl("/enhancers/gallery"),
      },
      {
        title: "KOReader progress sync",
        description:
          "Convert positions to and from KOReader's, so the progress follows the user between your app and their e-reader.",
        guideUrl: docsUrl("/enhancers/koreader"),
      },
    ],
  },
  {
    id: "annotations",
    eyebrow: "Annotations and search",
    title: "Highlights, notes, bookmarks and search",
    description:
      "Everything the user marks or finds is anchored to the text with a CFI, so it stays in place on every device and with every setting.",
    features: [
      {
        title: "Highlights and notes",
        description:
          "Turn a selection into a highlight or a note, store it in your app, and show it on the page again.",
        guideUrl: docsUrl("/enhancers/annotations"),
      },
      {
        title: "Bookmarks",
        description:
          "Bookmark a page on the same model as highlights, and decide in your app what a bookmark holds.",
        guideUrl: docsUrl("/learn/bookmarks"),
      },
      {
        title: "Text selection",
        description:
          "Follow what the user selects in the book, and get its CFI to save or share it.",
        guideUrl: docsUrl("/learn/selection"),
      },
      {
        title: "Full-text search",
        description:
          "Find a word or a phrase in every chapter of an EPUB and in the text of a PDF, and go to each match.",
        guideUrl: docsUrl("/enhancers/search"),
      },
      {
        title: "CFI toolkit",
        description:
          "Make EPUB CFIs from a node or a position, find what a CFI points to, and sort them.",
        guideUrl: docsUrl("/cfi"),
      },
      {
        title: "Paint any range",
        description:
          "Draw a color over any range of the book, and keep it in place after each layout.",
        guideUrl: docsUrl("/highlight"),
      },
    ],
  },
  {
    id: "audio",
    eyebrow: "Audio",
    title: "Read aloud and audiobooks",
    description:
      "Let users listen to a book, whether it has text or audio tracks.",
    features: [
      {
        title: "Read aloud",
        description:
          "Text-to-speech with the browser's voices or an engine of your own. The sentence being read is highlighted, and the page turns with the voice.",
        guideUrl: docsUrl("/enhancers/narration"),
      },
      {
        title: "Audiobook player",
        description:
          "Play, pause and seek through the tracks of an audiobook, with a frequency visualizer.",
        guideUrl: docsUrl("/enhancers/audio"),
      },
    ],
  },
  {
    id: "books",
    eyebrow: "Books",
    title: "Serve books from the browser or your server",
    description:
      "prose does not mind where a book comes from. It reads a manifest and the resources it lists, and you choose what serves them.",
    features: [
      {
        title: "No server needed",
        description:
          "Open a book that the user picks or downloads entirely in the browser, from a service worker.",
        guideUrl: docsUrl("/learn/streamer/service-worker"),
      },
      {
        title: "Streamer",
        description:
          "Turn a book file into the manifest the reader opens, and serve its resources from a service worker, a Node server or a React Native app.",
        guideUrl: docsUrl("/learn/streamer"),
      },
      {
        title: "Book metadata",
        description:
          "Read the title, authors, cover, reading order and table of contents of an EPUB, CBZ, CBR, PDF or text file.",
        guideUrl: docsUrl("/archive-reader"),
      },
      {
        title: "Metadata lookup",
        description:
          "Find a book in Google Books, Open Library and Project Gutenberg, ranked by how well it matches, from Node or a Docker HTTP service.",
        guideUrl: docsUrl("/metadata-fetcher"),
      },
    ],
  },
  {
    id: "platforms",
    eyebrow: "Platforms",
    title: "TypeScript, React and React Native",
    description:
      "The engine is plain TypeScript, so it runs wherever a web page runs.",
    features: [
      {
        title: "Framework-agnostic core",
        description:
          "Plain TypeScript, built on RxJS and typed from end to end, for any framework or none.",
        guideUrl: docsUrl("/core-api/introduction"),
      },
      {
        title: "React reader",
        description:
          "A ready-made reading interface for React, themed with Chakra UI, that adds the controls of the enhancers you use.",
        guideUrl: docsUrl("/react-reader/introduction"),
      },
      {
        title: "React Native",
        description:
          "Run the engine in a WebView, build the reading interface natively, and stream books from the device.",
        guideUrl: docsUrl("/react-native/introduction"),
      },
    ],
  },
  {
    id: "extending",
    eyebrow: "Extending",
    title: "Enhancers, renderers and hooks",
    description:
      "The core does what a reader cannot work without, and enhancers do the rest. Yours can do as much as the official ones.",
    features: [
      {
        title: "Enhancers",
        description:
          "Compose the official enhancers, or write your own to give the reader new options, an API of its own or new places to go.",
        guideUrl: docsUrl("/learn/enhancers"),
      },
      {
        title: "Renderers",
        description:
          "Choose how each chapter is rendered, and write a renderer of your own.",
        guideUrl: docsUrl("/learn/renderers"),
      },
      {
        title: "Hooks",
        description:
          "Run your code in the reader's lifecycle, for example to add CSS to a document before its pages are laid out.",
        guideUrl: docsUrl("/learn/hooks"),
      },
      {
        title: "Headless rendering",
        description:
          "Read the content of a chapter without showing it, as the search enhancer does.",
        guideUrl: docsUrl("/learn/headless-rendering"),
      },
      {
        title: "Error handling",
        description:
          "Know when a chapter fails to load, and show a page of your own in its place.",
        guideUrl: docsUrl("/learn/error-handling"),
      },
    ],
  },
] as const satisfies readonly FeatureGroup[]

type FeatureGroupId = (typeof featureGroups)[number]["id"]

/**
 * The address of a group's section on the features page.
 */
export const featureGroupUrl = (groupId: FeatureGroupId) =>
  `${links.features}#${groupId}`
