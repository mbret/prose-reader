import { describe, expect, it, vi } from "vitest"
import type { Kf8Layout, Kf8Part } from "./kf8Layout.ts"
import { createKf8LinkResolver } from "./kf8Links.ts"

const SKELETON = '<html><body aid="0"></body></html>'
const FRAGMENT = 'text <p aid="1">one</p>'
const INSERT_POSITION = SKELETON.indexOf("</body>")
const TEXT = SKELETON + FRAGMENT

const part: Kf8Part = {
  start: 0,
  skeletonLength: SKELETON.length,
  fragments: [
    {
      insertPosition: INSERT_POSITION,
      offsetAfterSkeleton: 0,
      length: FRAGMENT.length,
      partIndex: 0,
    },
  ],
  length: TEXT.length,
}
const layout: Kf8Layout = {
  parts: [part],
  fragments: part.fragments,
  flows: new Map(),
}

const createResolver = () => {
  const readBinaryText = vi.fn(async (start: number, end: number) =>
    TEXT.slice(start, end),
  )

  return {
    readBinaryText,
    ...createKf8LinkResolver({
      layout,
      readBinaryText,
      partHref: (partIndex) => `part${partIndex}.xhtml`,
    }),
  }
}

describe("createKf8LinkResolver", () => {
  it("finds the target in the bytes of its fragment alone", async () => {
    const { hrefOfKf8Position, readBinaryText } = createResolver()

    expect(
      await hrefOfKf8Position({
        fragmentIndex: 0,
        offset: FRAGMENT.indexOf("<p"),
      }),
    ).toBe("part0.xhtml#aid-1")
    expect(readBinaryText.mock.calls).toEqual([[SKELETON.length, TEXT.length]])
  })

  it("puts the document together when the fragment holds no element before the target", async () => {
    const { hrefOfKf8Position, readBinaryText } = createResolver()

    expect(await hrefOfKf8Position({ fragmentIndex: 0, offset: 0 })).toBe(
      "part0.xhtml#aid-0",
    )
    expect(readBinaryText.mock.calls).toEqual([
      [SKELETON.length, TEXT.length],
      [0, TEXT.length],
    ])
  })

  it("lands at the start of the document for a target without an id before it", async () => {
    const { hrefOfTextOffset } = createResolver()

    expect(await hrefOfTextOffset(2, 0)).toBe("part0.xhtml")
  })

  it("lands at the start of the fallback document for a position that no document holds", async () => {
    const { hrefOfTextOffset, readBinaryText } = createResolver()

    expect(await hrefOfTextOffset(TEXT.length + 10, 3)).toBe("part3.xhtml")
    expect(readBinaryText).not.toHaveBeenCalled()
  })

  it("lands on the first document for a fragment that does not exist", async () => {
    const { hrefOfKf8Position } = createResolver()

    expect(await hrefOfKf8Position({ fragmentIndex: 9, offset: 0 })).toBe(
      "part0.xhtml",
    )
  })

  it("reads each fragment and each document once", async () => {
    const { hrefOfKf8Position, readBinaryText } = createResolver()

    await Promise.all([
      hrefOfKf8Position({ fragmentIndex: 0, offset: FRAGMENT.indexOf("<p") }),
      hrefOfKf8Position({ fragmentIndex: 0, offset: FRAGMENT.indexOf("one") }),
      hrefOfKf8Position({ fragmentIndex: 0, offset: 0 }),
      hrefOfKf8Position({ fragmentIndex: 0, offset: 1 }),
    ])

    expect(readBinaryText.mock.calls).toEqual([
      [SKELETON.length, TEXT.length],
      [0, TEXT.length],
    ])
  })

  it("reads again a fragment whose read failed", async () => {
    const { hrefOfKf8Position, readBinaryText } = createResolver()
    const position = { fragmentIndex: 0, offset: FRAGMENT.indexOf("<p") }

    readBinaryText.mockRejectedValueOnce(new Error("read failed"))

    await expect(hrefOfKf8Position(position)).rejects.toThrow("read failed")
    expect(await hrefOfKf8Position(position)).toBe("part0.xhtml#aid-1")
  })
})
