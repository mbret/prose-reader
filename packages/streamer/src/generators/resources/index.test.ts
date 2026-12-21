import { blobFileAccessors, createArchive } from "@prose-reader/archive-reader"
import { describe, expect, it } from "vitest"
import { generateResourceFromArchive } from "./index.ts"

describe("generateResourceFromArchive", () => {
  it("should apply external hooks before archive fallback", async () => {
    const archive = createArchive({
      filename: "",
      records: [],
      close: () => Promise.resolve(),
    })

    const resource = await generateResourceFromArchive(archive, "virtual.txt", {
      hooks: [
        () => async (resource) => ({
          ...resource,
          body: "hooked",
          params: {
            ...resource.params,
            contentType: "text/plain",
          },
        }),
      ],
    })

    expect(resource).toEqual({
      body: "hooked",
      params: {
        contentType: "text/plain",
      },
    })
  })

  it("should return the archive resource without external hooks", async () => {
    const source = new Blob(["source"], { type: "text/plain" })
    const archive = createArchive({
      filename: "",
      records: [
        {
          ...blobFileAccessors(() => Promise.resolve(source)),
          basename: "page.txt",
          dir: false,
          size: source.size,
          uri: "page.txt",
        },
      ],
      close: () => Promise.resolve(),
    })

    const resource = await generateResourceFromArchive(archive, "page.txt")

    expect(resource.body).toBe(source)
  })
})

describe("Given a resource its package document lists", () => {
  // EPUB 2 books commonly name chapters `.html` and declare them XHTML.
  const opf =
    `<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="2.0"><metadata/><manifest>` +
    `<item id="c1" href="../Text/chapter1.html" media-type="application/xhtml+xml"/>` +
    `<item id="c2" href="Chapter%202.html" media-type="application/xhtml+xml"/>` +
    `</manifest><spine><itemref idref="c1"/><itemref idref="c2"/></spine></package>`

  const textRecord = (uri: string, content = "") => ({
    ...blobFileAccessors(() => Promise.resolve(new Blob([content]))),
    basename: uri.split("/").pop() ?? uri,
    dir: false as const,
    size: content.length,
    uri,
  })

  const archive = createArchive({
    filename: "book.epub",
    records: [
      textRecord("OEBPS/Package/content.opf", opf),
      textRecord("OEBPS/Text/chapter1.html"),
      textRecord("OEBPS/Package/Chapter 2.html"),
    ],
    close: () => Promise.resolve(),
  })

  it.each([
    ["by an href out of its folder", "OEBPS/Text/chapter1.html"],
    ["by an escaped href", "OEBPS/Package/Chapter 2.html"],
  ])(
    "serves one listed %s with the media type it declares",
    async (_, resourcePath) => {
      const resource = await generateResourceFromArchive(archive, resourcePath)

      expect(resource.params.contentType).toBe("application/xhtml+xml")
    },
  )
})

describe("Given a file that some browsers cannot show, and its fallback in the manifest", () => {
  const opf =
    `<package xmlns="http://www.idpf.org/2007/opf" version="3.0"><manifest>` +
    `<item id="star" href="star.psd" media-type="image/psd" fallback="star-png"/>` +
    `<item id="star-png" href="images/star%201.png" media-type="image/png"/>` +
    `</manifest></package>`
  const png = new Blob(["png"])

  const record = (uri: string, blob: Blob) => ({
    ...blobFileAccessors(() => Promise.resolve(blob)),
    basename: uri.split("/").pop() ?? uri,
    dir: false as const,
    size: blob.size,
    uri,
  })

  const archive = createArchive({
    filename: "book.epub",
    records: [
      record("OEBPS/content.opf", new Blob([opf])),
      record("OEBPS/star.psd", new Blob(["psd"])),
      record("OEBPS/images/star 1.png", png),
    ],
    close: () => Promise.resolve(),
  })

  it("answers a request for the file with its fallback", async () => {
    const pathsOfHook: string[] = []
    const resource = await generateResourceFromArchive(
      archive,
      "OEBPS/star.psd",
      {
        hooks: [
          ({ resourcePath }) => {
            pathsOfHook.push(resourcePath)

            return (resource) => resource
          },
        ],
      },
    )

    expect(resource.body).toBe(png)
    expect(resource.params.contentType).toBe("image/png")
    expect(pathsOfHook).toEqual(["OEBPS/images/star 1.png"])
  })
})

describe("Given a book whose package document is malformed", () => {
  it("serves its files", async () => {
    const page = new Blob(["page"])
    const archive = createArchive({
      filename: "book.epub",
      records: [
        {
          ...blobFileAccessors(() =>
            Promise.resolve(new Blob(["<package><spine></package>"])),
          ),
          basename: "content.opf",
          dir: false,
          size: 1,
          uri: "content.opf",
        },
        {
          ...blobFileAccessors(() => Promise.resolve(page)),
          basename: "page.svg",
          dir: false,
          size: page.size,
          uri: "page.svg",
        },
      ],
      close: () => Promise.resolve(),
    })

    const resource = await generateResourceFromArchive(archive, "page.svg")

    expect(resource.body).toBe(page)
    expect(resource.params.contentType).toBe("image/svg+xml")
  })
})

describe("Given a font that the book obfuscates", () => {
  it("serves the font restored, with the media type of the manifest", async () => {
    const record = (uri: string, content: BlobPart) => ({
      ...blobFileAccessors(() => Promise.resolve(new Blob([content]))),
      basename: uri.split("/").pop() ?? uri,
      dir: false as const,
      size: 1,
      uri,
    })
    const font = new TextEncoder().encode("OTTO, a font")
    // The first bytes of the SHA-1 of "abc", the identifier of the book.
    const key = [
      0xa9, 0x99, 0x3e, 0x36, 0x47, 0x06, 0x81, 0x6a, 0xba, 0x3e, 0x25, 0x71,
    ]
    const archive = createArchive({
      filename: "book.epub",
      records: [
        record(
          "content.opf",
          `<package xmlns="http://www.idpf.org/2007/opf" xmlns:dc="http://purl.org/dc/elements/1.1/" version="3.0" unique-identifier="id">` +
            `<metadata><dc:identifier id="id">abc</dc:identifier></metadata>` +
            `<manifest><item id="font" href="font.otf" media-type="font/otf"/></manifest></package>`,
        ),
        record(
          "META-INF/encryption.xml",
          `<encryption xmlns="urn:oasis:names:tc:opendocument:xmlns:container" xmlns:enc="http://www.w3.org/2001/04/xmlenc#"><enc:EncryptedData>` +
            `<enc:EncryptionMethod Algorithm="http://www.idpf.org/2008/embedding"/>` +
            `<enc:CipherData><enc:CipherReference URI="font.otf"/></enc:CipherData></enc:EncryptedData></encryption>`,
        ),
        record(
          "font.otf",
          font.map((byte, index) => byte ^ (key[index] ?? 0)),
        ),
      ],
      close: () => Promise.resolve(),
    })

    const { body, params } = await generateResourceFromArchive(
      archive,
      "font.otf",
    )

    expect(await new Response(body).text()).toBe("OTTO, a font")
    expect(params.contentType).toBe("font/otf")
  })
})
