import { describe, expect, it } from "vitest"
import {
  assembleEpub,
  type EpubDocumentSource,
  type EpubFileSource,
} from "./assembleEpub.ts"
import type { EpubMetadata, NavEntry } from "./epubFiles.ts"

const metadata: EpubMetadata = {
  identifier: "id",
  title: "Book",
  language: "en",
  creators: [],
  contributors: [],
  publisher: undefined,
  description: undefined,
  subjects: [],
  date: undefined,
  rights: undefined,
  modified: "2026-12-21T00:00:00Z",
  pageProgressionDirection: undefined,
}

const document: EpubFileSource = {
  href: "part0000.html",
  mediaType: "text/html",
  read: async () => new Uint8Array(),
}

const navigationOf = async (...sources: NavEntry[][]) =>
  new TextDecoder().decode(
    await assembleEpub({
      metadata,
      documents: [document],
      resources: [],
      navEntrySources: sources.map((entries) => async () => entries),
    }).getFile("OEBPS/nav.xhtml"),
  )

describe("assembleEpub", () => {
  it("replaces an entry without a label by its children", async () => {
    const navigation = await navigationOf([
      {
        label: " ",
        href: "part0000.html",
        children: [{ label: "Child", href: "part0000.html#a", children: [] }],
      },
    ])

    expect(navigation).toContain('<li><a href="part0000.html#a">Child</a></li>')
    expect(navigation).not.toContain('<a href="part0000.html">')
  })

  it("uses the next source when a source has no entry with a label", async () => {
    const navigation = await navigationOf(
      [{ label: "", href: "part0000.html#a", children: [] }],
      [{ label: "Guide", href: "part0000.html#b", children: [] }],
    )

    expect(navigation).toContain('<li><a href="part0000.html#b">Guide</a></li>')
  })

  it("gives a book without a table of contents one entry, its title", async () => {
    expect(await navigationOf([], [])).toContain(
      '<li><a href="part0000.html">Book</a></li>',
    )
  })

  describe("fixed layout", () => {
    const packageDocumentOf = async (
      ...renditionLayouts: EpubDocumentSource["renditionLayout"][]
    ) => {
      const [first, ...others] = renditionLayouts.map(
        (renditionLayout, index): EpubDocumentSource => ({
          ...document,
          href: `part000${index}.html`,
          renditionLayout,
        }),
      )

      if (!first) throw new Error("A book has a document")

      return new TextDecoder().decode(
        await assembleEpub({
          metadata,
          documents: [first, ...others],
          resources: [],
          navEntrySources: [],
        }).getFile("OEBPS/content.opf"),
      )
    }

    it("declares a book pre-paginated when every document is", async () => {
      const opf = await packageDocumentOf("pre-paginated", "pre-paginated")

      expect(opf).toContain(
        '<meta property="rendition:layout">pre-paginated</meta>',
      )
      expect(opf).not.toContain("rendition:layout-pre-paginated")
    })

    it("declares each fixed-layout document in the spine when the others are not", async () => {
      const opf = await packageDocumentOf("pre-paginated", undefined)

      expect(opf).not.toContain('property="rendition:layout"')
      expect(opf).toContain(
        '<itemref idref="document0" properties="rendition:layout-pre-paginated"/>',
      )
      expect(opf).toContain('<itemref idref="document1"/>')
    })
  })
})
