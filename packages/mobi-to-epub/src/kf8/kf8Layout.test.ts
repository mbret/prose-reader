import { describe, expect, it } from "vitest"
import { NO_RECORD } from "../container/mobiHeader.ts"
import type { RecordSource } from "../container/palmDatabase.ts"
import { buildIndexTable } from "../tests/buildIndexTable.ts"
import {
  assembleKf8Part,
  findKf8FragmentBytesAtPosition,
  type Kf8Fragment,
  type Kf8Part,
  readKf8Layout,
  readKf8PartMarkups,
} from "./kf8Layout.ts"

const PART_START = 100

/**
 * A part from a skeleton and its fragments, in the order they go in, with its
 * raw text: the skeleton, then the bytes of each fragment.
 */
const createPart = (
  skeleton: string,
  fragments: { insertPosition: number; source: string }[],
) => {
  let offsetAfterSkeleton = 0
  const partFragments = fragments.map(
    ({ insertPosition, source }): Kf8Fragment => {
      const fragment = {
        insertPosition,
        offsetAfterSkeleton,
        length: source.length,
        partIndex: 0,
      }

      offsetAfterSkeleton += source.length

      return fragment
    },
  )
  const part: Kf8Part = {
    start: PART_START,
    skeletonLength: skeleton.length,
    fragments: partFragments,
    length: skeleton.length + offsetAfterSkeleton,
  }

  return {
    part,
    skeletonAndFragmentsText:
      skeleton + fragments.map(({ source }) => source).join(""),
  }
}

const SKELETON = "<html><body></body></html>"
const BODY_CONTENT_POSITION = PART_START + "<html><body>".length
const PARAGRAPH = '<p aid="1">one</p>'
/** After `one`, inside the paragraph. */
const NESTED_POSITION = BODY_CONTENT_POSITION + '<p aid="1">one'.length
const BOLD = '<b aid="2">two</b>'

describe("assembleKf8Part", () => {
  it("inserts each fragment at its position, a later one inside an earlier one", () => {
    const { part, skeletonAndFragmentsText } = createPart(SKELETON, [
      { insertPosition: BODY_CONTENT_POSITION, source: PARAGRAPH },
      { insertPosition: NESTED_POSITION, source: BOLD },
    ])

    expect(assembleKf8Part(part, skeletonAndFragmentsText)).toBe(
      '<html><body><p aid="1">one<b aid="2">two</b></p></body></html>',
    )
  })
})

describe("readKf8PartMarkups", () => {
  it("puts each document together from one read of the text that holds them", async () => {
    const first = createPart(SKELETON, [
      { insertPosition: BODY_CONTENT_POSITION, source: PARAGRAPH },
    ])
    const second: Kf8Part = {
      start: PART_START + first.part.length,
      skeletonLength: SKELETON.length,
      fragments: [],
      length: SKELETON.length,
    }
    // The text before the first part is not read.
    const text =
      "-".repeat(PART_START) + first.skeletonAndFragmentsText + SKELETON
    const reads: [number, number][] = []

    expect(
      await readKf8PartMarkups([first.part, second], async (start, end) => {
        reads.push([start, end])

        return text.slice(start, end)
      }),
    ).toEqual([`<html><body>${PARAGRAPH}</body></html>`, SKELETON])
    expect(reads).toEqual([[PART_START, text.length]])
  })
})

describe("findKf8FragmentBytesAtPosition", () => {
  const { part } = createPart(SKELETON, [
    { insertPosition: BODY_CONTENT_POSITION, source: PARAGRAPH },
    { insertPosition: NESTED_POSITION, source: BOLD },
  ])
  const [paragraph, bold] = part.fragments

  it("finds the fragment with the greatest insert position at or before the position, the later one on a tie", () => {
    expect(findKf8FragmentBytesAtPosition(part, BODY_CONTENT_POSITION)).toEqual(
      { fragment: paragraph, offset: 0 },
    )
    expect(findKf8FragmentBytesAtPosition(part, NESTED_POSITION + 1)).toEqual({
      fragment: bold,
      offset: 1,
    })
  })

  it("finds none for a position in the skeleton", () => {
    expect(findKf8FragmentBytesAtPosition(part, PART_START + 2)).toBe(undefined)
  })

  it("finds none for a position after a fragment inserted inside the one that holds it", () => {
    // The `</p>` of the paragraph: after the bold fragment, which moved it.
    const closingParagraphPosition = NESTED_POSITION + BOLD.length

    expect(findKf8FragmentBytesAtPosition(part, closingParagraphPosition)).toBe(
      undefined,
    )
  })

  it("finds none in a fragment that a later fragment, inserted before it, moved", () => {
    const { part: movedPart } = createPart(SKELETON, [
      { insertPosition: BODY_CONTENT_POSITION + 6, source: PARAGRAPH },
      { insertPosition: BODY_CONTENT_POSITION, source: "<hr/>" },
    ])

    expect(
      findKf8FragmentBytesAtPosition(movedPart, BODY_CONTENT_POSITION + 6),
    ).toBe(undefined)
  })
})

/** A value of an index entry: 7 bits a byte, the last byte marked. */
const forwardVarint = (value: number) => {
  const bytes: number[] = []
  let rest = value

  do {
    bytes.unshift(rest & 0x7f)
    rest >>>= 7
  } while (rest > 0)

  bytes[bytes.length - 1] = (bytes[bytes.length - 1] ?? 0) | 0x80

  return bytes
}

const readAllRecords = async (source: RecordSource) =>
  Promise.all(
    Array.from({ length: source.recordCount }, (_, index) =>
      source.readRecord(index),
    ),
  )

/** An FDST record: the start and end of each flow. */
const buildFlowTable = (flows: readonly (readonly [number, number])[]) => {
  const record = new Uint8Array(12 + flows.length * 8)
  const view = new DataView(record.buffer)

  record.set(new TextEncoder().encode("FDST"))
  view.setUint32(4, 12)
  view.setUint32(8, flows.length)
  flows.forEach(([start, end], index) => {
    view.setUint32(12 + index * 8, start)
    view.setUint32(16 + index * 8, end)
  })

  return record
}

/**
 * The records of a KF8 skeleton table, fragment table and flow table, as a
 * KF8 edition reads them: the skeleton table at 0, the fragment table at 2
 * and the flow table at 4.
 */
const buildKf8Tables = async ({
  skeletons,
  fragments,
  flows,
  textLength,
}: {
  skeletons: readonly { fragmentCount: number; start: number; length: number }[]
  fragments: readonly {
    insertPosition: number
    offsetAfterSkeleton: number
    length: number
  }[]
  /** Without flows, the edition has no flow table. */
  flows: readonly (readonly [number, number])[] | undefined
  textLength: number
}) => {
  const skeletonTable = buildIndexTable({
    // Tag 1, the fragment count, then tag 6, the position and length.
    tagDefinitions: [
      [1, 1, 0x01, 0],
      [6, 2, 0x02, 0],
      [0, 0, 0, 1],
    ],
    entries: skeletons.map(({ fragmentCount, start, length }, index) => ({
      name: `SKEL${String(index).padStart(10, "0")}`,
      bytes: [
        0x03,
        ...forwardVarint(fragmentCount),
        ...forwardVarint(start),
        ...forwardVarint(length),
      ],
    })),
  })
  const fragmentTable = buildIndexTable({
    // Tag 6, the offset after the skeleton and the length.
    tagDefinitions: [
      [6, 2, 0x01, 0],
      [0, 0, 0, 1],
    ],
    entries: fragments.map(
      ({ insertPosition, offsetAfterSkeleton, length }) => ({
        name: String(insertPosition).padStart(10, "0"),
        bytes: [
          0x01,
          ...forwardVarint(offsetAfterSkeleton),
          ...forwardVarint(length),
        ],
      }),
    ),
  })
  const records = [
    ...(await readAllRecords(skeletonTable)),
    ...(await readAllRecords(fragmentTable)),
    ...(flows ? [buildFlowTable(flows)] : []),
  ]

  return readKf8Layout(
    {
      header: { textLength },
      recordCount: records.length,
      readRecord: async (index) => {
        const record = records[index]

        if (!record) throw new Error(`No record ${index}`)

        return record
      },
    },
    {
      skeletonIndexRecord: 0,
      fragmentIndexRecord: 2,
      flowTableRecord: flows ? 4 : NO_RECORD,
    },
  )
}

type Kf8Tables = Parameters<typeof buildKf8Tables>[0]

describe("readKf8Layout", () => {
  // `<html><body></body></html>` with a paragraph of 18 bytes inserted in
  // its body, then a stylesheet.
  const validTables: Kf8Tables = {
    skeletons: [{ fragmentCount: 1, start: 0, length: 26 }],
    fragments: [{ insertPosition: 12, offsetAfterSkeleton: 0, length: 18 }],
    flows: [
      [0, 44],
      [44, 60],
    ],
    textLength: 60,
  }

  it("reads where each document, fragment and flow is in the text", async () => {
    const fragment = {
      insertPosition: 12,
      offsetAfterSkeleton: 0,
      length: 18,
      partIndex: 0,
    }

    expect(await buildKf8Tables(validTables)).toEqual({
      parts: [
        { start: 0, skeletonLength: 26, fragments: [fragment], length: 44 },
      ],
      fragments: [fragment],
      flows: new Map([[1, { start: 44, end: 60 }]]),
    })
  })

  it.each<[string, Partial<Kf8Tables>]>([
    [
      "a fragment that goes outside its document",
      {
        fragments: [{ insertPosition: 27, offsetAfterSkeleton: 0, length: 18 }],
      },
    ],
    [
      "a fragment whose bytes are outside its document",
      {
        fragments: [{ insertPosition: 12, offsetAfterSkeleton: 4, length: 18 }],
      },
    ],
    ["a document outside the text", { textLength: 40, flows: undefined }],
    [
      "a flow outside the text",
      {
        flows: [
          [0, 44],
          [44, 70],
        ],
      },
    ],
    [
      "a skeleton that names fragments that do not exist",
      { skeletons: [{ fragmentCount: 2, start: 0, length: 26 }] },
    ],
  ])("rejects %s as corrupt", async (_, change) => {
    await expect(
      buildKf8Tables({ ...validTables, ...change }),
    ).rejects.toMatchObject({ reason: "corrupt" })
  })

  it("reads no flow without a flow table", async () => {
    const layout = await buildKf8Tables({ ...validTables, flows: undefined })

    expect(layout.flows).toEqual(new Map())
  })
})
