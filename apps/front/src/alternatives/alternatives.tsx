import { Code } from "@chakra-ui/react"
import type { ReactNode } from "react"
import { InlineLink } from "../landing/components/InlineLink"

type Alternative = {
  /**
   * The id of the library's section, which the table links to.
   */
  id: string
  name: string
  license: string
  formats: string
  status: string
  introduction: ReactNode
  pros: string[]
  cons: string[]
}

export const comparedOn = "December 2026"

/**
 * The other libraries that render ebooks in a browser, with what each one does
 * better or worse than prose. The facts come from each project's README,
 * website and npm releases, as of `comparedOn`.
 */
export const alternatives: Alternative[] = [
  {
    id: "epubjs",
    name: "epub.js",
    license: "BSD-2-Clause",
    formats: "EPUB",
    status: "Last stable release, 0.3.93, in February 2022",
    introduction: (
      <>
        <InlineLink href="https://github.com/futurepress/epub.js/">
          epub.js
        </InlineLink>{" "}
        is the most downloaded of these libraries on npm, with about 690,000
        downloads a month.
      </>
    ),
    pros: ["Widely used, so you find many examples and answers about it."],
    cons: [
      "Unmaintained: its last stable release, 0.3.93, came out in February 2022, and the 0.5 alpha releases stopped in September 2023.",
      "EPUB only: no comics, PDF or audiobooks.",
    ],
  },
  {
    id: "foliate-js",
    name: "foliate-js",
    license: "MIT",
    formats: "EPUB, MOBI, KF8 (AZW3), FB2, CBZ, PDF (experimental)",
    status: "No release yet, and the API can change at any time",
    introduction: (
      <>
        <InlineLink href="https://github.com/johnfactotum/foliate-js">
          foliate-js
        </InlineLink>{" "}
        is the library behind the Foliate desktop reader.
      </>
    ),
    pros: [
      "More ebook formats: MOBI, KF8 (AZW3) and FB2, in addition to EPUB and CBZ.",
      "Easy setup: native ES modules, with no build step and no hard dependencies.",
    ],
    cons: [
      "Not stable: there is no release yet, its README says the API can change at any time, and it recommends adding the library as a git submodule.",
      "PDF support is experimental, and the README calls search extremely slow.",
      "No support for EPUBs that run scripts.",
      "Read aloud gives you SSML, and you bring your own speech engine.",
    ],
  },
  {
    id: "readium-web",
    name: "Readium Web",
    license: "BSD-3-Clause",
    formats: "EPUB, audiobooks",
    status: "Active",
    introduction: (
      <>
        <InlineLink href="https://readium.org/web/">Readium Web</InlineLink> is
        the web toolkit of the Readium Foundation. Its engine is the TypeScript{" "}
        <InlineLink href="https://github.com/readium/ts-toolkit">
          ts-toolkit
        </InlineLink>
        , on npm as <Code>@readium/navigator</Code>, and{" "}
        <InlineLink href="https://github.com/edrlab/thorium-web">
          Thorium Web
        </InlineLink>{" "}
        is a reader built on it with Next.js.
      </>
    ),
    pros: [
      "Backed by a foundation, with sibling toolkits for Android and iOS apps.",
      "Thorium Web is a complete reader that you can start from.",
    ],
    cons: [
      "The engine reads a Readium Web Publication Manifest, not a book file. Readium makes that manifest from an EPUB with its Go toolkit, which runs on a server and streams the book's resources.",
      "EPUB and audiobooks only for now: Readium lists PDF and comics as plans.",
    ],
  },
  {
    id: "colibrio",
    name: "Colibrio",
    license: "Commercial",
    formats: "EPUB 3, PDF, audiobooks",
    status: "Available on request",
    introduction: (
      <>
        <InlineLink href="https://colibrio.com/">Colibrio</InlineLink> is a
        commercial reading system SDK for the web, with native kits in Kotlin
        and Swift. Storytel and BookBeat use it.
      </>
    ),
    pros: ["Native development kits for Android and iOS."],
    cons: [
      "Paid",
      "Non standard rendering (fragmented pages)",
      "No vertical writing",
      "Size (several MB)",
    ],
  },
]
