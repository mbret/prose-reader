import { describe, expect, it } from "vitest"
import { identifierValue } from "../../utils/identifierValues.ts"
import { mainTitle } from "../../utils/mainTitle.ts"
import type { OpfMetadata } from "./parse.ts"
import { resolveOpf } from "./resolve.ts"

const emptyOpf = (): OpfMetadata => ({
  kind: "opf",
  manifestItems: [],
  spineRows: [],
  spineTocIdref: undefined,
  identifiers: [],
  titles: [],
  creators: [],
  contributors: [],
  publisher: undefined,
  description: undefined,
  rights: undefined,
  languages: [],
  subjects: [],
  date: undefined,
  coverHref: undefined,
  renditionLayoutMeta: undefined,
  renditionFlowMeta: undefined,
  renditionSpreadMeta: undefined,
  pageProgressionDirection: undefined,
  guide: [],
  metas: [],
})

describe("resolveOpf", () => {
  it("maps page-progression-direction to readingDirection", () => {
    expect(
      resolveOpf({
        ...emptyOpf(),
        pageProgressionDirection: "rtl",
      }),
    ).toEqual({ readingDirection: "rtl" })
  })

  it("normalizes case and whitespace for page progression", () => {
    expect(
      resolveOpf({
        ...emptyOpf(),
        pageProgressionDirection: " LTR ",
      }),
    ).toEqual({ readingDirection: "ltr" })
  })

  it("maps rendition:layout meta to renditionLayout", () => {
    expect(
      resolveOpf({
        ...emptyOpf(),
        renditionLayoutMeta: "pre-paginated",
      }),
    ).toEqual({ renditionLayout: "pre-paginated" })
  })

  it("maps rendition:flow and rendition:spread metas, validated values only", () => {
    expect(
      resolveOpf({
        ...emptyOpf(),
        renditionFlowMeta: "scrolled-doc",
        renditionSpreadMeta: "both",
      }),
    ).toEqual({ renditionFlow: "scrolled-doc", renditionSpread: "both" })

    expect(
      resolveOpf({
        ...emptyOpf(),
        renditionFlowMeta: "sideways",
        renditionSpreadMeta: "wide",
      }),
    ).toEqual({})
  })

  it("omits unknown page progression and layout values", () => {
    expect(
      resolveOpf({
        ...emptyOpf(),
        pageProgressionDirection: "default",
        renditionLayoutMeta: "fixed",
      }),
    ).toEqual({})
  })

  it("empty when no spine or rendition hints", () => {
    expect(resolveOpf(emptyOpf())).toEqual({})
  })

  it("preserves authored identifier schemes", () => {
    expect(
      resolveOpf({
        ...emptyOpf(),
        identifiers: [
          { scheme: "UUID", value: "urn:uuid:abc" },
          { scheme: "ISBN", value: "978-3-16-148410-0" },
        ],
      }),
    ).toEqual({
      identifiers: [
        { scheme: "UUID", value: "urn:uuid:abc" },
        { scheme: "ISBN", value: "978-3-16-148410-0" },
      ],
    })
  })

  it("keeps the unique marker while dropping the source XML id", () => {
    expect(
      resolveOpf({
        ...emptyOpf(),
        identifiers: [
          { value: "urn:uuid:secondary" },
          {
            id: "bookid",
            unique: true,
            value: "urn:uuid:package",
          },
        ],
      }).identifiers,
    ).toEqual([
      { value: "urn:uuid:secondary", scheme: "URN" },
      { unique: true, value: "urn:uuid:package", scheme: "URN" },
    ])
  })

  it("reads an untyped URN by its namespace, so a UUID never yields an ISBN", () => {
    const { identifiers } = resolveOpf({
      ...emptyOpf(),
      identifiers: [
        {
          id: "pub-id",
          unique: true,
          value: "urn:uuid:df2ff42a-d9c6-4bf0-b362-9f6132942570",
        },
        { value: "urn:nbn:de:101:1-2011" },
      ],
    })

    expect(identifiers).toEqual([
      {
        unique: true,
        value: "urn:uuid:df2ff42a-d9c6-4bf0-b362-9f6132942570",
        scheme: "UUID",
      },
      { value: "urn:nbn:de:101:1-2011", scheme: "URN" },
    ])
    expect(identifierValue(identifiers, "ISBN")).toBeUndefined()
    expect(identifierValue(identifiers, "GTIN")).toBeUndefined()
  })

  it("reads an untyped UUID in braces as a UUID, so it never yields an ISBN", () => {
    const value = "{df2ff42a-d9c6-4bf0-b362-9f6132942570}"
    const { identifiers } = resolveOpf({
      ...emptyOpf(),
      identifiers: [{ value }],
    })

    expect(identifiers).toEqual([{ value, scheme: "UUID" }])
    expect(identifierValue(identifiers, "ISBN")).toBeUndefined()
    expect(identifierValue(identifiers, "UUID")).toBe(
      "df2ff42a-d9c6-4bf0-b362-9f6132942570",
    )
  })

  it("infers URL only for valid absolute HTTP(S) identifiers without a scheme", () => {
    expect(
      resolveOpf({
        ...emptyOpf(),
        identifiers: [
          {
            id: "bookid",
            unique: true,
            value: "http://www.gutenberg.org/78139",
          },
          { value: "HTTPS://example.com/books/1" },
          { value: "https://" },
          { value: "urn:uuid:abc" },
          { value: "url:http://example.com/books/1" },
          { value: "https://example.com/explicit", scheme: "URI" },
        ],
      }).identifiers,
    ).toEqual([
      {
        unique: true,
        value: "http://www.gutenberg.org/78139",
        scheme: "URL",
      },
      { value: "HTTPS://example.com/books/1", scheme: "URL" },
      { value: "https://", scheme: "Unknown" },
      { value: "urn:uuid:abc", scheme: "URN" },
      { value: "url:http://example.com/books/1", scheme: "Unknown" },
      { value: "https://example.com/explicit", scheme: "URI" },
    ])
  })

  it("uses an EPUB 3 identifier-type refinement before inferring URL", () => {
    expect(
      resolveOpf({
        ...emptyOpf(),
        identifiers: [
          {
            id: "doi",
            value: "https://doi.org/10.1016/j.iheduc.2008.03.001",
          },
          {
            id: "legacy",
            scheme: "URI",
            value: "https://example.com/explicit",
          },
          { id: "unrefined", value: "https://example.com/inferred" },
          {
            id: "onix-doi",
            value: "https://doi.org/10.1000/182",
          },
        ],
        metas: [
          { property: "identifier-type", refines: "#doi", value: " DOI " },
          {
            property: "identifier-type",
            refines: "legacy",
            value: "DOI",
          },
          {
            property: "identifier-type",
            refines: "#onix-doi",
            scheme: "onix:codelist5",
            value: "06",
          },
        ],
      }).identifiers,
    ).toEqual([
      {
        value: "https://doi.org/10.1016/j.iheduc.2008.03.001",
        scheme: "DOI",
      },
      { value: "https://example.com/explicit", scheme: "URI" },
      { value: "https://example.com/inferred", scheme: "URL" },
      { value: "https://doi.org/10.1000/182", scheme: "DOI" },
    ])
  })

  it("infers ISBN when an untyped identifier normalizes as one", () => {
    expect(
      resolveOpf({
        ...emptyOpf(),
        identifiers: [{ value: "urn:isbn:9783161484100" }],
      }),
    ).toEqual({
      identifiers: [{ value: "urn:isbn:9783161484100", scheme: "ISBN" }],
    })
  })

  it("infers non-Bookland 13-digit values as GTIN rather than ISBN", () => {
    expect(
      resolveOpf({
        ...emptyOpf(),
        identifiers: [{ value: "4006381333931" }],
      }).identifiers,
    ).toEqual([{ value: "4006381333931", scheme: "GTIN" }])
  })

  it("infers GTIN-12 and GTIN-14 barcodes as GTIN, not as their leading digits", () => {
    expect(
      resolveOpf({
        ...emptyOpf(),
        identifiers: [{ value: "036180592125" }],
      }).identifiers,
    ).toEqual([{ value: "036180592125", scheme: "GTIN" }])
    expect(
      resolveOpf({
        ...emptyOpf(),
        identifiers: [{ value: "00971400005051" }],
      }).identifiers,
    ).toEqual([{ value: "00971400005051", scheme: "GTIN" }])
  })

  it("keeps an authored ISBN scheme even when its value does not normalize", () => {
    expect(
      resolveOpf({
        ...emptyOpf(),
        identifiers: [
          { scheme: "ISBN", value: "not-a-real-isbn" },
          { value: "978-3-16-148410-0" },
        ],
      }).identifiers,
    ).toEqual([
      { scheme: "ISBN", value: "not-a-real-isbn" },
      { scheme: "ISBN", value: "978-3-16-148410-0" },
    ])
  })

  it("preserves several identifiers in the same scheme", () => {
    expect(
      resolveOpf({
        ...emptyOpf(),
        identifiers: [
          { scheme: "ISBN", value: "garbage" },
          { scheme: "ISBN", value: "978-3-16-148410-0" },
        ],
      }).identifiers,
    ).toEqual([
      { scheme: "ISBN", value: "garbage" },
      { scheme: "ISBN", value: "978-3-16-148410-0" },
    ])
  })

  it("forwards title, publisher, description, rights, languages and subjects", () => {
    expect(
      resolveOpf({
        ...emptyOpf(),
        titles: [{ value: "Norwegian Wood" }],
        publisher: "Vintage",
        description: "A nostalgic story.",
        rights: "Copyright 2024",
        languages: ["en", "ja"],
        subjects: ["Fiction", "Modern Japanese Literature"],
      }),
    ).toEqual({
      titles: [{ value: "Norwegian Wood" }],
      publication: { edition: { publisher: "Vintage" } },
      description: "A nostalgic story.",
      rights: "Copyright 2024",
      languages: ["en", "ja"],
      subjects: ["Fiction", "Modern Japanese Literature"],
    })
  })

  it("omits contributors / languages / subjects when the parsed lists are empty", () => {
    expect(
      resolveOpf({
        ...emptyOpf(),
        creators: [],
        contributors: [],
        languages: [],
        subjects: [],
      }),
    ).toEqual({})
  })

  it("maps structured contributors, normalizing common MARC relator codes", () => {
    expect(
      resolveOpf({
        ...emptyOpf(),
        creators: ["Haruki Murakami"],
        contributors: [
          { name: "Haruki Murakami", source: "creator", roles: ["aut"] },
          { name: "Jay Rubin", source: "contributor", roles: ["trl"] },
          {
            name: "Case Insensitive",
            source: "contributor",
            roles: [" ILL "],
          },
        ],
      }).contributors,
    ).toEqual([
      { name: "Haruki Murakami", roles: ["author"] },
      { name: "Jay Rubin", roles: ["translator"] },
      { name: "Case Insensitive", roles: ["illustrator"] },
    ])
  })

  it("passes unknown role tokens through verbatim", () => {
    expect(
      resolveOpf({
        ...emptyOpf(),
        contributors: [
          { name: "Someone", source: "contributor", roles: ["dub"] },
        ],
      }).contributors,
    ).toEqual([{ name: "Someone", roles: ["dub"] }])
  })

  it("defaults a role-less creator to author and a role-less contributor to contributor", () => {
    expect(
      resolveOpf({
        ...emptyOpf(),
        contributors: [
          { name: "Plain Creator", source: "creator", roles: [] },
          { name: "Plain Contributor", source: "contributor", roles: [] },
        ],
      }).contributors,
    ).toEqual([
      { name: "Plain Creator", roles: ["author"] },
      { name: "Plain Contributor", roles: ["contributor"] },
    ])
  })

  it("maps file-as onto sortAs", () => {
    expect(
      resolveOpf({
        ...emptyOpf(),
        contributors: [
          {
            name: "Haruki Murakami",
            source: "creator",
            roles: ["aut"],
            fileAs: "Murakami, Haruki",
          },
        ],
      }).contributors,
    ).toEqual([
      {
        name: "Haruki Murakami",
        roles: ["author"],
        sortAs: "Murakami, Haruki",
      },
    ])
  })

  it("parses W3CDTF dc:date down to year / month / day", () => {
    expect(
      resolveOpf({ ...emptyOpf(), date: "2024-12-25T12:00:00Z" }).publication
        ?.edition?.date,
    ).toEqual({ year: 2024, month: 12, day: 25 })
  })

  it("preserves a year-only dc:date", () => {
    expect(
      resolveOpf({ ...emptyOpf(), date: "1997" }).publication?.edition?.date,
    ).toEqual({ year: 1997 })
  })

  it("omits the edition date when dc:date is unparseable", () => {
    expect(
      resolveOpf({ ...emptyOpf(), date: "sometime in 2024" }).publication,
    ).toBe(undefined)
  })

  it("keeps every title with the typing its refinements state", () => {
    const resolved = resolveOpf({
      ...emptyOpf(),
      titles: [
        { value: "Dune", id: "t1" },
        { value: "A Novel", id: "t2" },
        { value: "Herbert, Dune", id: "t3" },
      ],
      metas: [
        { property: "title-type", refines: "#t1", value: "main" },
        { property: "title-type", refines: "#t2", value: "Subtitle" },
        { property: "display-seq", refines: "#t2", value: "2" },
        { property: "title-type", refines: "#t3", value: "short" },
        { property: "file-as", refines: "#t3", value: "Dune" },
      ],
    })

    expect(mainTitle(resolved)).toBe("Dune")
    expect(resolved.titles).toEqual([
      { value: "Dune", type: "main" },
      { value: "A Novel", type: "subtitle", displaySeq: 2 },
      { value: "Herbert, Dune", type: "short", sortAs: "Dune" },
    ])
  })

  // EPUB 3: reading systems must take the first dc:title in document order as
  // the main title, whatever a later title-type says.
  it("keeps the first title as the main one when a later one claims main", () => {
    const resolved = resolveOpf({
      ...emptyOpf(),
      titles: [
        { value: "First", id: "t1" },
        { value: "Second", id: "t2" },
      ],
      metas: [{ property: "title-type", refines: "#t2", value: "main" }],
    })

    expect(mainTitle(resolved)).toBe("First")
    expect(resolved.titles).toEqual([
      { value: "First" },
      { value: "Second", type: "main" },
    ])
  })

  it("maps belongs-to-collection metas into belongsTo, series versus collection", () => {
    expect(
      resolveOpf({
        ...emptyOpf(),
        metas: [
          { property: "belongs-to-collection", id: "s1", value: "My Series" },
          { property: "collection-type", refines: "#s1", value: "series" },
          { property: "group-position", refines: "#s1", value: "3" },
          { property: "belongs-to-collection", id: "c1", value: "My Set" },
        ],
      }).belongsTo,
    ).toEqual({
      series: [{ name: "My Series", position: 3, positionLabel: "3" }],
      collection: [{ name: "My Set" }],
    })
  })

  it("identifies a collection from its dcterms:identifier refinement", () => {
    expect(
      resolveOpf({
        ...emptyOpf(),
        metas: [
          { property: "belongs-to-collection", id: "s1", value: "My Series" },
          { property: "collection-type", refines: "#s1", value: "series" },
          {
            property: "dcterms:identifier",
            refines: "#s1",
            id: "sid",
            value: "9780441013593",
          },
          {
            property: "identifier-type",
            refines: "#sid",
            scheme: "onix:codelist5",
            value: "15",
          },
        ],
      }).belongsTo,
    ).toEqual({
      series: [
        {
          name: "My Series",
          identifiers: [{ value: "9780441013593", scheme: "ISBN" }],
        },
      ],
    })
  })

  it("infers the scheme of a collection identifier stating no type", () => {
    expect(
      resolveOpf({
        ...emptyOpf(),
        metas: [
          { property: "belongs-to-collection", id: "c1", value: "My Set" },
          {
            property: "dcterms:identifier",
            refines: "#c1",
            value: "https://example.com/sets/1",
          },
        ],
      }).belongsTo?.collection,
    ).toEqual([
      {
        name: "My Set",
        identifiers: [{ value: "https://example.com/sets/1", scheme: "URL" }],
      },
    ])
  })

  it("keeps a group-position that is not a decimal as the position label only", () => {
    expect(
      resolveOpf({
        ...emptyOpf(),
        metas: [
          { property: "belongs-to-collection", id: "s1", value: "My Series" },
          { property: "collection-type", refines: "#s1", value: "series" },
          { property: "group-position", refines: "#s1", value: " 2.2.1 " },
        ],
      }).belongsTo,
    ).toEqual({
      series: [{ name: "My Series", positionLabel: "2.2.1" }],
    })
  })

  it("falls back to calibre series metas when no EPUB 3 series exists", () => {
    expect(
      resolveOpf({
        ...emptyOpf(),
        metas: [
          { name: "calibre:series", content: "My Series" },
          { name: "calibre:series_index", content: "2.5" },
        ],
      }).belongsTo,
    ).toEqual({
      series: [{ name: "My Series", position: 2.5, positionLabel: "2.5" }],
    })
  })

  it("prefers EPUB 3 series over the calibre pair", () => {
    expect(
      resolveOpf({
        ...emptyOpf(),
        metas: [
          { property: "belongs-to-collection", id: "s1", value: "Epub Series" },
          { property: "collection-type", refines: "#s1", value: "series" },
          { name: "calibre:series", content: "Calibre Series" },
        ],
      }).belongsTo,
    ).toEqual({
      series: [{ name: "Epub Series" }],
    })
  })

  it("copies every meta verbatim into properties", () => {
    const metas = [
      { property: "dcterms:modified", value: "2024-01-01T00:00:00Z" },
      { name: "calibre:rating", content: "8" },
    ]

    const resolved = resolveOpf({ ...emptyOpf(), metas })

    expect(resolved.properties).toEqual(metas)
    expect(resolved.properties).not.toBe(metas)
  })

  it("returns defensively-copied arrays", () => {
    const languages = ["en"]
    const result = resolveOpf({ ...emptyOpf(), languages })

    expect(result.languages).toEqual(["en"])
    expect(result.languages).not.toBe(languages)
  })
})
