import { describe, expect, it } from "vitest"
import {
  EXTH_FIXED_LAYOUT,
  EXTH_RESOURCE_COUNT,
  EXTH_UPDATED_TITLE,
} from "../container/mobiHeader.ts"
import type { MobiEpub } from "../epub/MobiEpub.ts"
import { openMobi } from "../openMobi.ts"
import {
  bytesReader,
  createRecordingReader,
  type FixtureName,
  filePaths,
  readFixture,
  recordOffset,
  withExthRecord,
  withRecord0Uint16,
  withRecordField,
} from "../tests/fixtures.ts"

const decoder = new TextDecoder()

const openFixture = (name: FixtureName) =>
  openMobi(bytesReader(readFixture(name)))

const readText = async (epub: MobiEpub, path: string) =>
  decoder.decode(await epub.getFile(path))

const documentPaths = (epub: MobiEpub) =>
  filePaths(epub).filter((path) => /\/part\d+\.x?html$/.test(path))

/** The characters a reader sees, without markup or whitespace. */
const visibleCharacters = (html: string) =>
  html
    .slice(html.indexOf("<body"))
    .replace(/<[^>]*>/g, "")
    .replace(/\s+/g, "")

/** Where `text` first appears in `bytes`. */
const indexOf = (bytes: Uint8Array, text: string) => {
  const index = Buffer.from(bytes).indexOf(text)

  if (index === -1) throw new Error(`The bytes do not hold ${text}`)

  return index
}

/** Resolves an href written in the file at `path`, both in the EPUB. */
const resolveHref = (path: string, href: string) => {
  const segments = path.split("/").slice(0, -1)

  for (const segment of href.split("/")) {
    if (segment === "..") segments.pop()
    else segments.push(segment)
  }

  return segments.join("/")
}

/** An EXTH record of the fixture whose value is 4 bytes, as long as `true`. */
const EXTH_OVERRIDE_KINDLE_FONTS = 528

describe("openMobi, KF8", () => {
  it("lists the files of a KF8 book in the order of an EPUB zip", async () => {
    const epub = await openFixture("synthetic.azw3")

    expect(filePaths(epub)).toEqual([
      "mimetype",
      "META-INF/container.xml",
      "OEBPS/content.opf",
      "OEBPS/nav.xhtml",
      "OEBPS/part0000.xhtml",
      "OEBPS/part0001.xhtml",
      "OEBPS/part0002.xhtml",
      "OEBPS/part0003.xhtml",
      "OEBPS/flows/0001.css",
      "OEBPS/flows/0002.css",
      "OEBPS/flows/0003.css",
      "OEBPS/images/00001.png",
      "OEBPS/images/00002.jpg",
      "OEBPS/images/00003.png",
      "OEBPS/images/00004.png",
    ])
  })

  it("writes the package and navigation documents from the KF8 headers", async () => {
    const epub = await openFixture("synthetic.azw3")

    expect(await readText(epub, "OEBPS/content.opf")).toMatchSnapshot()
    expect(await readText(epub, "OEBPS/nav.xhtml")).toMatchSnapshot()
  })

  it("puts each document together from its skeleton and fragments", async () => {
    // Calibre made both files from the same EPUB.
    const kf8 = await openFixture("synthetic.azw3")
    const mobi7 = await openFixture("synthetic.mobi")
    const visibleCharactersOfDocuments = async (epub: MobiEpub) =>
      Promise.all(
        documentPaths(epub).map(async (path) =>
          visibleCharacters(await readText(epub, path)),
        ),
      )

    expect(await visibleCharactersOfDocuments(kf8)).toEqual(
      await visibleCharactersOfDocuments(mobi7),
    )
  })

  it.each<[FixtureName, number]>([
    // 7 stylesheet links, 5 links in the documents, 4 in the navigation
    // document, 2 images.
    ["synthetic.azw3", 18],
    ["synthetic-combo.mobi", 18],
    // 2 stylesheet links, 1 image in a stylesheet, 2 links in the navigation
    // document. The SVG image is inside its document.
    ["styles.azw3", 5],
  ])(
    "points every link and resource of %s to a file of the EPUB and an id in it",
    async (name, referenceCount) => {
      const epub = await openFixture(name)
      const markupPaths = filePaths(epub).filter((path) =>
        /\.(xhtml|css|svg)$/.test(path),
      )
      const files = new Map<string, string>()

      for (const path of markupPaths)
        files.set(path, await readText(epub, path))

      const references = [...files].flatMap(([path, source]) =>
        [...source.matchAll(/(?:href|src)="([^"]+)"|url\(([^)]+)\)/g)].map(
          ([, attributeValue, url]) => ({
            path,
            reference: attributeValue ?? url ?? "",
          }),
        ),
      )

      expect(references).toHaveLength(referenceCount)

      for (const { path, reference } of references) {
        const [href = "", id] = reference.split("#")
        const target = resolveHref(path, href)

        expect(filePaths(epub), `${reference} in ${path}`).toContain(target)
        if (id !== undefined) {
          expect(files.get(target), `${reference} in ${path}`).toContain(
            `id="${id}"`,
          )
        }
      }

      for (const source of files.values()) {
        expect(source).not.toContain("kindle:")
        expect(source).not.toMatch(/\said=/)
      }
    },
  )

  it("lands each link on its target element", async () => {
    const epub = await openFixture("synthetic.azw3")

    expect(await readText(epub, "OEBPS/part0000.xhtml")).toContain(
      '<a href="part0002.xhtml#arrivee" id="aid-3">l’arrivée</a>',
    )
    expect(await readText(epub, "OEBPS/part0002.xhtml")).toContain(
      '<p id="arrivee" class="calibre2">L’arrivée au château',
    )
    expect(await readText(epub, "OEBPS/nav.xhtml")).toContain(
      '<a href="part0001.xhtml#marche">Le marché</a>',
    )
  })

  it("keeps a non-ASCII id in the table of contents", async () => {
    const epub = await openFixture("styles.azw3")

    expect(await readText(epub, "OEBPS/nav.xhtml")).toContain(
      '<a href="part0000.xhtml#chapître">Suite</a>',
    )
    expect(await readText(epub, "OEBPS/part0000.xhtml")).toContain(
      '<h2 id="chapître"',
    )
  })

  it("moves stylesheets and SVG images to files of their own, and puts an SVG image inside the document that shows it", async () => {
    const epub = await openFixture("styles.azw3")

    expect(filePaths(epub).slice(4)).toEqual([
      "OEBPS/part0000.xhtml",
      "OEBPS/flows/0001.css",
      "OEBPS/flows/0002.css",
      "OEBPS/flows/0003.svg",
      "OEBPS/images/00001.png",
    ])
    expect(await readText(epub, "OEBPS/content.opf")).toContain(
      '<item id="document0" href="part0000.xhtml" media-type="application/xhtml+xml" properties="svg"/>',
    )
    expect(await readText(epub, "OEBPS/content.opf")).toContain(
      '<item id="resource2" href="flows/0003.svg" media-type="image/svg+xml"/>',
    )
    expect(await readText(epub, "OEBPS/part0000.xhtml")).toContain(
      '<p class="calibre2" id="aid-3">Un dessin :</p>\n<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20" viewBox="0 0 40 20" class="calibre3"><rect width="40" height="20" fill="green"/></svg>\n<h2',
    )
    expect(await readText(epub, "OEBPS/flows/0002.css")).toContain(
      "background-image: url(../images/00001.png);",
    )
    expect(await readText(epub, "OEBPS/flows/0003.svg")).toMatch(
      /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"[^>]*><rect width="40" height="20" fill="green"\/><\/svg>$/,
    )
  })

  it("keeps an image of an SVG file as an image", async () => {
    // styles.azw3 is not compressed. Its <img> gets an alt text in place of
    // the end of its source, padded to the same length.
    const bytes = readFixture("styles.azw3")
    const sourceEnd = '?mime=image/svg+xml"'

    bytes.set(
      new TextEncoder().encode('" alt="dessin"'.padEnd(sourceEnd.length)),
      indexOf(bytes, sourceEnd),
    )

    const epub = await openMobi(bytesReader(bytes))

    expect(await readText(epub, "OEBPS/part0000.xhtml")).toContain(
      '<img src="flows/0003.svg" alt="dessin"',
    )
    expect(await readText(epub, "OEBPS/content.opf")).toContain(
      '<item id="document0" href="part0000.xhtml" media-type="application/xhtml+xml"/>',
    )
  })

  it("points an image inside an SVG image to its file, from the document", async () => {
    // styles.azw3 is not compressed. The SVG image gets an <image> in place
    // of its <rect>, padded to the same length.
    const bytes = readFixture("styles.azw3")
    const rect = '<rect width="40" height="20" fill="green"/>'
    const image = '<image href="kindle:embed:0001"/>'.padEnd(rect.length)

    bytes.set(new TextEncoder().encode(image), indexOf(bytes, rect))

    expect(
      await readText(
        await openMobi(bytesReader(bytes)),
        "OEBPS/part0000.xhtml",
      ),
    ).toContain('<image href="images/00001.png"/>')
  })

  it("tells a stylesheet that starts with a comment from an SVG image", async () => {
    // styles.azw3 is not compressed: the text of its flows is in the file as
    // is. The second flow, a stylesheet, starts with `.banner`.
    const bytes = readFixture("styles.azw3")

    bytes.set(new TextEncoder().encode("<!--"), indexOf(bytes, ".banner"))

    expect(filePaths(await openMobi(bytesReader(bytes)))).toContain(
      "OEBPS/flows/0002.css",
    )
  })

  it("converts the KF8 edition of a combined file, with the images of its MOBI 7 edition", async () => {
    const combined = await openFixture("synthetic-combo.mobi")
    const kf8 = await openFixture("synthetic.azw3")
    const documentsWithoutImageNames = async (epub: MobiEpub) =>
      Promise.all(
        documentPaths(epub).map(async (path) =>
          (await readText(epub, path)).replace(/images\/\d+\.\w+/g, "image"),
        ),
      )

    // Calibre writes GIF and JPEG images for the MOBI 7 edition.
    expect(
      filePaths(combined).filter((path) => path.includes("images/")),
    ).toEqual([
      "OEBPS/images/00001.gif",
      "OEBPS/images/00002.jpg",
      "OEBPS/images/00003.gif",
      "OEBPS/images/00004.gif",
    ])
    expect(await documentsWithoutImageNames(combined)).toEqual(
      await documentsWithoutImageNames(kf8),
    )
  })

  it("opens without reading the documents, and reads a document from its own records", async () => {
    const bytes = readFixture("synthetic.azw3")
    const { reader, reads } = createRecordingReader(bytes)
    const recordCount = new DataView(bytes.buffer).getUint16(76)
    const recordsRead = () =>
      reads.map(({ offset }) =>
        Array.from({ length: recordCount }, (_, record) => record).findLast(
          (record) => recordOffset(bytes, record) <= offset,
        ),
      )
    const epub = await openMobi(reader)

    // Records 1 to 6 hold the text, the documents in records 1 to 5. Record
    // 1 holds the head of the first document, which tells whether the book
    // has a fixed layout. The last text record tells whether every record
    // holds 4096 bytes. The stylesheets start in records 5 and 6: reading
    // their first bytes tells a stylesheet from an SVG image.
    expect(
      new Set(
        recordsRead().filter(
          (record) => record !== undefined && record >= 1 && record <= 6,
        ),
      ),
    ).toEqual(new Set([1, 5, 6]))

    reads.length = 0
    // Chapter 3 is in the last 4096 bytes of the documents: in record 5.
    await epub.getFile("OEBPS/part0002.xhtml")

    expect(recordsRead()).toEqual([5])

    reads.length = 0
    await epub.getFile("OEBPS/images/00003.png")

    // Record 21: the third resource record.
    expect(recordsRead()).toEqual([21])
  })

  it("declares a fixed-layout book", async () => {
    const bytes = withExthRecord(readFixture("synthetic.azw3"), {
      type: EXTH_OVERRIDE_KINDLE_FONTS,
      newType: EXTH_FIXED_LAYOUT,
      newValue: "true",
    })
    const opf = await readText(
      await openMobi(bytesReader(bytes)),
      "OEBPS/content.opf",
    )

    expect(opf).toContain(
      '<meta property="rendition:layout">pre-paginated</meta>',
    )
    expect(
      await readText(await openFixture("synthetic.azw3"), "OEBPS/content.opf"),
    ).not.toContain("rendition:layout")
  })

  describe("a book whose documents have a viewport", () => {
    // styles.azw3 is not compressed. Its one document gets a viewport in
    // place of its Content-Type meta tag, padded to the same length.
    const readFixtureWithViewport = () => {
      const bytes = readFixture("styles.azw3")
      const contentType =
        '<meta http-equiv="Content-Type" content="text/html; charset=utf-8"/>'
      const viewport = '<meta name="viewport" content="width=600, height=800"'
        .padEnd(contentType.length - 2)
        .concat("/>")

      bytes.set(new TextEncoder().encode(viewport), indexOf(bytes, contentType))

      return bytes
    }

    it("is pre-paginated when its header does not declare the layout", async () => {
      expect(
        await readText(
          await openMobi(bytesReader(readFixtureWithViewport())),
          "OEBPS/content.opf",
        ),
      ).toContain('<meta property="rendition:layout">pre-paginated</meta>')
      expect(
        await readText(await openFixture("styles.azw3"), "OEBPS/content.opf"),
      ).not.toContain("rendition:layout")
    })

    it("is pre-paginated from the heads of its documents when it has no SVG image", async () => {
      // The SVG image of styles.azw3 becomes a flow without an <svg> tag.
      const bytes = readFixtureWithViewport()

      bytes.set(new TextEncoder().encode("<svq"), indexOf(bytes, "<svg"))

      const epub = await openMobi(bytesReader(bytes))

      expect(filePaths(epub)).toContain("OEBPS/flows/0003.css")
      expect(await readText(epub, "OEBPS/content.opf")).toContain(
        '<meta property="rendition:layout">pre-paginated</meta>',
      )
    })

    it("stays reflowable when its header declares it reflowable", async () => {
      // The title record becomes the layout record, padded to its 6 bytes.
      const bytes = withExthRecord(readFixtureWithViewport(), {
        type: EXTH_UPDATED_TITLE,
        newType: EXTH_FIXED_LAYOUT,
        newValue: "false\u0000",
      })

      expect(
        await readText(await openMobi(bytesReader(bytes)), "OEBPS/content.opf"),
      ).not.toContain("rendition:layout")
    })
  })

  it("finds the resources of a book that does not count them", async () => {
    const bytes = withExthRecord(readFixture("synthetic.azw3"), {
      type: EXTH_RESOURCE_COUNT,
      newType: 0xffff,
      newValue: "\u0000\u0000\u0000\u0000",
    })

    expect(filePaths(await openMobi(bytesReader(bytes)))).toEqual(
      filePaths(await openFixture("synthetic.azw3")),
    )
  })

  it("rejects an encrypted KF8 book", async () => {
    const bytes = withRecord0Uint16(readFixture("synthetic.azw3"), 12, 2)

    await expect(openMobi(bytesReader(bytes))).rejects.toMatchObject({
      reason: "drm",
    })
  })

  it("rejects a combined file whose KF8 edition is encrypted, rather than read its MOBI 7 edition", async () => {
    // Record 17 holds the headers of the KF8 edition.
    const bytes = withRecordField(readFixture("synthetic-combo.mobi"), {
      record: 17,
      fieldOffset: 12,
      value: 2,
      size: 16,
    })

    await expect(openMobi(bytesReader(bytes))).rejects.toMatchObject({
      reason: "drm",
    })
  })
})
