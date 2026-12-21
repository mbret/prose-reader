import { readFile } from "node:fs/promises"
import { resolve } from "node:path"
import { openMobi, type RandomAccessReader } from "@prose-reader/mobi-to-epub"
import { describe, expect, it, vi } from "vitest"
import { resolveArchive } from "../resolveArchive.ts"
import { createArchiveFromMobi } from "./createArchiveFromMobi.ts"

/** A MOBI 7 book, from the fixtures of `@prose-reader/mobi-to-epub`. */
const readFixtureMobi = async () =>
  new Uint8Array(
    await readFile(
      resolve(__dirname, "../../../mobi-to-epub/src/fixtures/synthetic.mobi"),
    ),
  )

/** A reader of `bytes` that records the offset of each read. */
const createRecordingReader = (bytes: Uint8Array) => {
  const readOffsets: number[] = []
  const reader: RandomAccessReader = {
    size: bytes.length,
    read: async (offset, length) => {
      readOffsets.push(offset)

      return bytes.slice(offset, offset + length)
    },
  }

  return { reader, readOffsets }
}

describe("createArchiveFromMobi", () => {
  it("resolves as a book opened from a MOBI file, read as its EPUB", async () => {
    const archive = await createArchiveFromMobi(
      new Blob([await readFixtureMobi()]),
    )
    const resolved = await resolveArchive(archive, {
      include: ["readingOrder"],
    })

    expect(resolved.mediaType).toBe("application/x-mobipocket-ebook")
    expect(resolved.readingOrder.map(({ uri }) => uri)).toEqual([
      "OEBPS/part0000.html",
      "OEBPS/part0001.html",
      "OEBPS/part0002.html",
      "OEBPS/part0003.html",
    ])
  })

  it("weighs each chapter in the progression by its length", async () => {
    const fixture = await readFixtureMobi()
    const book = await openMobi(new Blob([fixture]))
    const { readingOrder } = await resolveArchive(
      await createArchiveFromMobi(new Blob([fixture])),
      { include: ["readingOrder"] },
    )
    const chapterLengths = await Promise.all(
      readingOrder.map(async ({ uri }) => (await book.getFile(uri)).length),
    )
    const bookLength = chapterLengths.reduce(
      (total, length) => total + length,
      0,
    )

    readingOrder.forEach(({ uri, progressionWeight }, index) => {
      expect(progressionWeight, uri).toBeCloseTo(
        (chapterLengths[index] ?? 0) / bookLength,
        1,
      )
    })
  })

  it("holds each file of the EPUB, in its order, with the bytes the converter gives", async () => {
    const fixture = await readFixtureMobi()
    const book = await openMobi(new Blob([fixture]))
    const archive = await createArchiveFromMobi(new Blob([fixture]), {
      name: "synthetic.mobi",
    })

    expect(archive.filename).toBe("synthetic.mobi")
    expect(archive.records.map(({ uri }) => uri)).toEqual(
      book.files.map(({ path }) => path),
    )

    for (const record of archive.records) {
      if (record.dir) throw new Error(`${record.uri} is a directory`)

      expect(new Uint8Array(await record.arrayBuffer())).toEqual(
        await book.getFile(record.uri),
      )
    }
  })

  it("gives each file its own bytes when the source reads into a larger buffer", async () => {
    const fixture = await readFixtureMobi()
    const book = await openMobi(new Blob([fixture]))
    const archive = await createArchiveFromMobi({
      size: fixture.length,
      read: async (offset, length) => fixture.subarray(offset, offset + length),
    })

    for (const record of archive.records) {
      if (record.dir) throw new Error(`${record.uri} is a directory`)

      expect(new Uint8Array(await record.arrayBuffer())).toEqual(
        await book.getFile(record.uri),
      )
    }
  })

  it("reads no more of the book than the converter when it opens", async () => {
    const fixture = await readFixtureMobi()
    const converter = createRecordingReader(fixture)
    const archive = createRecordingReader(fixture)

    await openMobi(converter.reader)
    await createArchiveFromMobi(archive.reader)

    expect(archive.readOffsets).toEqual(converter.readOffsets)
  })

  it("gives its options to the converter", async () => {
    const archive = await createArchiveFromMobi(
      new Blob([await readFixtureMobi()]),
      { htmlToXhtml: (html) => html },
    )

    expect(archive.records.map(({ uri }) => uri)).toContain(
      "OEBPS/part0000.xhtml",
    )
  })

  it("closes the source when it closes", async () => {
    const { reader } = createRecordingReader(await readFixtureMobi())
    const close = vi.fn(async () => {})
    const archive = await createArchiveFromMobi({ ...reader, close })

    expect(close).not.toHaveBeenCalled()

    await archive.close()

    expect(close).toHaveBeenCalledOnce()
  })

  it("closes the source when it rejects", async () => {
    const close = vi.fn()
    const notMobi = new Uint8Array(16)

    await expect(
      createArchiveFromMobi({
        size: notMobi.length,
        read: async (offset, length) => notMobi.slice(offset, offset + length),
        close,
      }),
    ).rejects.toMatchObject({ reason: "not-mobi" })
    expect(close).toHaveBeenCalledOnce()
  })
})
