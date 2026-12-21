import { describe, expect, it, vi } from "vitest"
import { concatBytes } from "./container/bytes.ts"
import {
  openMobiContainer,
  openMobiEdition,
} from "./container/openMobiContainer.ts"
import type { MobiEpub } from "./epub/MobiEpub.ts"
import { openMobi } from "./openMobi.ts"
import { buildMobi7 } from "./tests/buildMobi.ts"
import {
  bytesReader,
  createRecordingReader,
  type FixtureName,
  filePaths,
  readFixture,
  recordOffset,
  withRecord0Uint16,
  withRecordField,
} from "./tests/fixtures.ts"

const decoder = new TextDecoder()

const openFixture = (name: FixtureName) =>
  openMobi(bytesReader(readFixture(name)))

const readText = async (epub: MobiEpub, path: string) =>
  decoder.decode(await epub.getFile(path))

const partPaths = (epub: MobiEpub) =>
  filePaths(epub).filter((path) => /\/part\d+\.x?html$/.test(path))

/** The characters a reader sees, without markup or whitespace. */
const visibleCharacters = (html: string) =>
  html.replace(/<[^>]*>/g, "").replace(/\s+/g, "")

describe("openMobi", () => {
  it("lists the files in the order of an EPUB zip", async () => {
    const epub = await openFixture("synthetic.mobi")

    expect(filePaths(epub)).toEqual([
      "mimetype",
      "META-INF/container.xml",
      "OEBPS/content.opf",
      "OEBPS/nav.xhtml",
      "OEBPS/part0000.html",
      "OEBPS/part0001.html",
      "OEBPS/part0002.html",
      "OEBPS/part0003.html",
      "OEBPS/style.css",
      "OEBPS/images/00001.gif",
      "OEBPS/images/00003.gif",
      "OEBPS/images/00004.gif",
    ])
    expect(await readText(epub, "mimetype")).toBe("application/epub+zip")
  })

  it("writes the package and navigation documents from the MOBI headers", async () => {
    const epub = await openFixture("synthetic.mobi")

    expect(await readText(epub, "META-INF/container.xml")).toMatchSnapshot()
    expect(await readText(epub, "OEBPS/content.opf")).toMatchSnapshot()
    expect(await readText(epub, "OEBPS/nav.xhtml")).toMatchSnapshot()
  })

  it("reads the table of contents from the guide's HTML page without an NCX", async () => {
    const withoutNcx = withRecord0Uint16(
      withRecord0Uint16(readFixture("synthetic.mobi"), 244, 0xffff),
      246,
      0xffff,
    )
    const epub = await openMobi(bytesReader(withoutNcx))
    const nav = await readText(epub, "OEBPS/nav.xhtml")

    expect(
      [...nav.matchAll(/<a href="([^"]+)">([^<]+)<\/a>/g)].map(
        ([, href, label]) => [label, href],
      ),
    ).toEqual([
      ["Chapitre un", "part0000.html"],
      ["Chapitre deux", "part0001.html"],
      ["Le marché", "part0001.html#filepos17110"],
      ["Chapitre trois", "part0002.html"],
    ])
  })

  it("points every link to a document of the EPUB and an id in it", async () => {
    const epub = await openFixture("synthetic.mobi")
    const documents = new Map<string, string>()

    for (const path of [...partPaths(epub), "OEBPS/nav.xhtml"]) {
      documents.set(path, await readText(epub, path))
    }

    const links = [...documents].flatMap(([, html]) =>
      [...html.matchAll(/href="(part\d+\.html)(?:#([^"]+))?"/g)].map(
        ([, file, id]) => ({ file, id }),
      ),
    )

    // 1 link in chapter 1, 4 in the navigation document, 4 in the HTML table
    // of contents.
    expect(links).toHaveLength(9)
    links.forEach(({ file, id }) => {
      const target = documents.get(`OEBPS/${file}`)

      expect(target).toBeDefined()
      if (id !== undefined) expect(target).toContain(`id="${id}"`)
    })
  })

  it("keeps every character of the body, each in one document", async () => {
    const bytes = readFixture("synthetic.mobi")
    const { database } = await openMobiContainer(bytesReader(bytes))
    const edition = await openMobiEdition(database, 0)
    const records: Uint8Array[] = []

    for (let index = 0; index < edition.header.textRecordCount; index++) {
      records.push(await edition.readTextRecord(index))
    }

    const text = decoder.decode(concatBytes(records))
    const body = text.slice(text.indexOf("<body>"), text.indexOf("</body>"))
    const epub = await openMobi(bytesReader(bytes))
    const parts = await Promise.all(
      partPaths(epub).map((path) => readText(epub, path)),
    )

    expect(
      parts
        .map((html) => visibleCharacters(html.slice(html.indexOf("<body>"))))
        .join(""),
    ).toBe(visibleCharacters(body))
  })

  it("gives each image its record, and the cover to the package", async () => {
    const bytes = readFixture("synthetic.mobi")
    const epub = await openMobi(bytesReader(bytes))
    const sources = (
      await Promise.all(partPaths(epub).map((path) => readText(epub, path)))
    ).flatMap((html) =>
      [...html.matchAll(/src="([^"]+)"/g)].map(([, src]) => src),
    )

    expect(sources).toEqual(["images/00003.gif", "images/00004.gif"])

    // Records 10, 12 and 13 hold the cover and the two images.
    for (const [path, record] of [
      ["OEBPS/images/00001.gif", 10],
      ["OEBPS/images/00003.gif", 12],
      ["OEBPS/images/00004.gif", 13],
    ] as const) {
      const start = recordOffset(bytes, record)

      expect(await epub.getFile(path)).toEqual(
        bytes.subarray(start, recordOffset(bytes, record + 1)),
      )
    }

    expect(await readText(epub, "OEBPS/content.opf")).toContain(
      '<item id="resource1" href="images/00001.gif" media-type="image/gif" properties="cover-image"/>',
    )
  })

  it("converts the text alike whatever the compression", async () => {
    const documentsOf = async (name: FixtureName) => {
      const epub = await openFixture(name)

      return Promise.all(partPaths(epub).map((path) => readText(epub, path)))
    }
    const reference = await documentsOf("synthetic.mobi")

    expect(await documentsOf("synthetic-uncompressed.mobi")).toEqual(reference)
  })

  describe("a combined file whose KF8 edition it cannot read", () => {
    // Record 17 holds the headers of the KF8 edition.
    const KF8_HEADER_RECORD = 17
    const combo = readFixture("synthetic-combo.mobi")
    const flowTableRecord =
      KF8_HEADER_RECORD +
      new DataView(combo.buffer).getUint32(
        recordOffset(combo, KF8_HEADER_RECORD) + 192,
      )

    it.each<[string, Parameters<typeof withRecordField>[1]]>([
      [
        "an unknown compression",
        { record: KF8_HEADER_RECORD, fieldOffset: 0, value: 3, size: 16 },
      ],
      [
        "a flow table without its magic",
        { record: flowTableRecord, fieldOffset: 0, value: 0, size: 32 },
      ],
    ])("converts its MOBI 7 edition, for %s", async (_, field) => {
      const epub = await openMobi(bytesReader(withRecordField(combo, field)))

      expect(partPaths(epub)).toEqual([
        "OEBPS/part0000.html",
        "OEBPS/part0001.html",
        "OEBPS/part0002.html",
        "OEBPS/part0003.html",
      ])
    })
  })

  it("reads the table of contents from the guide's HTML page when the NCX is not valid", async () => {
    // Record 8, the entry record of the NCX: its IDXT passes the record.
    const bytes = withRecordField(readFixture("synthetic.mobi"), {
      record: 8,
      fieldOffset: 20,
      value: 0xfff0,
      size: 32,
    })
    const nav = await readText(
      await openMobi(bytesReader(bytes)),
      "OEBPS/nav.xhtml",
    )

    expect(nav).toContain('<a href="part0001.html#filepos17110">Le marché</a>')
  })

  it("gives an id to a link target at the end of the book", async () => {
    const text = new TextEncoder().encode(
      "<html><body><p><a filepos=0000000048>end</a></p></body></html>",
    )
    const epub = await openMobi(
      bytesReader(
        buildMobi7({
          fullName: new TextEncoder().encode("End"),
          textRecords: [text],
        }),
      ),
    )
    const html = await readText(epub, "OEBPS/part0000.html")

    // 48 is the offset of `</body>`: the end of the only part.
    expect(new TextDecoder().decode(text.subarray(48, 55))).toBe("</body>")
    expect(html).toContain('href="part0000.html#filepos48"')
    expect(html).toContain('<a id="filepos48"></a>')
  })

  it("lists the images of each type and leaves out a record that is not an image", async () => {
    const epub = await openMobi(
      bytesReader(
        buildMobi7({
          fullName: new TextEncoder().encode("Images"),
          textRecords: [
            new TextEncoder().encode(
              '<body><img recindex="1"><img recindex="2"><img recindex="3"><img recindex="4"><img recindex="9"></body>',
            ),
          ],
          resourceRecords: [
            Uint8Array.of(0xff, 0xd8, 0xff, 0xe0),
            Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0),
            Uint8Array.of(0x42, 0x4d, 0, 0),
            new TextEncoder().encode("FONT"),
          ],
        }),
      ),
    )

    expect(filePaths(epub).filter((path) => path.includes("images/"))).toEqual([
      "OEBPS/images/00001.jpg",
      "OEBPS/images/00002.png",
      "OEBPS/images/00003.bmp",
    ])
    expect(await readText(epub, "OEBPS/part0000.html")).toContain(
      '<img src="images/00001.jpg"><img src="images/00002.png"><img src="images/00003.bmp"><img><img>',
    )
  })

  it.each<FixtureName>(["synthetic.mobi", "synthetic.azw3"])(
    "estimates the size of each document of %s, in proportion to its converted length",
    async (name) => {
      const epub = await openFixture(name)
      const documents = epub.files.filter(
        ({ estimatedSize }) => estimatedSize !== undefined,
      )
      const convertedLengths = await Promise.all(
        documents.map(async ({ path }) => (await epub.getFile(path)).length),
      )
      const sum = (values: number[]) =>
        values.reduce((total, value) => total + value, 0)
      const estimatedSizes = documents.map(
        ({ estimatedSize }) => estimatedSize ?? 0,
      )

      expect(documents.map(({ path }) => path)).toEqual(partPaths(epub))
      documents.forEach(({ path }, index) => {
        const estimatedShare =
          (estimatedSizes[index] ?? 0) / sum(estimatedSizes)
        const convertedShare =
          (convertedLengths[index] ?? 0) / sum(convertedLengths)

        expect(estimatedShare, path).toBeCloseTo(convertedShare, 1)
      })
    },
  )

  it("streams the files in the order of their paths", async () => {
    const epub = await openFixture("synthetic.mobi")
    const entries: { path: string; data: Uint8Array }[] = []

    for await (const entry of epub.entries()) entries.push(entry)

    expect(entries.map(({ path }) => path)).toEqual(filePaths(epub))
    expect(entries[4]?.data).toEqual(await epub.getFile("OEBPS/part0000.html"))
  })

  it("reads only the records of the file asked for", async () => {
    const bytes = readFixture("synthetic.mobi")
    const { reader, reads } = createRecordingReader(bytes)
    const epub = await openMobi(reader)

    reads.length = 0
    await epub.getFile("OEBPS/images/00003.gif")

    expect(reads).toEqual([{ offset: recordOffset(bytes, 12), length: 73 }])

    reads.length = 0
    // Chapter 3 starts after the first 4 × 4096 bytes of text: in record 5.
    await epub.getFile("OEBPS/part0002.html")

    expect(reads.map(({ offset }) => offset)).toEqual([recordOffset(bytes, 5)])
  })

  it("makes XHTML documents through htmlToXhtml", async () => {
    const htmlToXhtml = vi.fn(
      (html: string) => `xhtml of ${html.length} characters`,
    )
    const epub = await openMobi(bytesReader(readFixture("synthetic.mobi")), {
      htmlToXhtml,
    })

    expect(partPaths(epub)[0]).toBe("OEBPS/part0000.xhtml")
    expect(await readText(epub, "OEBPS/content.opf")).toContain(
      '<item id="document0" href="part0000.xhtml" media-type="application/xhtml+xml"/>',
    )
    expect(await readText(epub, "OEBPS/nav.xhtml")).toContain(
      'href="part0001.xhtml#filepos17110"',
    )

    const xhtml = await readText(epub, "OEBPS/part0002.xhtml")

    expect(htmlToXhtml).toHaveBeenCalledWith(
      expect.stringContaining("<!DOCTYPE html>"),
      "OEBPS/part0002.xhtml",
    )
    expect(xhtml).toMatch(/^xhtml of \d+ characters$/)
  })

  it("converts a book in windows-1252 to UTF-8, without EXTH or NCX", async () => {
    // "Café", then "café €" with é as 0xe9 and € as 0x80.
    const latin = (text: string) =>
      Uint8Array.from(text, (character) =>
        character === "€" ? 0x80 : character.charCodeAt(0),
      )
    const epub = await openMobi(
      bytesReader(
        buildMobi7({
          fullName: latin("Café"),
          textRecords: [
            latin("<html><body><p>café €</p><mbp:page"),
            latin("break/><p>fin</p></body></html>"),
          ],
          encoding: 1252,
        }),
      ),
    )

    expect(partPaths(epub)).toHaveLength(2)
    expect(await readText(epub, "OEBPS/part0000.html")).toContain(
      "<p>café €</p>",
    )

    const opf = await readText(epub, "OEBPS/content.opf")

    expect(opf).toContain("<dc:title>Café</dc:title>")
    expect(opf).toContain("<dc:language>und</dc:language>")
    expect(opf).toContain(
      '<dc:identifier id="book-id">mobi-uid:42</dc:identifier>',
    )
    expect(await readText(epub, "OEBPS/nav.xhtml")).toContain(
      '<a href="part0000.html">Café</a>',
    )
  })

  it("rejects an encrypted book", async () => {
    const bytes = withRecord0Uint16(readFixture("synthetic.mobi"), 12, 1)

    await expect(openMobi(bytesReader(bytes))).rejects.toMatchObject({
      reason: "drm",
    })
  })

  it("reads a Blob", async () => {
    const epub = await openMobi(new Blob([readFixture("synthetic.mobi")]))

    expect(await readText(epub, "OEBPS/part0002.html")).toContain(
      "L’arrivée au château",
    )
  })
})
