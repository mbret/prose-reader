import { describe, expect, it } from "vitest"
import {
  parseGoogleBooksVolume,
  parseGoogleBooksVolumesResponse,
} from "./parse.ts"
import {
  GOOGLE_BOOKS_MAX_SUBJECTS,
  googleBooksCoverUrl,
  googleBooksVolumeUrl,
  resolveGoogleBooksVolume,
} from "./resolve.ts"

describe("Google Books parsing", () => {
  it("reads the useful fields from a volumes response", () => {
    expect(
      parseGoogleBooksVolumesResponse({
        totalItems: 1,
        items: [
          {
            id: "zyTCAlFPjgYC",
            volumeInfo: {
              title: "Dune",
              authors: ["Frank Herbert"],
              pageCount: 412,
              industryIdentifiers: [
                { type: "ISBN_13", identifier: "9780441013593" },
              ],
            },
          },
        ],
      }),
    ).toEqual([
      {
        id: "zyTCAlFPjgYC",
        volumeInfo: {
          title: "Dune",
          authors: ["Frank Herbert"],
          pageCount: 412,
          industryIdentifiers: [
            { type: "ISBN_13", identifier: "9780441013593" },
          ],
        },
      },
    ])
  })

  it("reads an unexpected payload as nothing found", () => {
    expect(parseGoogleBooksVolumesResponse(undefined)).toEqual([])
    expect(parseGoogleBooksVolumesResponse({ items: "nope" })).toEqual([])
    expect(parseGoogleBooksVolume({ volumeInfo: "nope" })).toBeUndefined()
  })

  it("drops malformed nested values instead of trusting third-party JSON", () => {
    expect(
      parseGoogleBooksVolume({
        id: 42,
        volumeInfo: {
          title: " Dune ",
          authors: ["Frank Herbert", null, "  "],
          pageCount: "412",
          industryIdentifiers: [
            { type: "ISBN_13", identifier: "9780441013593" },
            { type: "ISBN_10", identifier: null },
          ],
        },
      }),
    ).toEqual({
      volumeInfo: {
        title: "Dune",
        authors: ["Frank Herbert"],
        industryIdentifiers: [{ type: "ISBN_13", identifier: "9780441013593" }],
      },
    })
  })
})

describe("resolveGoogleBooksVolume", () => {
  it("normalizes a volume into the cross-format vocabulary", () => {
    expect(
      resolveGoogleBooksVolume({
        id: "zyTCAlFPjgYC",
        volumeInfo: {
          title: "Dune",
          subtitle: "A Novel",
          authors: ["Frank Herbert"],
          publisher: "Ace",
          publishedDate: "2005-08-02",
          description: "<p>A desert epic.</p>",
          industryIdentifiers: [
            { type: "ISBN_10", identifier: "0441013597" },
            { type: "ISBN_13", identifier: "9780441013593" },
          ],
          pageCount: 412,
          categories: ["Fiction", "Science fiction"],
          averageRating: 4.5,
          ratingsCount: 128,
          language: "en",
          imageLinks: {
            thumbnail:
              "http://books.google.com/books/content?id=zyTCAlFPjgYC&printsec=frontcover&img=1&zoom=1&edge=curl&source=gbs_api",
          },
        },
      }),
    ).toEqual({
      titles: [{ value: "Dune" }, { value: "A Novel", type: "subtitle" }],
      description: "<p>A desert epic.</p>",
      publication: {
        edition: {
          date: { year: 2005, month: 8, day: 2 },
          publisher: "Ace",
        },
      },
      languages: ["en"],
      subjects: ["Fiction", "Science fiction"],
      contributors: [{ name: "Frank Herbert", roles: ["author"] }],
      numberOfPages: 412,
      aggregateRating: { value: 4.5, count: 128 },
      identifiers: [
        { value: "zyTCAlFPjgYC", scheme: "GoogleBooks" },
        { value: "0441013597", scheme: "ISBN" },
        { value: "9780441013593", scheme: "ISBN" },
      ],
      cover: {
        uri: "https://books.google.com/books/content?id=zyTCAlFPjgYC&printsec=frontcover&img=1&zoom=1&source=gbs_api&fife=w1280",
        confidence: "derived",
      },
    })
  })

  it("uses the confirmed ISBN when Google omits industry identifiers", () => {
    expect(
      resolveGoogleBooksVolume(
        { id: "zyTCAlFPjgYC", volumeInfo: { title: "Dune" } },
        { matchedIsbn: "978-0-441-01359-3" },
      ),
    ).toMatchObject({
      identifiers: expect.arrayContaining([
        { value: "978-0-441-01359-3", scheme: "ISBN" },
      ]),
    })
  })

  it("keeps the provider's title verbatim and the series number as data", () => {
    const resolved = resolveGoogleBooksVolume({
      id: "Ebb6DQAAQBAJ",
      volumeInfo: {
        title: "BLAME!",
        seriesInfo: {
          volumeSeries: [{ seriesId: "z5f3GgAAABA5jM", orderNumber: 1 }],
        },
      },
    })

    expect(resolved.titles).toEqual([{ value: "BLAME!" }])
    expect(resolved.belongsTo).toEqual({
      series: [
        {
          identifiers: [{ value: "z5f3GgAAABA5jM", scheme: "GoogleBooks" }],
          position: 1,
        },
      ],
    })
  })

  it("labels the position with Google's display number and keeps the book type", () => {
    const volume = parseGoogleBooksVolume({
      id: "zM-vZ-JiSFYC",
      volumeInfo: {
        title: "The Hunger Games Trilogy",
        seriesInfo: {
          kind: "books#volume_series_info",
          shortSeriesBookTitle: "The Hunger Games Trilogy",
          bookDisplayNumber: "1",
          volumeSeries: [
            {
              seriesId: "-zTYFwAAABAiIM",
              seriesBookType: "OMNIBUS",
              orderNumber: 1,
            },
          ],
        },
      },
    })

    expect(
      volume !== undefined && resolveGoogleBooksVolume(volume).belongsTo,
    ).toEqual({
      series: [
        {
          identifiers: [{ value: "-zTYFwAAABAiIM", scheme: "GoogleBooks" }],
          position: 1,
          positionLabel: "1",
          bookType: "omnibus",
        },
      ],
    })
  })

  it.each([
    ["ISSUE", "issue"],
    ["COLLECTED_EDITION", "collectedEdition"],
    ["OMNIBUS", "omnibus"],
    ["SPECIAL_EDITION", "SPECIAL_EDITION"],
  ])("resolves the series book type %s as %s", (seriesBookType, bookType) => {
    expect(
      resolveGoogleBooksVolume({
        volumeInfo: {
          seriesInfo: {
            volumeSeries: [{ seriesId: "X6qZGgAAABDHsM", seriesBookType }],
          },
        },
      }).belongsTo?.series?.[0]?.bookType,
    ).toBe(bookType)
  })

  it("leaves the positions unlabelled when the volume is in several series", () => {
    expect(
      resolveGoogleBooksVolume({
        volumeInfo: {
          seriesInfo: {
            bookDisplayNumber: "3",
            volumeSeries: [
              { seriesId: "main", orderNumber: 3 },
              { seriesId: "event", orderNumber: 7 },
            ],
          },
        },
      }).belongsTo?.series,
    ).toEqual([
      {
        identifiers: [{ value: "main", scheme: "GoogleBooks" }],
        position: 3,
      },
      {
        identifiers: [{ value: "event", scheme: "GoogleBooks" }],
        position: 7,
      },
    ])
  })

  it("keeps the subtitle as its own title rather than joining it", () => {
    const resolved = resolveGoogleBooksVolume({
      volumeInfo: { title: "Dune", subtitle: "A Novel" },
    })

    expect(resolved.titles).toEqual([
      { value: "Dune" },
      { value: "A Novel", type: "subtitle" },
    ])
  })

  it("states no series when Google identifies none", () => {
    expect(
      resolveGoogleBooksVolume({ volumeInfo: { title: "Dune" } }).belongsTo,
    ).toBeUndefined()
  })

  it("prefers the largest cover and rejects non-HTTP URLs", () => {
    expect(
      googleBooksCoverUrl({
        thumbnail: "https://books.google.com/small?zoom=1",
        large: "http://books.google.com/large?zoom=4",
      }),
    ).toBe("https://books.google.com/large?zoom=4")
    expect(
      googleBooksCoverUrl({ large: "data:image/jpeg;base64,x" }),
    ).toBeUndefined()
    expect(
      googleBooksCoverUrl({
        large: "data:image/jpeg;base64,x",
        thumbnail: "http://books.google.com/small?zoom=1",
      }),
    ).toBe("https://books.google.com/small?zoom=1&fife=w1280")
  })

  it("drops the page curl and keeps every other parameter as Google wrote it", () => {
    const extraLarge =
      "http://books.google.com/books/publisher/content?id=0efCDwAAQBAJ&printsec=frontcover&img=1&zoom=6&edge=curl&imgtk=AFLRE73vqRZG_RcTeA7ka3WthIRzpYDjhKBZp1fm4h_97kYFPt70ayYBx2NEDqO7W97a3eALZt6nts2EMwD5Ak8_30MNfaMNo0gmbgANvsa35OiD3XdyVdRmxjN2rJtbciBf46PTKbM3&source=gbs_api"

    expect(
      googleBooksCoverUrl({
        thumbnail:
          "http://books.google.com/books/publisher/content?id=0efCDwAAQBAJ&printsec=frontcover&img=1&zoom=1&edge=curl&source=gbs_api",
        extraLarge,
      }),
    ).toBe(
      "https://books.google.com/books/publisher/content?id=0efCDwAAQBAJ&printsec=frontcover&img=1&zoom=6&imgtk=AFLRE73vqRZG_RcTeA7ka3WthIRzpYDjhKBZp1fm4h_97kYFPt70ayYBx2NEDqO7W97a3eALZt6nts2EMwD5Ak8_30MNfaMNo0gmbgANvsa35OiD3XdyVdRmxjN2rJtbciBf46PTKbM3&source=gbs_api",
    )
    // serializing the query again would turn `~` into `%7E` and `%2b` into `%2B`
    expect(
      googleBooksCoverUrl({
        thumbnail:
          "https://books.google.com/books/content?edge=curl&imgtk=a~b%2bc&zoom=1",
      }),
    ).toBe(
      "https://books.google.com/books/content?imgtk=a~b%2bc&zoom=1&fife=w1280",
    )
    expect(
      googleBooksCoverUrl({
        thumbnail: "https://books.google.com/books/content?zoom=1&edge=flat",
      }),
    ).toBe("https://books.google.com/books/content?zoom=1&edge=flat&fife=w1280")
  })

  it("asks for the thumbnail at 1,280 px wide and keeps its zoom", () => {
    // any other zoom serves "image not available" for this catalog-only volume
    expect(
      googleBooksCoverUrl({
        smallThumbnail:
          "http://books.google.com/books/content?id=k028AAAACAAJ&printsec=frontcover&img=1&zoom=5&edge=curl&source=gbs_api",
        thumbnail:
          "http://books.google.com/books/content?id=k028AAAACAAJ&printsec=frontcover&img=1&zoom=1&edge=curl&source=gbs_api",
      }),
    ).toBe(
      "https://books.google.com/books/content?id=k028AAAACAAJ&printsec=frontcover&img=1&zoom=1&source=gbs_api&fife=w1280",
    )
  })

  it("takes another link as Google wrote it when there is no thumbnail", () => {
    // 1,280 px from the thumbnail beats the 575 px of `medium`
    expect(
      googleBooksCoverUrl({
        thumbnail: "http://books.google.com/content?zoom=1",
        medium: "http://books.google.com/content?zoom=3",
      }),
    ).toBe("https://books.google.com/content?zoom=1&fife=w1280")
    expect(
      googleBooksCoverUrl({
        smallThumbnail: "http://books.google.com/content?zoom=5&edge=curl",
        medium: "http://books.google.com/content?zoom=3&edge=curl",
      }),
    ).toBe("https://books.google.com/content?zoom=3")
    expect(
      googleBooksCoverUrl({
        smallThumbnail: "http://books.google.com/content?zoom=5&edge=curl",
      }),
    ).toBe("https://books.google.com/content?zoom=5")
  })

  it("falls back through the candidate page links", () => {
    expect(
      googleBooksVolumeUrl({
        id: "zyTCAlFPjgYC",
        volumeInfo: {
          canonicalVolumeLink: "javascript:alert(1)",
          infoLink: "http://books.google.com/books?id=zyTCAlFPjgYC",
        },
      }),
    ).toBe("https://books.google.com/books?id=zyTCAlFPjgYC")
  })

  it("caps and deduplicates subjects", () => {
    const categories = Array.from(
      { length: GOOGLE_BOOKS_MAX_SUBJECTS + 10 },
      (_, index) => `subject ${index}`,
    )

    expect(
      resolveGoogleBooksVolume({
        volumeInfo: { categories: [categories[0] ?? "", ...categories] },
      }).subjects,
    ).toHaveLength(GOOGLE_BOOKS_MAX_SUBJECTS)
  })

  it("keeps a rating Google states without a count", () => {
    expect(
      resolveGoogleBooksVolume({ volumeInfo: { averageRating: 3 } })
        .aggregateRating,
    ).toEqual({ value: 3 })
  })

  it("states no rating from a count alone", () => {
    expect(
      resolveGoogleBooksVolume({ volumeInfo: { ratingsCount: 128 } })
        .aggregateRating,
    ).toBeUndefined()
  })

  it("stays sparse for an empty volume", () => {
    expect(resolveGoogleBooksVolume({})).toEqual({})
  })
})
