import { describe, expect, it } from "vitest"
import { scanKf8Documents } from "./kf8DocumentScan.ts"
import type { Kf8Flow, Kf8Part } from "./kf8Layout.ts"

const VIEWPORT = '<meta name="viewport" content="width=600, height=800"/>'

const documentWithHead = (head: string) =>
  `<html><head>${head}</head><body></body></html>`

/**
 * Scans documents whose skeletons follow each other in one text, and records
 * the ranges it read.
 */
const scan = async (
  skeletons: string[],
  declaredFixedLayout?: boolean,
  svgFlows: ReadonlyMap<number, Kf8Flow> = new Map(),
) => {
  let start = 0
  const parts = skeletons.map((skeleton): Kf8Part => {
    const part = {
      start,
      skeletonLength: skeleton.length,
      fragments: [],
      length: skeleton.length,
    }

    start += skeleton.length

    return part
  })
  const text = skeletons.join("")
  const reads: [number, number][] = []
  const documentFacts = await scanKf8Documents({
    parts,
    declaredFixedLayout,
    svgFlows,
    readBinaryText: async (from, to) => {
      reads.push([from, to])

      return text.slice(from, to)
    },
  })

  return {
    isPrePaginated: documentFacts.map(({ isPrePaginated }) => isPrePaginated),
    showsSvgFlow: documentFacts.map(({ showsSvgFlow }) => showsSvgFlow),
    reads,
    textLength: text.length,
  }
}

describe("scanKf8Documents", () => {
  it("finds the documents whose head has a viewport with a width and a height, reading the text once", async () => {
    const skeletons = [
      documentWithHead(VIEWPORT),
      documentWithHead(""),
      documentWithHead('<meta name="viewport" content="width=600"/>'),
      documentWithHead(
        '<meta name="viewport" content="min-width=600, height=800"/>',
      ),
      documentWithHead(
        '<meta name="viewport" content="width=600, max-height=800"/>',
      ),
      `<html><head></head><body>${VIEWPORT}</body></html>`,
      documentWithHead(VIEWPORT.replace("viewport", "Viewport")),
    ]
    const { isPrePaginated, reads, textLength } = await scan(skeletons)

    expect(isPrePaginated).toEqual([
      true,
      false,
      false,
      false,
      false,
      false,
      true,
    ])
    // The skeleton of the first document, then the text of all of them.
    expect(reads).toEqual([
      [0, skeletons[0]?.length],
      [0, textLength],
    ])
  })

  it("reads only the first skeleton of a book whose first document has no viewport", async () => {
    const skeletons = [documentWithHead(""), documentWithHead(VIEWPORT)]

    expect(await scan(skeletons)).toMatchObject({
      isPrePaginated: [false, false],
      reads: [[0, skeletons[0]?.length]],
    })
  })

  it("follows the header and reads no document when the header declares the layout", async () => {
    const skeletons = [documentWithHead(VIEWPORT), documentWithHead("")]

    expect(await scan(skeletons, true)).toMatchObject({
      isPrePaginated: [true, true],
      reads: [],
    })
    expect(await scan(skeletons, false)).toMatchObject({
      isPrePaginated: [false, false],
      reads: [],
    })
  })

  it("reads every document once in a book with SVG flows, and finds those that show one", async () => {
    const svgImage = '<img src="kindle:flow:0003?mime=image/svg+xml"/>'
    const skeletons = [
      `<html><head></head><body>${svgImage}</body></html>`,
      `<html><head>${VIEWPORT}</head><body></body></html>`,
    ]
    const { isPrePaginated, showsSvgFlow, reads, textLength } = await scan(
      skeletons,
      undefined,
      new Map([[3, { start: 0, end: 0 }]]),
    )

    expect(showsSvgFlow).toEqual([true, false])
    // The first document has no viewport, so the second one does not count.
    expect(isPrePaginated).toEqual([false, false])
    expect(reads).toEqual([[0, textLength]])
  })
})
