// @vitest-environment jsdom
import type { Manifest } from "@prose-reader/shared"
import { describe, expect, it } from "vitest"
import type { NodePosition } from "../../../navigation/types.ts"
import type { PageEntry } from "../../../spine/Pages.ts"
import type { SpineItem } from "../../../spineItem/SpineItem.ts"
import { createTestManifest } from "../../../tests/utils.ts"
import {
  buildTocCandidatesBySpineHref,
  buildTocIndex,
  getSpineItemIndexByHref,
  resolveChapterInfoFromVisibleNode,
} from "./index.ts"

const BASE_MANIFEST = createTestManifest({
  filename: "",
  title: "",
  renditionLayout: "pre-paginated",
  renditionSpread: "auto",
})

const createSpineItemForDoc = ({
  id,
  href,
  doc,
}: {
  id: string
  href: string
  doc: Document
}) => {
  // The lookup reads only these members of a loaded item.
  return {
    item: { id, href },
    loadedDocument: doc,
  } as unknown as SpineItem
}

const createNextPageEntry = (firstVisibleNode: NodePosition | undefined) => {
  // The lookup reads only the first visible node of the next page.
  return { firstVisibleNode } as PageEntry
}

describe("resolveChapterInfoFromVisibleNode", () => {
  it("resolves subchapter from visible node", () => {
    const chapterHref = "http://localhost:9000/streamer/book/EPUB/ch02.xhtml"
    const manifest: Manifest = {
      ...BASE_MANIFEST,
      nav: {
        toc: [
          {
            title: "2. Building a Better EPUB: Fundamental Accessibility",
            path: "EPUB/ch02.xhtml",
            href: chapterHref,
            contents: [
              {
                title: "Page Numbering",
                path: "EPUB/ch02.xhtml#_page_numbering",
                href: `${chapterHref}#_page_numbering`,
                contents: [],
              },
            ],
          },
        ],
      },
      spineItems: [
        {
          href: chapterHref,
          containerUri: "EPUB/ch02.xhtml",
          id: "ch02",
          pageSpreadLeft: true,
          pageSpreadRight: true,
          progressionWeight: 0,
          renditionLayout: "reflowable",
          index: 0,
        },
      ],
    }

    const doc = document.implementation.createHTMLDocument("chapter")
    const heading = doc.createElement("h1")
    heading.id = "_page_numbering"
    heading.textContent = "Page Numbering"
    doc.body.appendChild(heading)

    const spineItem = createSpineItemForDoc({
      id: "ch02",
      href: chapterHref,
      doc,
    })
    const tocIndex = buildTocIndex(
      manifest.nav?.toc ?? [],
      getSpineItemIndexByHref(manifest),
    )
    const candidates =
      buildTocCandidatesBySpineHref({ manifest, tocIndex }).get(chapterHref) ??
      []

    const result = resolveChapterInfoFromVisibleNode({
      node: heading.firstChild ?? heading,
      candidates,
      spineItem,
      nextPageEntry: undefined,
    })

    expect(result).toEqual({
      title: "2. Building a Better EPUB: Fundamental Accessibility",
      path: "EPUB/ch02.xhtml",
      subChapter: {
        title: "Page Numbering",
        path: "EPUB/ch02.xhtml#_page_numbering",
      },
    })
  })

  it.each([
    {
      name: "in an element, before its text",
      place: (c: Node) => ({ node: c, offset: 0 }),
    },
    {
      name: "at an element, such as an image",
      place: (c: Node) => ({ node: c }),
    },
  ])(
    "selects the last candidate strictly before a next page that starts $name",
    ({ place }) => {
      const chapterHref = "http://localhost:9000/streamer/book/EPUB/ch02.xhtml"
      const manifest: Manifest = {
        ...BASE_MANIFEST,
        nav: {
          toc: [
            {
              title: "Chapter 2",
              path: "EPUB/ch02.xhtml",
              href: chapterHref,
              contents: [
                {
                  title: "A",
                  path: "EPUB/ch02.xhtml#_a",
                  href: `${chapterHref}#_a`,
                  contents: [],
                },
                {
                  title: "B",
                  path: "EPUB/ch02.xhtml#_b",
                  href: `${chapterHref}#_b`,
                  contents: [],
                },
                {
                  title: "C",
                  path: "EPUB/ch02.xhtml#_c",
                  href: `${chapterHref}#_c`,
                  contents: [],
                },
              ],
            },
          ],
        },
        spineItems: [
          {
            href: chapterHref,
            containerUri: "EPUB/ch02.xhtml",
            id: "ch02",
            pageSpreadLeft: true,
            pageSpreadRight: true,
            progressionWeight: 0,
            renditionLayout: "reflowable",
            index: 0,
          },
        ],
      }

      const doc = document.implementation.createHTMLDocument("chapter")
      const a = doc.createElement("h2")
      a.id = "_a"
      a.textContent = "A"
      doc.body.appendChild(a)
      const betweenAAndB = doc.createTextNode("between-a-and-b")
      doc.body.appendChild(betweenAAndB)
      const b = doc.createElement("h2")
      b.id = "_b"
      b.textContent = "B"
      doc.body.appendChild(b)
      const betweenBAndC = doc.createTextNode("between-b-and-c")
      doc.body.appendChild(betweenBAndC)
      const c = doc.createElement("h2")
      c.id = "_c"
      c.textContent = "C"
      doc.body.appendChild(c)

      const spineItem = createSpineItemForDoc({
        id: "ch02",
        href: chapterHref,
        doc,
      })
      const tocIndex = buildTocIndex(
        manifest.nav?.toc ?? [],
        getSpineItemIndexByHref(manifest),
      )
      const candidates =
        buildTocCandidatesBySpineHref({ manifest, tocIndex }).get(
          chapterHref,
        ) ?? []

      const result = resolveChapterInfoFromVisibleNode({
        node: betweenAAndB,
        candidates,
        spineItem,
        nextPageEntry: createNextPageEntry(place(c)),
      })

      expect(result).toEqual({
        title: "Chapter 2",
        path: "EPUB/ch02.xhtml",
        subChapter: {
          title: "B",
          path: "EPUB/ch02.xhtml#_b",
        },
      })
    },
  )

  it("returns undefined when nextPageEntry exists without firstVisibleNode", () => {
    const chapterHref = "http://localhost:9000/streamer/book/EPUB/ch02.xhtml"
    const manifest: Manifest = {
      ...BASE_MANIFEST,
      nav: {
        toc: [
          {
            title: "Chapter 2",
            path: "EPUB/ch02.xhtml",
            href: chapterHref,
            contents: [
              {
                title: "Page Numbering",
                path: "EPUB/ch02.xhtml#_page_numbering",
                href: `${chapterHref}#_page_numbering`,
                contents: [],
              },
            ],
          },
        ],
      },
      spineItems: [
        {
          href: chapterHref,
          containerUri: "EPUB/ch02.xhtml",
          id: "ch02",
          pageSpreadLeft: true,
          pageSpreadRight: true,
          progressionWeight: 0,
          renditionLayout: "reflowable",
          index: 0,
        },
      ],
    }

    const doc = document.implementation.createHTMLDocument("chapter")
    const heading = doc.createElement("h1")
    heading.id = "_page_numbering"
    heading.textContent = "Page Numbering"
    doc.body.appendChild(heading)

    const spineItem = createSpineItemForDoc({
      id: "ch02",
      href: chapterHref,
      doc,
    })
    const tocIndex = buildTocIndex(
      manifest.nav?.toc ?? [],
      getSpineItemIndexByHref(manifest),
    )
    const candidates =
      buildTocCandidatesBySpineHref({ manifest, tocIndex }).get(chapterHref) ??
      []

    const result = resolveChapterInfoFromVisibleNode({
      node: heading.firstChild ?? heading,
      candidates,
      spineItem,
      nextPageEntry: createNextPageEntry(undefined),
    })

    expect(result).toBeUndefined()
  })
})
