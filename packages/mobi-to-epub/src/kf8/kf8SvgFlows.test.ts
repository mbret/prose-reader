import { describe, expect, it } from "vitest"
import type { Kf8Flow } from "./kf8Layout.ts"
import {
  findKf8SvgFlows,
  findSvgFlowImages,
  inlineSvgFlows,
} from "./kf8SvgFlows.ts"

/** Flows whose markup follows each other in one text, by flow index. */
const createFlows = (markupByFlowIndex: [number, string][]) => {
  let start = 0
  const flows = new Map<number, Kf8Flow>()

  for (const [flowIndex, markup] of markupByFlowIndex) {
    flows.set(flowIndex, { start, end: start + markup.length })
    start += markup.length
  }

  const text = markupByFlowIndex.map(([, markup]) => markup).join("")

  return {
    flows,
    readBinaryText: async (from: number, to: number) => text.slice(from, to),
  }
}

const { flows: svgFlows, readBinaryText } = createFlows([
  [
    3,
    '<?xml version="1.0"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 2"><image href="kindle:embed:0001"/></svg>',
  ],
  [4, '<svg id="own" viewBox="0 0 4 2"><rect width="4" height="2"/></svg>'],
  [5, '<svg aid="9" viewBox="0 0 4 2"/>'],
])

describe("findKf8SvgFlows", () => {
  it("tells the SVG images among the flows from the stylesheets", async () => {
    const { flows, readBinaryText } = createFlows([
      [1, "p { color: red }"],
      [2, "<!-- a comment -->\np { color: red }"],
      [3, '<?xml version="1.0"?>\n<svg viewBox="0 0 4 2"/>'],
      [4, 'p::before { content: "<svg>" }'],
      [5, "<!-- <svg> --><svg:svg/>"],
    ])

    expect([...(await findKf8SvgFlows(flows, readBinaryText)).keys()]).toEqual([
      3,
    ])
  })

  it("finds the <svg> tag of a flow whose first bytes end inside it", async () => {
    const prolog = `<!-- ${"x".repeat(4090)} -->`
    const { flows, readBinaryText } = createFlows([
      [1, `${prolog}<svg viewBox="0 0 4 2"/>`],
      [2, `${prolog}p { color: red }`],
    ])

    expect([...(await findKf8SvgFlows(flows, readBinaryText)).keys()]).toEqual([
      1,
    ])
  })
})

describe("findSvgFlowImages", () => {
  it("finds the <img> tags that stand for the <svg> of a flow, by flow index", () => {
    const source =
      '<img src="kindle:flow:0003?mime=image/svg+xml"/><img src="kindle:embed:0003"/><link href="kindle:flow:0004?mime=image/svg+xml"/><img src="kindle:flow:0001?mime=text/css"/><img src="kindle:flow:0005" alt="A map"/><img aid="2" src=\'kindle:flow:0004\'>'

    expect(
      findSvgFlowImages(source, svgFlows).map(({ flowIndex }) => flowIndex),
    ).toEqual([3, 4])
  })
})

describe("inlineSvgFlows", () => {
  it("puts the <svg> of each flow in place of its <img>", async () => {
    expect(
      await inlineSvgFlows(
        '<p>a</p><img src="kindle:flow:0003?mime=image/svg+xml"/><p>b</p><img src="kindle:embed:0001"/>',
        { svgFlows, readBinaryText },
      ),
    ).toBe(
      '<p>a</p><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 2"><image href="kindle:embed:0001"/></svg><p>b</p><img src="kindle:embed:0001"/>',
    )
  })

  it("gives the <svg> the id and aid of its <img>, and the SVG namespace", async () => {
    expect(
      await inlineSvgFlows(
        '<img aid="7" id=\'cover\' src="kindle:flow:0004"/><img aid="8" src="kindle:flow:0005"/><img src="kindle:flow:0004"/>',
        { svgFlows, readBinaryText },
      ),
    ).toBe(
      '<svg id=\'cover\' aid="7" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 2"><rect width="4" height="2"/></svg>' +
        '<svg aid="8" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 2"/>' +
        '<svg xmlns="http://www.w3.org/2000/svg" id="own" viewBox="0 0 4 2"><rect width="4" height="2"/></svg>',
    )
  })

  it("replaces the end tag of an <img> with the <svg> too", async () => {
    expect(
      await inlineSvgFlows('<img src="kindle:flow:0005"> </img><p>b</p>', {
        svgFlows,
        readBinaryText,
      }),
    ).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" aid="9" viewBox="0 0 4 2"/><p>b</p>',
    )
  })
})
