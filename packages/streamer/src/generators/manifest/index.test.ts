import {
  blobFileAccessors,
  createArchive,
  createArchiveFromUrls,
  getArchiveFileRecordByUri,
} from "@prose-reader/archive-reader"
import type { Manifest } from "@prose-reader/shared"
import { createXmlSafeId } from "@prose-reader/shared"
import { describe, expect, it } from "vitest"
import { generateManifestFromArchive } from "./index.ts"

const fakeContent = blobFileAccessors(() => Promise.resolve(new Blob([])))

describe(`Given a list of urls archive`, () => {
  it(`should return a valid pre-paginated manifest`, async () => {
    const imageUrl = `https://cdn.epico.ink/public/YZ9LX5/en/PD2BXS/3mkdhqqhqhzia568079abhh01642468406498.jpg`
    const imageId = createXmlSafeId(imageUrl)
    const archive = await createArchiveFromUrls([imageUrl])

    const manifest = await generateManifestFromArchive(archive)

    expect(manifest).toEqual({
      filename: ``,
      // a list of urls declared as nothing is data of an unknown type
      mediaType: `application/octet-stream`,
      // without a package document, only spine items carry a media type
      items: [
        {
          href: imageUrl,
          id: imageId,
        },
      ],
      nav: {
        toc: [],
      },
      readingDirection: "ltr",
      renditionLayout: "pre-paginated",
      spineItems: [
        {
          href: imageUrl,
          containerUri: imageUrl,
          id: imageId,
          progressionWeight: 1,
          renditionLayout: "pre-paginated",
          mediaType: `image/jpg`,
          pageSpreadLeft: undefined,
          pageSpreadRight: undefined,
          index: 0,
        },
      ],
      title: "",
      renditionSpread: `auto`,
    } satisfies Manifest)
  })
})

describe(`Given a list of urls with rendition flow archive`, () => {
  it(`should return a valid reflowable manifest`, async () => {
    const imageUrl = `https://cdn.epico.ink/public/YZ9LX5/en/PD2BXS/3mkdhqqhqhzia568079abhh01642468406498.jpg`
    const imageId = createXmlSafeId(imageUrl)
    const archive = await createArchiveFromUrls([imageUrl], {
      useRenditionFlow: true,
    })

    const manifest = await generateManifestFromArchive(archive)

    expect(manifest).toEqual({
      filename: ``,
      // a list of urls declared as nothing is data of an unknown type
      mediaType: `application/octet-stream`,
      items: [
        {
          href: imageUrl,
          id: imageId,
        },
      ],
      nav: {
        toc: [],
      },
      readingDirection: "ltr",
      renditionLayout: "reflowable",
      renditionFlow: `scrolled-continuous`,
      spineItems: [
        {
          href: imageUrl,
          containerUri: imageUrl,
          id: imageId,
          progressionWeight: 1,
          renditionLayout: "reflowable",
          renditionFlow: `scrolled-continuous`,
          mediaType: `image/jpg`,
          pageSpreadLeft: undefined,
          pageSpreadRight: undefined,
          index: 0,
        },
      ],
      title: "",
      renditionSpread: `auto`,
    } satisfies Manifest)
  })
})

describe(`Given a list of urls with escapes`, () => {
  it(`should give each page its url as given, so a signed query keeps its escapes`, async () => {
    const imageUrl = `https://cdn.example.com/page%201.jpg?token=a%2Fb`
    const archive = await createArchiveFromUrls([imageUrl])

    const manifest = await generateManifestFromArchive(archive, {
      baseUrl: `http://localhost:9000/streamer/book`,
    })

    expect(manifest.spineItems.map(({ href }) => href)).toEqual([imageUrl])
    expect(manifest.items.map(({ href }) => href)).toEqual([imageUrl])
  })
})

describe("Given archive with a folder containing a space", () => {
  const fakeContent = blobFileAccessors(() => Promise.resolve(new Blob([])))

  it("should encode space but not the slash", async () => {
    const archive = createArchive({
      filename: "",
      records: [
        {
          ...fakeContent,
          basename: "Chapter 1/",
          uri: "Chapter 1/",
          dir: true,
        },
        {
          ...fakeContent,
          basename: "page_1.jpg",
          uri: "Chapter 1/page_1.jpg",
          dir: false,
          size: 1,
        },
      ],
      close: () => Promise.resolve(),
    })

    const manifest = await generateManifestFromArchive(archive)

    expect(manifest.spineItems).toEqual([
      {
        href: "https://book.invalid/Chapter%201/page_1.jpg",
        containerUri: "Chapter 1/page_1.jpg",
        id: createXmlSafeId("Chapter 1/page_1.jpg"),
        index: 0,
        // detected from the filename when the record has no encodingFormat
        mediaType: "image/jpg",
        pageSpreadLeft: undefined,
        pageSpreadRight: undefined,
        progressionWeight: 1,
        renditionLayout: "pre-paginated",
      },
    ])
  })

  it("should derive unique XML-safe IDs from the archive resource path", async () => {
    const archive = createArchive({
      filename: "",
      records: [
        {
          ...fakeContent,
          basename: "page_1.jpg",
          uri: "Chapter 1/page_1.jpg",
          dir: false,
          size: 1,
        },
        {
          ...fakeContent,
          basename: "page_1.jpg",
          uri: "Chapter 2/page_1.jpg",
          dir: false,
          size: 1,
        },
      ],
      close: () => Promise.resolve(),
    })

    const manifest = await generateManifestFromArchive(archive)

    expect(manifest.spineItems.map((item) => item.id)).toEqual([
      createXmlSafeId("Chapter 1/page_1.jpg"),
      createXmlSafeId("Chapter 2/page_1.jpg"),
    ])
    expect(manifest.items.map((item) => item.id)).toEqual([
      createXmlSafeId("Chapter 1/page_1.jpg"),
      createXmlSafeId("Chapter 2/page_1.jpg"),
    ])
  })

  it("should disambiguate generated ID collisions after sanitizing paths", async () => {
    const archive = createArchive({
      filename: "",
      records: [
        {
          ...fakeContent,
          basename: "page.jpg",
          uri: "Chapter 1/page.jpg",
          dir: false,
          size: 1,
        },
        {
          ...fakeContent,
          basename: "page.jpg",
          uri: "Chapter_1/page.jpg",
          dir: false,
          size: 1,
        },
      ],
      close: () => Promise.resolve(),
    })

    const manifest = await generateManifestFromArchive(archive)

    expect(manifest.spineItems.map((item) => item.id)).toEqual([
      "Chapter_1_page.jpg",
      "Chapter_1_page.jpg-2",
    ])
  })
})

describe("Given archive with no folders", () => {
  it("should not create any toc", async () => {
    const archive = createArchive({
      filename: "",
      records: [
        {
          ...fakeContent,
          basename: "page_1.jpg",
          uri: "page_1.jpg",
          dir: false,
          size: 1,
        },
      ],
      close: () => Promise.resolve(),
    })

    const manifest = await generateManifestFromArchive(archive)

    expect(manifest.nav).toEqual(undefined)
  })
})

describe("Given non-epub image archive items with encodingFormat", () => {
  it("should keep image spine items pre-paginated", async () => {
    const archive = createArchive({
      filename: "",
      records: [
        {
          ...fakeContent,
          basename: "page_1.jpeg",
          uri: "page_1.jpeg",
          dir: false,
          size: 1,
          encodingFormat: "image/jpeg",
        },
      ],
      close: () => Promise.resolve(),
    })

    const manifest = await generateManifestFromArchive(archive)

    expect(manifest.spineItems).toEqual([
      {
        href: "https://book.invalid/page_1.jpeg",
        containerUri: "page_1.jpeg",
        id: "page_1.jpeg",
        index: 0,
        mediaType: "image/jpeg",
        pageSpreadLeft: undefined,
        pageSpreadRight: undefined,
        progressionWeight: 1,
        renditionLayout: "pre-paginated",
      },
    ])
  })
})

describe("Given a non-epub image archive with a two-page spread filename", () => {
  it("should keep the original spine item without external streamer hooks", async () => {
    const spreadBasename = "p006-007.jpg"
    const archive = createArchive({
      filename: "",
      records: [
        {
          ...fakeContent,
          basename: spreadBasename,
          uri: spreadBasename,
          dir: false,
          size: 1,
          encodingFormat: "image/jpeg",
        },
      ],
      close: () => Promise.resolve(),
    })

    const manifest = await generateManifestFromArchive(archive)

    expect(manifest.spineItems).toEqual([
      {
        href: "https://book.invalid/p006-007.jpg",
        containerUri: "p006-007.jpg",
        id: "p006-007.jpg",
        index: 0,
        mediaType: "image/jpeg",
        pageSpreadLeft: undefined,
        pageSpreadRight: undefined,
        progressionWeight: 1,
        renditionLayout: "pre-paginated",
      },
    ])
  })
})

describe("Given non-epub audio archive items with encodingFormat", () => {
  it("should mark audio spine items as pre-paginated", async () => {
    const archive = createArchive({
      filename: "",
      records: [
        {
          ...fakeContent,
          basename: "track_1.mp3",
          uri: "track_1.mp3",
          dir: false,
          size: 1,
          encodingFormat: "audio/mpeg",
        },
      ],
      close: () => Promise.resolve(),
    })

    const manifest = await generateManifestFromArchive(archive)

    expect(manifest.spineItems).toEqual([
      {
        href: "https://book.invalid/track_1.mp3",
        containerUri: "track_1.mp3",
        id: "track_1.mp3",
        index: 0,
        mediaType: "audio/mpeg",
        pageSpreadLeft: undefined,
        pageSpreadRight: undefined,
        progressionWeight: 1,
        renditionLayout: "pre-paginated",
      },
    ])
  })
})

describe("Given non-epub audio archive items without encodingFormat", () => {
  it("should detect audio from filename and mark as pre-paginated", async () => {
    const archive = createArchive({
      filename: "",
      records: [
        {
          ...fakeContent,
          basename: "track_1.mp3",
          uri: "track_1.mp3",
          dir: false,
          size: 1,
        },
      ],
      close: () => Promise.resolve(),
    })

    const manifest = await generateManifestFromArchive(archive)

    expect(manifest.spineItems[0]?.renditionLayout).toBe("pre-paginated")
  })
})

describe("Given an epub with the opf in a subfolder", () => {
  const opf = `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="2.0" unique-identifier="bookid">
  <metadata>
    <dc:title xmlns:dc="http://purl.org/dc/elements/1.1/">Test</dc:title>
    <dc:identifier xmlns:dc="http://purl.org/dc/elements/1.1/" id="bookid">urn:uuid:test</dc:identifier>
  </metadata>
  <manifest>
    <item id="ch1" href="chapter1.xhtml" media-type="application/xhtml+xml"/>
    <item id="ch2" href="chapter2.xhtml" media-type="application/xhtml+xml"/>
  </manifest>
  <spine>
    <itemref idref="ch1"/>
    <itemref idref="ch2"/>
  </spine>
</package>`

  it("should resolve spine record sizes through the opf base path", async () => {
    const archive = createArchive({
      filename: "",
      records: [
        {
          ...blobFileAccessors(() => Promise.resolve(new Blob([opf]))),
          basename: "content.opf",
          uri: "OEBPS/content.opf",
          dir: false,
          size: opf.length,
        },
        {
          ...fakeContent,
          basename: "chapter1.xhtml",
          uri: "OEBPS/chapter1.xhtml",
          dir: false,
          size: 1,
        },
        {
          ...fakeContent,
          basename: "chapter2.xhtml",
          uri: "OEBPS/chapter2.xhtml",
          dir: false,
          size: 3,
        },
      ],
      close: () => Promise.resolve(),
    })

    const manifest = await generateManifestFromArchive(archive)

    expect(
      manifest.spineItems.map((item) => ({
        href: item.href,
        progressionWeight: item.progressionWeight,
      })),
    ).toEqual([
      {
        href: "https://book.invalid/OEBPS/chapter1.xhtml",
        progressionWeight: 0.25,
      },
      {
        href: "https://book.invalid/OEBPS/chapter2.xhtml",
        progressionWeight: 0.75,
      },
    ])
  })
})

/**
 * The hrefs of the toc entries that name no spine item by its href: the
 * reader matches a toc entry to its spine item by href, to go to it and to
 * name the chapter of a page.
 */
const getTocHrefsOutsideTheSpine = (manifest: Manifest) => {
  const spineItemHrefs = new Set(manifest.spineItems.map(({ href }) => href))
  const flattenToc = (
    toc: NonNullable<Manifest["nav"]>["toc"],
  ): NonNullable<Manifest["nav"]>["toc"] =>
    toc.flatMap((entry) => [entry, ...flattenToc(entry.contents)])

  return flattenToc(manifest.nav?.toc ?? [])
    .map(({ href }) => href.split(`#`)[0] ?? ``)
    .filter((href) => href !== `` && !spineItemHrefs.has(href))
}

describe("Given a book opened without a base url", () => {
  const createEpubWithNavDocument = () => {
    const opf = `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid">
  <metadata>
    <dc:title xmlns:dc="http://purl.org/dc/elements/1.1/">Test</dc:title>
    <dc:identifier xmlns:dc="http://purl.org/dc/elements/1.1/" id="bookid">urn:uuid:test</dc:identifier>
  </metadata>
  <manifest>
    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
    <item id="ch1" href="chapter1.xhtml" media-type="application/xhtml+xml"/>
    <item id="ch2" href="chapter2.xhtml" media-type="application/xhtml+xml"/>
  </manifest>
  <spine>
    <itemref idref="ch1"/>
    <itemref idref="ch2"/>
  </spine>
</package>`
    const nav = `<?xml version="1.0" encoding="UTF-8"?>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops">
  <body>
    <nav epub:type="toc">
      <ol>
        <li><a href="chapter1.xhtml">Chapter 1</a>
          <ol><li><a href="chapter1.xhtml#part">Part</a></li></ol>
        </li>
        <li><a href="chapter2.xhtml">Chapter 2</a></li>
      </ol>
    </nav>
  </body>
</html>`
    const archive = createArchive({
      filename: "",
      records: [
        {
          ...blobFileAccessors(() => Promise.resolve(new Blob([opf]))),
          basename: "content.opf",
          uri: "OEBPS/content.opf",
          dir: false,
          size: opf.length,
        },
        {
          ...blobFileAccessors(() => Promise.resolve(new Blob([nav]))),
          basename: "nav.xhtml",
          uri: "OEBPS/nav.xhtml",
          dir: false,
          size: nav.length,
        },
        ...["chapter1.xhtml", "chapter2.xhtml"].map((basename) => ({
          ...fakeContent,
          basename,
          uri: `OEBPS/${basename}`,
          dir: false,
          size: 1,
        })),
      ],
      close: () => Promise.resolve(),
    })

    return archive
  }

  it("should name the spine item of each toc entry of an epub nav document by its href", async () => {
    const manifest = await generateManifestFromArchive(
      createEpubWithNavDocument(),
    )

    expect(manifest.nav?.toc.map(({ href }) => href)).toEqual([
      "https://book.invalid/OEBPS/chapter1.xhtml",
      "https://book.invalid/OEBPS/chapter2.xhtml",
    ])
    expect(getTocHrefsOutsideTheSpine(manifest)).toEqual([])
  })

  // `file://OEBPS/chapter1.xhtml` would read `OEBPS` as a host, which Firefox
  // drops: two documents of the same name in two folders, or all the
  // documents at the root of the archive, would then share one url.
  it("should give each href the path of its record in the archive as the path of a url", async () => {
    const manifest = await generateManifestFromArchive(
      createEpubWithNavDocument(),
    )

    expect(
      [...manifest.spineItems, ...(manifest.nav?.toc ?? [])].map(
        ({ href }) => new URL(href).pathname,
      ),
    ).toEqual([
      "/OEBPS/chapter1.xhtml",
      "/OEBPS/chapter2.xhtml",
      "/OEBPS/chapter1.xhtml",
      "/OEBPS/chapter2.xhtml",
    ])
  })

  it("should name the spine item of each toc entry of a folder by its href", async () => {
    const archive = createArchive({
      filename: "",
      records: [
        {
          ...fakeContent,
          basename: "Chapter 1/",
          uri: "Chapter 1/",
          dir: true,
        },
        {
          ...fakeContent,
          basename: "page_1.jpg",
          uri: "Chapter 1/page_1.jpg",
          dir: false,
          size: 1,
        },
        {
          ...fakeContent,
          basename: "page_2.jpg",
          uri: "Chapter 2/page_2.jpg",
          dir: false,
          size: 1,
        },
      ],
      close: () => Promise.resolve(),
    })

    const manifest = await generateManifestFromArchive(archive)

    expect(manifest.nav?.toc).toHaveLength(2)
    expect(getTocHrefsOutsideTheSpine(manifest)).toEqual([])
  })
})

describe("Given an epub whose package document escapes its hrefs", () => {
  // An href is a URL, so it escapes a space or a non-ASCII letter of the
  // file name it references, and may escape more, such as "(": the book's
  // navigation and links reference the file the same way.
  const opf = `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:title>Test</dc:title>
  </metadata>
  <manifest>
    <item id="ch1" href="Text/Chapter%20%281%29.xhtml" media-type="application/xhtml+xml"/>
    <item id="ch2" href="Text/%C3%89pilogue.xhtml" media-type="application/xhtml+xml"/>
  </manifest>
  <spine>
    <itemref idref="ch1"/>
    <itemref idref="ch2"/>
  </spine>
</package>`

  const archive = createArchive({
    filename: "book.epub",
    records: [
      {
        ...blobFileAccessors(() => Promise.resolve(new Blob([opf]))),
        basename: "content.opf",
        uri: "OEBPS/content.opf",
        dir: false,
        size: opf.length,
      },
      {
        ...fakeContent,
        basename: "Chapter (1).xhtml",
        uri: "OEBPS/Text/Chapter (1).xhtml",
        dir: false,
        size: 1,
      },
      {
        ...fakeContent,
        basename: "Épilogue.xhtml",
        uri: "OEBPS/Text/Épilogue.xhtml",
        dir: false,
        size: 3,
      },
    ],
    close: () => Promise.resolve(),
  })

  it("should name each spine item's record, served at the href the book gives it", async () => {
    const manifest = await generateManifestFromArchive(archive, {
      baseUrl: "https://foo.bar/streamer/book",
    })

    for (const { containerUri } of manifest.spineItems) {
      expect(
        getArchiveFileRecordByUri(archive, containerUri),
        `record of ${containerUri}`,
      ).toBeDefined()
    }

    expect(
      manifest.spineItems.map(({ href, containerUri, progressionWeight }) => ({
        href,
        containerUri,
        progressionWeight,
      })),
    ).toEqual([
      {
        href: "https://foo.bar/streamer/book/OEBPS/Text/Chapter%20%281%29.xhtml",
        containerUri: "OEBPS/Text/Chapter (1).xhtml",
        progressionWeight: 0.25,
      },
      {
        href: "https://foo.bar/streamer/book/OEBPS/Text/%C3%89pilogue.xhtml",
        containerUri: "OEBPS/Text/Épilogue.xhtml",
        progressionWeight: 0.75,
      },
    ])
  })
})

describe("Given an epub whose package document references files out of its folder", () => {
  const opf = `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:title>Test</dc:title>
  </metadata>
  <manifest>
    <item id="ch1" href="../Text/chapter1.xhtml" media-type="application/xhtml+xml"/>
    <item id="img" href="../Images/picture.jpg" media-type="image/jpeg"/>
  </manifest>
  <spine>
    <itemref idref="ch1"/>
  </spine>
</package>`

  const archive = createArchive({
    filename: "book.epub",
    records: [
      {
        ...blobFileAccessors(() => Promise.resolve(new Blob([opf]))),
        basename: "content.opf",
        uri: "OEBPS/Package/content.opf",
        dir: false,
        size: opf.length,
      },
      {
        ...fakeContent,
        basename: "chapter1.xhtml",
        uri: "OEBPS/Text/chapter1.xhtml",
        dir: false,
        size: 1,
      },
      {
        ...fakeContent,
        basename: "picture.jpg",
        uri: "OEBPS/Images/picture.jpg",
        dir: false,
        size: 1,
      },
    ],
    close: () => Promise.resolve(),
  })

  it("should give each manifest item the href its spine item has", async () => {
    const manifest = await generateManifestFromArchive(archive)

    expect(manifest.items.map(({ id, href }) => ({ id, href }))).toEqual([
      { id: "ch1", href: "https://book.invalid/OEBPS/Text/chapter1.xhtml" },
      { id: "img", href: "https://book.invalid/OEBPS/Images/picture.jpg" },
    ])
    expect(manifest.spineItems[0]?.href).toBe(manifest.items[0]?.href)
  })
})

describe("Given archive with folders", () => {
  it("should run consumer hooks on the mapped manifest, before the final defaults", async () => {
    const archive = createArchive({
      filename: "",
      records: [
        {
          ...fakeContent,
          basename: "Chapter 1/",
          uri: "Chapter 1/",
          dir: true,
        },
        {
          ...fakeContent,
          basename: "page_1.jpg",
          uri: "Chapter 1/page_1.jpg",
          dir: false,
          encodingFormat: "image/jpeg",
          size: 1,
        },
        {
          ...blobFileAccessors(() =>
            Promise.resolve(
              new Blob([
                `<display_options><platform name="*"><option name="fixed-layout">true</option></platform></display_options>`,
              ]),
            ),
          ),
          basename: "com.kobobooks.display-options.xml",
          uri: "com.kobobooks.display-options.xml",
          dir: false,
          size: 1,
        },
      ],
      close: () => Promise.resolve(),
    })
    const stateSeenByHook: Array<{
      navTocLength: number | undefined
      renditionLayout: Manifest["renditionLayout"]
      readingDirection: Manifest["readingDirection"]
      spineItemRenditionLayout: Manifest["spineItems"][number]["renditionLayout"]
    }> = []

    const manifest = await generateManifestFromArchive(archive, {
      hooks: [
        () => async (manifest) => {
          stateSeenByHook.push({
            navTocLength: manifest.nav?.toc.length,
            renditionLayout: manifest.renditionLayout,
            // the final ltr default only applies after consumer hooks, so a
            // hook can still observe that no source decided the direction
            readingDirection: manifest.readingDirection,
            spineItemRenditionLayout: manifest.spineItems[0]?.renditionLayout,
          })

          return manifest
        },
      ],
    })

    expect(stateSeenByHook).toEqual([
      {
        navTocLength: 1,
        renditionLayout: "pre-paginated",
        readingDirection: undefined,
        spineItemRenditionLayout: "pre-paginated",
      },
    ])
    expect(manifest.renditionLayout).toBe("pre-paginated")
    expect(manifest.readingDirection).toBe("ltr")
    expect(manifest.nav?.toc).toHaveLength(1)
  })

  it("should create correct toc", async () => {
    const archive = createArchive({
      filename: "",
      records: [
        {
          ...fakeContent,
          basename: "Chapter 1/",
          uri: "Chapter 1/",
          dir: true,
        },
        {
          ...fakeContent,
          basename: "Chapter 2",
          uri: "Chapter 2",
          dir: true,
        },
        {
          ...fakeContent,
          basename: "page_2.jpg",
          uri: "Chapter 1/page_2.jpg",
          dir: false,
          size: 1,
        },
        {
          ...fakeContent,
          basename: "page_1.jpg",
          uri: "Chapter 1/page_1.jpg",
          dir: false,
          size: 1,
        },
        {
          ...fakeContent,
          basename: "page_3.jpg",
          uri: "Chapter 4/page_3.jpg",
          dir: false,
          size: 1,
        },
      ],
      close: () => Promise.resolve(),
    })

    const baseUrl = "http://localhost:9000"

    const manifest = await generateManifestFromArchive(archive, { baseUrl })

    expect(manifest.nav).toEqual({
      toc: [
        {
          contents: [],
          href: `${baseUrl}/Chapter%201/page_1.jpg`,
          path: "Chapter 1/page_1.jpg",
          title: "Chapter 1",
        },
        {
          contents: [],
          href: `${baseUrl}/Chapter%204/page_3.jpg`,
          path: "Chapter 4/page_3.jpg",
          title: "Chapter 4",
        },
      ],
    })
  })
})
