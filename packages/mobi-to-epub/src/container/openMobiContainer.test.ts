import { createHash } from "node:crypto"
import { describe, expect, it } from "vitest"
import { buildMobi7 } from "../tests/buildMobi.ts"
import {
  bytesReader,
  readFixture,
  withRecord0Uint16,
} from "../tests/fixtures.ts"
import { buildCdic, buildHuff, encode } from "../tests/huffCdic.ts"
import { concatBytes } from "./bytes.ts"
import {
  EXTH_COVER_OFFSET,
  EXTH_CREATOR,
  EXTH_LANGUAGE,
  EXTH_PUBLISHER,
  EXTH_UPDATED_TITLE,
  getExthNumber,
  getExthStrings,
} from "./mobiHeader.ts"
import {
  type MobiEdition,
  openMobiContainer,
  openMobiEdition,
} from "./openMobiContainer.ts"

/** Opens the MOBI 7 edition of a file, or its KF8 one when it has no other. */
const openFirstEdition = async (bytes: Uint8Array) => {
  const { database, mobi7HeaderRecord, kf8HeaderRecord } =
    await openMobiContainer(bytesReader(bytes))

  return openMobiEdition(database, mobi7HeaderRecord ?? kf8HeaderRecord ?? 0)
}

const readWholeText = async (edition: MobiEdition) => {
  const records: Uint8Array[] = []

  for (let index = 0; index < edition.header.textRecordCount; index++) {
    records.push(await edition.readTextRecord(index))
  }

  return concatBytes(records)
}

const sha256 = (bytes: Uint8Array) =>
  createHash("sha256").update(bytes).digest("hex")

/**
 * The expected values come from Calibre's dump of the fixtures:
 * `calibre-debug --inspect-mobi <fixture>`.
 */
describe("openMobiContainer", () => {
  it("reads the headers of a MOBI 7 book", async () => {
    const bytes = readFixture("synthetic.mobi")

    expect(await openMobiContainer(bytesReader(bytes))).toMatchObject({
      mobi7HeaderRecord: 0,
      kf8HeaderRecord: undefined,
    })
    expect((await openFirstEdition(bytes)).header).toMatchObject({
      compression: 2,
      textLength: 18207,
      textRecordCount: 5,
      textRecordSize: 4096,
      encryption: 0,
      version: 6,
      encoding: "utf-8",
      firstResourceRecord: 10,
      extraDataFlags: 0b11,
      ncxIndexRecord: 7,
      kf8TableRecords: undefined,
    })
  })

  it("reads the EXTH metadata", async () => {
    const { header } = await openFirstEdition(readFixture("synthetic.mobi"))

    expect(getExthStrings(header, EXTH_CREATOR)).toEqual(["Zoé Martin"])
    expect(getExthStrings(header, EXTH_PUBLISHER)).toEqual(["Éditions prose"])
    expect(getExthStrings(header, EXTH_UPDATED_TITLE)).toEqual([
      "Le voyage d’Éloïse",
    ])
    expect(getExthStrings(header, EXTH_LANGUAGE)).toEqual(["fr"])
    expect(getExthNumber(header, EXTH_COVER_OFFSET)).toBe(0)
  })

  it.each(["synthetic.mobi", "synthetic-uncompressed.mobi"] as const)(
    "decompresses the text of %s as Calibre does",
    async (name) => {
      const text = await readWholeText(
        await openFirstEdition(readFixture(name)),
      )

      expect(text.length).toBe(18207)
      // The `text.html` of Calibre's dump.
      expect(sha256(text)).toBe(
        "0c8538dd9d0ab28bde53a7c0ca94cd147d59f4b1c0976579a4407ff04fd1557b",
      )
    },
  )

  it("reads both editions of a file that holds MOBI 7 and KF8", async () => {
    const { database, mobi7HeaderRecord, kf8HeaderRecord, resourceRecords } =
      await openMobiContainer(bytesReader(readFixture("synthetic-combo.mobi")))

    expect(mobi7HeaderRecord).toBe(0)
    expect(kf8HeaderRecord).toBe(17)
    // The KF8 edition uses the resources of the MOBI 7 edition.
    expect(resourceRecords).toEqual({ first: 10, count: 4 })
    expect((await openMobiEdition(database, 0)).header.version).toBe(6)

    const kf8 = await openMobiEdition(database, 17)

    expect(kf8.header).toMatchObject({
      version: 8,
      textLength: 20769,
      textRecordCount: 6,
    })
    expect((await readWholeText(kf8)).length).toBe(20769)
  })

  it("reads a KF8 book as a KF8 edition only", async () => {
    const bytes = readFixture("synthetic.azw3")

    expect(await openMobiContainer(bytesReader(bytes))).toMatchObject({
      mobi7HeaderRecord: undefined,
      kf8HeaderRecord: 0,
      resourceRecords: { first: 19, count: 4 },
    })
    expect((await openFirstEdition(bytes)).header).toMatchObject({
      version: 8,
      textLength: 20769,
      textRecordCount: 6,
      textRecordSize: 4096,
      kf8TableRecords: {
        flowTableRecord: 23,
        fragmentIndexRecord: 8,
        skeletonIndexRecord: 11,
      },
    })
  })

  it("decompresses HUFF/CDIC text with the records the header names", async () => {
    const phrases = ["<html><body><p>", "Huffman text", "</p></body></html>"]
    const cdicPhrases = phrases.map((phrase) => ({
      data: new TextEncoder().encode(phrase),
      isExpanded: true,
    }))
    const edition = await openFirstEdition(
      buildMobi7({
        fullName: new TextEncoder().encode("Huffman"),
        textRecords: [encode([0, 1]), encode([2])],
        // 1 bit per CDIC record: 2 phrases in the first, 1 in the second.
        huffCdicRecords: [
          buildHuff(),
          buildCdic(cdicPhrases.slice(0, 2), 3, 1),
          buildCdic(cdicPhrases.slice(2), 3, 1),
        ],
        resourceRecords: [new Uint8Array(16)],
      }),
    )

    expect(new TextDecoder().decode(await readWholeText(edition))).toBe(
      phrases.join(""),
    )
  })

  it.each([
    ["an encrypted book", 12, 2, "drm"],
    ["an unknown compression", 0, 3, "unsupported-compression"],
  ] as const)("rejects %s", async (_, fieldOffset, value, reason) => {
    const bytes = withRecord0Uint16(
      readFixture("synthetic.mobi"),
      fieldOffset,
      value,
    )

    await expect(openFirstEdition(bytes)).rejects.toMatchObject({
      name: "MobiError",
      reason,
    })
  })

  it.each([
    [
      "an EPUB",
      "PK\u0003\u0004\u0014\u0000\u0000\u0000mimetypeapplication/epub+zip",
    ],
    ["a PDF", "%PDF-1.7\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n"],
  ])("rejects %s as a file that is not a MOBI book", async (_, start) => {
    // Text fills the place of the record list with numbers that are not offsets.
    const bytes = new Uint8Array(400).fill(" ".charCodeAt(0))
    bytes.set(new TextEncoder().encode(start))

    await expect(openMobiContainer(bytesReader(bytes))).rejects.toMatchObject({
      name: "MobiError",
      reason: "not-mobi",
    })
  })

  it("rejects a file cut in the middle of its records", async () => {
    const bytes = readFixture("synthetic.mobi").subarray(0, 1000)

    await expect(openMobiContainer(bytesReader(bytes))).rejects.toMatchObject({
      reason: "corrupt",
    })
  })
})
