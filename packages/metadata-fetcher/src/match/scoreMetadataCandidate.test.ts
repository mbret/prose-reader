import type { ResolvedMetadata } from "@prose-reader/archive-reader"
import { describe, expect, it } from "vitest"
import type { FetchMetadataInput } from "../types/fetchMetadataInput.ts"
import {
  DEFAULT_METADATA_MATCH_MIN_SCORE,
  scoreMetadataCandidate,
} from "./scoreMetadataCandidate.ts"

const score = (query: FetchMetadataInput, candidate: ResolvedMetadata) =>
  scoreMetadataCandidate(query, candidate)

describe("scoreMetadataCandidate", () => {
  it("scores 0 when the two sides have nothing comparable", () => {
    expect(
      score(
        { title: "Dune" },
        { publication: { edition: { publisher: "Ace" } } },
      ),
    ).toEqual({
      score: 0,
      signals: [],
    })
  })

  it("only compares fields both sides state", () => {
    const { signals } = score(
      { title: "Dune", publisher: "Ace" },
      { titles: [{ value: "Dune" }], numberOfPages: 412 },
    )

    expect(signals.map((signal) => signal.field)).toEqual(["title"])
  })

  it("pins the score to 1 on an agreeing ISBN, whatever else disagrees", () => {
    const result = score(
      {
        identifiers: [{ value: "9780441013593", scheme: "ISBN" }],
        title: "Doon",
        publisher: "Somebody",
      },
      {
        identifiers: [{ value: "9780441013593", scheme: "ISBN" }],
        titles: [{ value: "Dune" }],
        publication: { edition: { publisher: "Ace" } },
      },
    )

    expect(result.score).toBe(1)
    expect(result.signals).toContainEqual(
      expect.objectContaining({ field: "isbn", score: 1 }),
    )
  })

  it("matches the ISBN-10 of a book against the ISBN-13 of a record", () => {
    expect(
      score(
        { identifiers: [{ value: "0441013597", scheme: "ISBN" }] },
        { identifiers: [{ value: "9780441013593", scheme: "ISBN" }] },
      ).score,
    ).toBe(1)
  })

  it("rejects a candidate whose ISBN contradicts, however well the rest agrees", () => {
    // the wrong edition of the right book: same title, same author, different
    // ISBN. A weighted average would land at ~0.57 and be accepted.
    const result = score(
      {
        identifiers: [{ value: "9780441013593", scheme: "ISBN" }],
        title: "Dune",
        authors: ["Frank Herbert"],
      },
      {
        identifiers: [{ value: "9780345391803", scheme: "ISBN" }],
        titles: [{ value: "Dune" }],
        contributors: [{ name: "Frank Herbert", roles: ["author"] }],
      },
    )

    expect(result.score).toBe(0)
    // the evidence is still there for a consumer offering a manual pick
    expect(result.signals).toContainEqual(
      expect.objectContaining({ field: "title", score: 1 }),
    )
  })

  it("matches ISBNs however they were typed", () => {
    const hyphenated = score(
      { identifiers: [{ value: "978-0-441-01359-3", scheme: "ISBN" }] },
      { identifiers: [{ value: "9780441013593", scheme: "ISBN" }] },
    )

    expect(hyphenated.score).toBe(1)
    expect(hyphenated.signals.map(({ field }) => field)).toEqual(["isbn"])
    expect(
      score(
        { identifiers: [{ value: "ISBN 0-441-01359-7", scheme: "ISBN" }] },
        { identifiers: [{ value: "9780441013593", scheme: "ISBN" }] },
      ).score,
    ).toBe(1)
  })

  it("recognizes an inverted author name", () => {
    const { signals } = score(
      {
        title: "Dune",
        authors: ["Herbert, Frank"],
      },
      {
        titles: [{ value: "Dune" }],
        contributors: [{ name: "Frank Herbert", roles: ["author"] }],
      },
    )

    expect(signals).toContainEqual(
      expect.objectContaining({ field: "authors", score: 1 }),
    )
  })

  it("reports what it compared, for display", () => {
    const { signals } = score(
      { title: "Dune" },
      {
        titles: [{ value: "Dune: Messiah" }],
        publication: { edition: { publisher: "Ace" } },
      },
    )

    expect(signals[0]).toMatchObject({
      field: "title",
      query: "Dune",
      candidate: "Dune: Messiah",
    })
  })

  it("compares a book's joined title against a catalog's split one", () => {
    const candidate: ResolvedMetadata = {
      titles: [{ value: "Dune" }, { value: "A Novel", type: "subtitle" }],
    }
    const { signals } = score({ title: "Dune: A Novel" }, candidate)

    expect(signals[0]).toMatchObject({
      field: "title",
      score: 1,
      candidate: "Dune: A Novel",
    })
    // the comparison string is never written back onto the candidate
    expect(candidate.titles).toEqual([
      { value: "Dune" },
      { value: "A Novel", type: "subtitle" },
    ])
  })

  it("does not let the bare title launder a conflicting volume number", () => {
    // "Irina" alone agrees with the query, but the catalog says this record is
    // Vol. 1 and the query asks for Vol. 2 — the shorter form must not win.
    const result = score(
      { title: "Irina: The Vampire Cosmonaut Vol. 2" },
      {
        titles: [
          { value: "Irina" },
          {
            value: "The Vampire Cosmonaut (Light Novel) Vol. 1",
            type: "subtitle",
          },
        ],
      },
    )

    expect(result.signals[0]).toMatchObject({ field: "title", score: 0 })
    expect(result.score).toBe(0)
  })

  it("reads a stated volume number against the candidate's series position", () => {
    const wrongVolume = score(
      { title: "BLAME! Vol. 2" },
      {
        titles: [{ value: "BLAME!" }],
        belongsTo: {
          series: [
            {
              identifiers: [{ value: "z5f3Gg", scheme: "GoogleBooks" }],
              position: 1,
            },
          ],
        },
      },
    )
    const rightVolume = score(
      { title: "BLAME! Vol. 2" },
      {
        titles: [{ value: "BLAME!" }],
        belongsTo: { series: [{ position: 2 }] },
      },
    )

    expect(wrongVolume.signals[0]).toMatchObject({ field: "title", score: 0 })
    expect(rightVolume.signals[0]?.score).toBeGreaterThan(0.5)
  })

  it.each([
    "Blame v02 [Nihei] (Glenat)",
    "Blame v02",
    "Blame T02",
    "Blame Tome 02",
    "Blame vol 2",
    "BLAME! Vol. 2",
    "Blame_v02_[Nihei]_(Glenat)",
    "Blame (v02)",
    "Blame [T02] (Glenat)",
    "Blame (Vol. 2) [Glenat]",
  ])("accepts volume 2 only for %s", (title) => {
    const scoreAtPosition = (position: number) =>
      score(
        { title },
        {
          titles: [{ value: "BLAME!" }],
          belongsTo: { series: [{ position }] },
        },
      ).score

    expect(scoreAtPosition(2)).toBeGreaterThanOrEqual(
      DEFAULT_METADATA_MATCH_MIN_SCORE,
    )
    expect(scoreAtPosition(3)).toBe(0)
  })

  it.each([
    ["Dune v5.0", "Dune", 1],
    ["Dune (v5.0)", "Dune", 1],
    ["Batman v2 012 (2011)", "Batman", 12],
    ["Naruto 03", "Naruto", 5],
    ["Aktion T4", "Aktion T4", 1],
  ])("accepts %s for %s at position %d", (title, candidateTitle, position) => {
    expect(
      score(
        { title },
        {
          titles: [{ value: candidateTitle }],
          belongsTo: { series: [{ position }] },
        },
      ).score,
    ).toBeGreaterThan(DEFAULT_METADATA_MATCH_MIN_SCORE)
  })

  it("ranks a candidate that states the query's tag above one that does not", () => {
    const scoreAgainst = (value: string) =>
      score({ title: "Dune (Graphic Novel)" }, { titles: [{ value }] }).score

    expect(scoreAgainst("Dune (Graphic Novel)")).toBe(1)
    expect(scoreAgainst("Dune")).toBe(0.95)
  })

  it("keeps a tag that the candidate states and the query does not", () => {
    expect(
      score({ title: "Dune" }, { titles: [{ value: "Dune (Graphic Novel)" }] })
        .score,
    ).toBeLessThan(DEFAULT_METADATA_MATCH_MIN_SCORE)
  })

  it("leaves an unnumbered query alone whatever the series position", () => {
    expect(
      score(
        { title: "BLAME!" },
        {
          titles: [{ value: "BLAME!" }],
          belongsTo: { series: [{ position: 6 }] },
        },
      ).signals[0]?.score,
    ).toBe(1)
  })

  it("keeps the plain title when it compares better than the composed one", () => {
    const { signals } = score(
      { title: "Dune" },
      {
        titles: [
          { value: "Dune" },
          { value: "The Graphic Novel", type: "subtitle" },
        ],
      },
    )

    expect(signals[0]).toMatchObject({ score: 1, candidate: "Dune" })
  })

  it("tolerates a near publication year and a near page count", () => {
    const near = score(
      {
        publishedYear: 1965,
        numberOfPages: 412,
      },
      {
        publication: { original: { date: { year: 1966 } } },
        numberOfPages: 400,
      },
    )
    const far = score(
      {
        publishedYear: 1965,
        numberOfPages: 412,
      },
      {
        publication: { original: { date: { year: 2011 } } },
        numberOfPages: 90,
      },
    )

    expect(near.score).toBeGreaterThan(0.5)
    expect(far.score).toBe(0)
  })

  it("counts a shared identifier, and ignores same-value different-scheme ones", () => {
    const shared = score(
      { identifiers: [{ value: "OL45883W", scheme: "OpenLibrary" }] },
      { identifiers: [{ value: "ol45883w", scheme: "openlibrary" }] },
    )
    const clashing = score(
      { identifiers: [{ value: "12345", scheme: "DOI" }] },
      { identifiers: [{ value: "12345", scheme: "ISBN" }] },
    )

    expect(shared.score).toBe(1)
    expect(clashing.score).toBe(0)
  })

  it("makes a provider-confirmed shared identifier decisive", () => {
    const result = score(
      {
        title: "A locally edited title",
        identifiers: [
          { value: "http://www.gutenberg.org/78139", scheme: "URL" },
        ],
      },
      {
        titles: [{ value: "The catalog title" }],
        identifiers: [
          { value: "http://www.gutenberg.org/78139", scheme: "URL" },
          { value: "78139", scheme: "ProjectGutenberg" },
        ],
      },
    )

    expect(result.score).toBe(1)
    expect(result.signals).toContainEqual(
      expect.objectContaining({ field: "identifiers", score: 1 }),
    )
  })

  it("makes a matching Google Books volume id decisive, however its scheme is spelled", () => {
    const result = score(
      {
        title: "A local title",
        identifiers: [{ value: "zyTCAlFPjgYC", scheme: "GoogleBooks" }],
      },
      {
        titles: [{ value: "The catalog title" }],
        identifiers: [{ value: "zyTCAlFPjgYC", scheme: "googlebooks" }],
      },
    )

    expect(result.score).toBe(1)
    expect(result.signals).toContainEqual(
      expect.objectContaining({ field: "identifiers", score: 1 }),
    )
  })

  it("does not equate Google Books volume ids that differ only in case", () => {
    const result = score(
      {
        title: "Dune",
        identifiers: [
          {
            value: "https://books.google.com/books?id=zytcalfpjgyc",
            scheme: "URL",
          },
        ],
      },
      {
        titles: [{ value: "Neuromancer" }],
        identifiers: [{ value: "zyTCAlFPjgYC", scheme: "GoogleBooks" }],
      },
    )

    expect(result.signals).toContainEqual(
      expect.objectContaining({ field: "identifiers", score: 0 }),
    )
    expect(result.score).toBeLessThan(0.5)
  })

  it("compares DOIs regardless of case, which the DOI system ignores", () => {
    const result = score(
      {
        title: "A local title",
        identifiers: [{ value: "10.1000/ABC.123", scheme: "DOI" }],
      },
      {
        titles: [{ value: "The catalog title" }],
        identifiers: [
          { value: "https://doi.org/10.1000/abc.123", scheme: "URL" },
        ],
      },
    )

    expect(result.score).toBe(1)
  })

  it("does not scope an identifier to a blank scheme", () => {
    const result = score(
      {
        title: "Dune",
        identifiers: [{ value: "catalog-42", scheme: "" }],
      },
      {
        titles: [{ value: "Neuromancer" }],
        identifiers: [{ value: "catalog-42", scheme: "  " }],
      },
    )

    expect(result.signals.map((signal) => signal.field)).toEqual(["title"])
    expect(result.score).toBeLessThan(0.5)
  })

  it("makes a Gutenberg URL agree, decisively, with a ProjectGutenberg id", () => {
    const result = score(
      {
        title: "A locally edited title",
        identifiers: [
          { value: "http://www.gutenberg.org/78139", scheme: "URL" },
        ],
      },
      {
        titles: [{ value: "The catalog title" }],
        identifiers: [{ value: "78139", scheme: "ProjectGutenberg" }],
      },
    )

    expect(result.score).toBe(1)
    expect(result.signals).toContainEqual(
      expect.objectContaining({
        field: "identifiers",
        score: 1,
        query: "URL:http://www.gutenberg.org/78139",
        candidate: "ProjectGutenberg:78139",
      }),
    )
  })

  it("scores a different id of the same catalog as a disagreement, not a contradiction", () => {
    const result = score(
      {
        title: "Dune",
        identifiers: [{ value: "zyTCAlFPjgYC", scheme: "GoogleBooks" }],
      },
      {
        titles: [{ value: "Dune" }],
        identifiers: [{ value: "B1hSG45JCX4C", scheme: "GoogleBooks" }],
      },
    )

    expect(result.signals).toContainEqual(
      expect.objectContaining({ field: "identifiers", score: 0 }),
    )
    expect(result.score).toBeGreaterThan(0)
    expect(result.score).toBeLessThan(1)
  })

  it("does not compare an Unknown value against a catalog id, even an equal one", () => {
    const result = score(
      {
        title: "Dune",
        identifiers: [{ value: "78139", scheme: "Unknown" }],
      },
      {
        titles: [{ value: "Neuromancer" }],
        identifiers: [{ value: "78139", scheme: "ProjectGutenberg" }],
      },
    )

    expect(result.signals.map((signal) => signal.field)).toEqual(["title"])
  })

  it.each(["UUID", "Unknown"])(
    "does not compare an EPUB urn:uuid stated as %s with a catalog's own id",
    (scheme) => {
      const query: FetchMetadataInput = {
        title: "Dune",
        authors: ["Frank Herbert"],
        identifiers: [
          { value: "urn:uuid:5b1a4ef0-3c4e-4a3c-9a59-3f1c1c7c0d11", scheme },
        ],
      }
      const candidate: ResolvedMetadata = {
        titles: [{ value: "Dune Messiah" }],
        contributors: [{ name: "Frank Herbert", roles: ["author"] }],
        identifiers: [{ value: "B1hSG45JCX4C", scheme: "GoogleBooks" }],
      }

      const result = score(query, candidate)

      expect(result.signals.map((signal) => signal.field)).toEqual([
        "title",
        "authors",
      ])
      expect(result).toEqual(
        score({ ...query, identifiers: undefined }, candidate),
      )
    },
  )

  it("compares one UUID in every spelling and case", () => {
    const uuid = "5b1a4ef0-3c4e-4a3c-9a59-3f1c1c7c0d11"

    for (const [queryIdentifier, candidateIdentifier] of [
      [
        { value: `urn:uuid:${uuid}`, scheme: "UUID" },
        { value: uuid, scheme: "UUID" },
      ],
      [
        { value: `urn:uuid:${uuid.toUpperCase()}`, scheme: "UUID" },
        { value: `urn:uuid:${uuid}`, scheme: "UUID" },
      ],
      [
        { value: `urn:uuid:${uuid}`, scheme: "Unknown" },
        { value: uuid, scheme: "uuid" },
      ],
    ] as const) {
      const result = score(
        { title: "A local title", identifiers: [queryIdentifier] },
        {
          titles: [{ value: "The catalog title" }],
          identifiers: [candidateIdentifier],
        },
      )

      expect(result.signals).toContainEqual(
        expect.objectContaining({ field: "identifiers", score: 1 }),
      )
      expect(result.score).toBe(1)
    }
  })

  it("compares a URN's percent-encoded octets whatever their case", () => {
    const result = score(
      {
        title: "A local title",
        identifiers: [{ value: "urn:example:a123%2Cz456", scheme: "URN" }],
      },
      {
        titles: [{ value: "The catalog title" }],
        identifiers: [{ value: "urn:example:a123%2cz456", scheme: "URN" }],
      },
    )

    expect(result.score).toBe(1)
  })

  it("does not scope a URN whose scheme is blank", () => {
    for (const value of [
      "urn:nbn:de:101:1-2011",
      "urn:uuid:5b1a4ef0-3c4e-4a3c-9a59-3f1c1c7c0d11",
    ]) {
      const result = score(
        { title: "Dune", identifiers: [{ value, scheme: " " }] },
        {
          titles: [{ value: "Neuromancer" }],
          identifiers: [{ value, scheme: "URN" }],
        },
      )

      expect(result.signals.map((signal) => signal.field)).toEqual(["title"])
    }
  })

  it("scopes a URN by the namespace it names", () => {
    const nbn = { value: "urn:nbn:de:101:1-2011", scheme: "URN" }
    const titled = (identifiers: ResolvedMetadata["identifiers"]) => ({
      titles: [{ value: "Dune" }],
      identifiers,
    })

    expect(
      score(
        { title: "Dune", identifiers: [nbn] },
        titled([{ value: "urn:issn:0167-6423", scheme: "URN" }]),
      ).signals.map((signal) => signal.field),
    ).toEqual(["title"])
    expect(
      score(
        { title: "Neuromancer", identifiers: [nbn] },
        titled([{ value: "URN:NBN:de:101:1-2011", scheme: "Unknown" }]),
      ).score,
    ).toBe(1)
    expect(
      score(
        { title: "Dune", identifiers: [nbn] },
        titled([{ value: "urn:nbn:de:101:1-2012", scheme: "URN" }]),
      ).signals,
    ).toContainEqual(
      expect.objectContaining({ field: "identifiers", score: 0 }),
    )
  })

  it("does not compare identifiers of disjoint provider id spaces", () => {
    const result = score(
      {
        title: "Dune",
        identifiers: [{ value: "one", scheme: "CatalogA" }],
      },
      {
        titles: [{ value: "Dune" }],
        identifiers: [
          { value: "two", scheme: "CatalogB" },
          { value: "/works/OL893415W", scheme: "OpenLibrary" },
        ],
      },
    )

    expect(result.signals.map((signal) => signal.field)).toEqual(["title"])
    expect(result.score).toBe(1)
  })

  it("shows only the identifiers it compared", () => {
    const result = score(
      {
        identifiers: [
          { value: "urn:uuid:5b1a4ef0", scheme: "Unknown" },
          { value: "OL893415W", scheme: "OpenLibrary" },
        ],
      },
      {
        identifiers: [
          { value: "zyTCAlFPjgYC", scheme: "GoogleBooks" },
          { value: "/works/OL893415W", scheme: "OpenLibrary" },
        ],
      },
    )

    expect(result.signals).toEqual([
      expect.objectContaining({
        field: "identifiers",
        score: 1,
        query: "OpenLibrary:OL893415W",
        candidate: "OpenLibrary:/works/OL893415W",
      }),
    ])
  })

  it("compares languages on their primary subtag", () => {
    const { signals } = score({ languages: ["en-US"] }, { languages: ["en"] })

    expect(signals).toContainEqual(
      expect.objectContaining({ field: "languages", score: 1 }),
    )
  })

  it("weight-averages the comparable fields", () => {
    const result = score(
      { title: "Dune", publisher: "Ace" },
      {
        titles: [{ value: "Dune" }],
        publication: { edition: { publisher: "Chilton Books" } },
      },
    )

    // a perfect title (weight .8) barely dented by a different publisher
    // (weight .15) — an edition detail must not sink a convincing match
    expect(result.score).toBeGreaterThan(0.8)
    expect(result.score).toBeLessThan(1)
  })

  it("compares a published year with either candidate publication scope", () => {
    const result = score(
      {
        title: "Dune",
        publishedYear: 1965,
      },
      {
        titles: [{ value: "Dune" }],
        publication: { edition: { date: { year: 1965 } } },
      },
    )

    expect(result.signals.map((signal) => signal.field)).toEqual([
      "title",
      "publishedYear",
    ])
  })

  it("uses the best publication evidence from a rich candidate", () => {
    const result = score(
      { publisher: "Ace", publishedYear: 2005 },
      {
        publication: {
          original: { publisher: "Chilton Books", date: { year: 1965 } },
          edition: { publisher: "Ace", date: { year: 2005 } },
        },
      },
    )

    expect(result.signals).toEqual([
      expect.objectContaining({
        field: "publisher",
        score: 1,
        candidate: "Ace",
      }),
      expect.objectContaining({
        field: "publishedYear",
        score: 1,
        candidate: "2005",
      }),
    ])
  })

  it("rejects a fuzzy catalog hit that names a different volume", () => {
    const result = score(
      {
        title: "Wilhelm Meister's apprenticeship and travels, vol. 2 of 2",
        authors: ["Goethe, Johann Wolfgang von"],
        identifiers: [
          {
            value: "http://www.gutenberg.org/78139",
            scheme: "URL",
          },
        ],
        languages: ["en"],
        publishedYear: 2026,
        publisher: "Project Gutenberg",
      },
      {
        titles: [
          {
            value:
              "Wilhelm Meister's Apprenticeship and Travels, Vol. I (of 2)",
          },
        ],
        contributors: [
          { name: "Johann Wolfgang von Goethe", roles: ["author"] },
        ],
        identifiers: [{ value: "/works/OL40566043W", scheme: "OpenLibrary" }],
        languages: ["en"],
        publication: {
          original: { date: { year: 1821 } },
          edition: {
            date: { year: 2015 },
            publisher: "CreateSpace Independent Publishing Platform",
          },
        },
      },
    )

    expect(result.score).toBeLessThan(0.5)
    expect(result.signals).toContainEqual(
      expect.objectContaining({ field: "title", score: 0 }),
    )
  })
})
