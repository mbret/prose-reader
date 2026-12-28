import { describe, expect, it } from "vitest"
import type { KnownMetadataIdentifierScheme } from "../types/resolvedMetadata.ts"
import { identifierValue } from "./identifierValues.ts"
import { inferIdentifierScheme } from "./inferIdentifierScheme.ts"

describe("inferIdentifierScheme", () => {
  it("reads an absolute http(s) link as a URL", () => {
    expect(inferIdentifierScheme("https://example.com/book")).toBe("URL")
    expect(inferIdentifierScheme(" http://example.com ")).toBe("URL")
  })

  it("declines a link with no host, and other URI schemes", () => {
    expect(inferIdentifierScheme("https://")).toBe("Unknown")
    expect(inferIdentifierScheme("url:http://example.com/1")).toBe("Unknown")
  })

  it("reads a URN as the scheme its namespace names", () => {
    expect(
      inferIdentifierScheme("urn:uuid:A1B0D67E-2E81-4DF5-9E67-A64CBE366809"),
    ).toBe("UUID")
    expect(
      inferIdentifierScheme(" URN:UUID:a1b0d67e-2e81-4df5-9e67-a64cbe366809 "),
    ).toBe("UUID")
    expect(inferIdentifierScheme("urn:nbn:de:101:1-2011")).toBe("URN")
    expect(inferIdentifierScheme("urn:issn:1234-5678")).toBe("URN")
  })

  it("reads a URN whose namespace does not hold its value as a plain URN", () => {
    expect(inferIdentifierScheme("urn:uuid:abc")).toBe("URN")
    expect(inferIdentifierScheme("urn:isbn:123")).toBe("URN")
    expect(
      inferIdentifierScheme("urn:isbn:df2ff42a-d9c6-4bf0-b362-9f6132942570"),
    ).toBe("URN")
  })

  it("reads every part RFC 8141 allows in a URN", () => {
    expect(inferIdentifierScheme("urn:example:a%2Fb/c:d@e")).toBe("URN")
    expect(inferIdentifierScheme("urn:example:a123?+r?=q#f/?")).toBe("URN")
  })

  it("declines what RFC 8141 does not call a URN", () => {
    expect(inferIdentifierScheme("urn:")).toBe("Unknown")
    expect(inferIdentifierScheme("urn:uuid:")).toBe("Unknown")
    expect(inferIdentifierScheme("urn:x:catalog")).toBe("Unknown")
    expect(inferIdentifierScheme("urn:-uuid:abc")).toBe("Unknown")
    expect(inferIdentifierScheme("urn:example:%zz")).toBe("Unknown")
    expect(inferIdentifierScheme("urn:example:[x]")).toBe("Unknown")
    expect(inferIdentifierScheme("urn:example:💩")).toBe("Unknown")
    expect(inferIdentifierScheme("urn:example:a?b")).toBe("Unknown")
    expect(inferIdentifierScheme("urn:uuid:[x]")).toBe("Unknown")
  })

  it("never reads a malformed URN as a barcode", () => {
    // braces and brackets are not URN characters
    expect(
      inferIdentifierScheme("urn:uuid:{df2ff42a-d9c6-4bf0-b362-9f6132942570}"),
    ).toBe("Unknown")
    expect(inferIdentifierScheme("urn:isbn:[978-3-16-148410-0]")).toBe(
      "Unknown",
    )
  })

  it("reads a UUID as a UUID, bare or in braces", () => {
    expect(inferIdentifierScheme("a1b0d67e-2e81-4df5-9e67-a64cbe366809")).toBe(
      "UUID",
    )
    expect(
      inferIdentifierScheme("{A1B0D67E-2E81-4DF5-9E67-A64CBE366809}"),
    ).toBe("UUID")
  })

  it("never reads a UUID's digit runs as an ISBN or a GTIN", () => {
    // `…-9f6132942570` holds the ten digits `6132942570`, an ISBN-10 by length,
    // and the other's digits alone are fourteen, a GTIN-14 by length
    for (const uuid of [
      "df2ff42a-d9c6-4bf0-b362-9f6132942570",
      "ca5bdfca-db4a-4ec6-8e49-111be5e9bd45",
    ]) {
      expect(inferIdentifierScheme(uuid)).toBe("UUID")
      expect(inferIdentifierScheme(`{${uuid}}`)).toBe("UUID")
      expect(inferIdentifierScheme(`urn:uuid:${uuid}`)).toBe("UUID")
      expect(inferIdentifierScheme(`uuid:${uuid}`)).toBe("Unknown")
      expect(inferIdentifierScheme(`{${uuid}`)).toBe("Unknown")
    }
  })

  it("never digs an ISBN or a GTIN out of a longer value", () => {
    for (const value of [
      "9780441013593 (paperback)",
      "catalog-9780441013593",
      "0441013597 9780441013593",
      "4006381333931.epub",
      "2019-12-25T10:30:00",
      "2019-0441013593",
      "0441013597-01",
    ]) {
      expect(inferIdentifierScheme(value)).toBe("Unknown")
    }
  })

  it("reads a Bookland number as an ISBN, however it was written", () => {
    expect(inferIdentifierScheme("9783161484100")).toBe("ISBN")
    expect(inferIdentifierScheme("978-3-16-148410-0")).toBe("ISBN")
    expect(inferIdentifierScheme("urn:isbn:9783161484100")).toBe("ISBN")
  })

  it("reads an ISBN with its label and separators, as identifierValue does", () => {
    for (const [value, isbn] of [
      ["9 780441 013593", "9780441013593"],
      ["978\u20110\u2011441\u201101359\u20113", "9780441013593"],
      ["ISBN 0-441-01359-7", "0441013597"],
      ["ISBN: 034539180x", "034539180X"],
      ["ISBN-10: 0-441-01359-7", "0441013597"],
      ["ISBN-13: 978-0-441-01359-3", "9780441013593"],
      ["ISBN13 9780441013593", "9780441013593"],
      ["eISBN: 978-0-441-01359-3", "9780441013593"],
      ["ISBN\uff1a978-7-02-000220-7", "9787020002207"],
      ["ISBN\u201113: 978\u20110\u2011441\u201101359\u20113", "9780441013593"],
      ["ISBN\u201310 0\u2013441\u201301359\u20137", "0441013597"],
      ["978\u22120441013593", "9780441013593"],
      ["\u200e978-0441013593", "9780441013593"],
      ["\u200eISBN-10: 0-441-01359-7", "0441013597"],
      ["978\u00ad0441013593", "9780441013593"],
    ] as const) {
      const scheme = inferIdentifierScheme(value)

      expect(scheme).toBe("ISBN")
      expect(identifierValue([{ value, scheme }], "ISBN")).toBe(isbn)
    }
  })

  it("reads another well-formed barcode as a GTIN", () => {
    expect(inferIdentifierScheme("4006381333931")).toBe("GTIN")
    expect(inferIdentifierScheme("036180592125")).toBe("GTIN")
  })

  it("never reads a number labelled as an ISBN as a GTIN", () => {
    expect(inferIdentifierScheme("ISBN-10: 03453918")).toBe("Unknown")
    expect(inferIdentifierScheme("ISBN 4006381333931")).toBe("Unknown")
  })

  it("declines anything else", () => {
    expect(inferIdentifierScheme("catalog-42")).toBe("Unknown")
    expect(inferIdentifierScheme("")).toBe("Unknown")
    expect(inferIdentifierScheme("   ")).toBe("Unknown")
  })
})

describe("InferredIdentifierScheme", () => {
  it("is assignable to the known scheme union", () => {
    const scheme: KnownMetadataIdentifierScheme =
      inferIdentifierScheme("9783161484100")

    expect(scheme).toBe("ISBN")
  })
})
