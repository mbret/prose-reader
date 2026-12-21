import { describe, expect, it } from "vitest"
import { buildIndexTable } from "../tests/buildIndexTable.ts"
import {
  bytesReader,
  type FixtureName,
  readFixture,
  withRecordField,
} from "../tests/fixtures.ts"
import { concatBytes } from "./bytes.ts"
import { readIndexTable } from "./indexTable.ts"
import { readEditionNcx } from "./ncx.ts"
import { openMobiEdition } from "./openMobiContainer.ts"
import { openPalmDatabase } from "./palmDatabase.ts"

const openDatabase = (bytes: Uint8Array) => openPalmDatabase(bytesReader(bytes))

const readFixtureNcx = async (name: FixtureName) =>
  readEditionNcx(
    await openMobiEdition(await openDatabase(readFixture(name)), 0),
  )

/** Expected values from Calibre's dump of the fixtures. */
describe("readEditionNcx", () => {
  it("reads the table of contents of a MOBI 7 book", async () => {
    expect(await readFixtureNcx("synthetic.mobi")).toEqual([
      {
        label: "Chapitre un",
        offset: 109,
        kf8Position: undefined,
        children: [],
      },
      {
        label: "Chapitre deux",
        offset: 16983,
        kf8Position: undefined,
        children: [],
      },
      {
        label: "Le marché",
        offset: 17110,
        kf8Position: undefined,
        children: [],
      },
      {
        label: "Chapitre trois",
        offset: 17524,
        kf8Position: undefined,
        children: [],
      },
    ])
  })

  it("reads a nested table of contents, children after every parent", async () => {
    // Calibre writes a flat NCX in MOBI 7 and a nested one in KF8: the
    // index format is the same.
    expect(await readFixtureNcx("synthetic.azw3")).toEqual([
      {
        label: "Chapitre un",
        offset: 418,
        kf8Position: { fragmentIndex: 0, offset: 0 },
        children: [],
      },
      {
        label: "Chapitre deux",
        offset: 17819,
        kf8Position: { fragmentIndex: 3, offset: 0 },
        children: [
          {
            label: "Le marché",
            offset: 17961,
            kf8Position: { fragmentIndex: 3, offset: 108 },
            children: [],
          },
        ],
      },
      {
        label: "Chapitre trois",
        offset: 18822,
        kf8Position: { fragmentIndex: 4, offset: 0 },
        children: [],
      },
    ])
  })

  it.each([1, 2, 3])(
    "reads a string record padded with %i zero bytes, as Calibre writes it",
    async (paddingLength) => {
      const edition = await openMobiEdition(
        await openDatabase(readFixture("synthetic.mobi")),
        0,
      )
      // Record 9 holds the CNCX strings of the NCX.
      const ncx = await readEditionNcx({
        ...edition,
        readRecord: async (index) =>
          index === 9
            ? concatBytes([
                await edition.readRecord(index),
                new Uint8Array(paddingLength),
              ])
            : edition.readRecord(index),
      })

      expect(ncx.map(({ label }) => label)).toEqual([
        "Chapitre un",
        "Chapitre deux",
        "Le marché",
        "Chapitre trois",
      ])
    },
  )

  it("gives no entry for a table of contents that is not valid", async () => {
    // Record 8, the entry record of the NCX: its IDXT passes the record.
    const bytes = withRecordField(readFixture("synthetic.mobi"), {
      record: 8,
      fieldOffset: 20,
      value: 0xfff0,
      size: 32,
    })

    expect(
      await readEditionNcx(await openMobiEdition(await openDatabase(bytes), 0)),
    ).toEqual([])
  })
})

describe("readIndexTable", () => {
  it("rejects a record that is not an index", async () => {
    const database = await openDatabase(readFixture("synthetic.mobi"))

    await expect(readIndexTable(database, 1)).rejects.toMatchObject({
      reason: "corrupt",
    })
  })

  it("reads the values of a wide mask by their byte count", async () => {
    const table = await readIndexTable(
      buildIndexTable({
        tagDefinitions: [
          [1, 1, 0x01, 0],
          [6, 2, 0x06, 0],
          [0, 0, 0, 1],
        ],
        entries: [
          {
            name: "a",
            // The control byte: tag 1 once, every bit of tag 6's mask. Then
            // the byte count of tag 6's values, tag 1's value, and tag 6's
            // values: 1, then 128 on two bytes.
            bytes: [0x07, 0x83, 0x85, 0x81, 0x01, 0x80],
          },
        ],
      }),
      0,
    )

    expect(table.entries).toEqual([
      {
        name: "a",
        tags: new Map([
          [1, [5]],
          [6, [1, 128]],
        ]),
      },
    ])
  })

  it.each([
    [
      "a number that does not end within 4 bytes",
      { bytes: [0x07, 0x84, 0x85, 0x01, 0x01, 0x01, 0x01] },
      {},
      /does not end/,
    ],
    [
      "values that pass the end of the record",
      { bytes: [0x07, 0xff, 0x85, 0x81] },
      {},
      /outside a record/,
    ],
    [
      "a TAGX table longer than its record",
      { bytes: [0x01, 0x85] },
      { tagxLength: 0xfffffff0 },
      /outside a record/,
    ],
  ])("rejects %s as corrupt", async (_, { bytes }, options, message) => {
    const records = buildIndexTable({
      tagDefinitions: [
        [1, 1, 0x01, 0],
        [6, 2, 0x06, 0],
        [0, 0, 0, 1],
      ],
      entries: [{ name: "a", bytes }],
      ...options,
    })

    await expect(readIndexTable(records, 0)).rejects.toThrow(message)
    await expect(readIndexTable(records, 0)).rejects.toMatchObject({
      name: "MobiError",
      reason: "corrupt",
    })
  })
})
