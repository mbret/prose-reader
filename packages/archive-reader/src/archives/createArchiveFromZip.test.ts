import {
  BlobReader,
  BlobWriter,
  configure,
  TextReader,
  ZipWriter,
} from "@zip.js/zip.js"
import JSZip from "jszip"
import { beforeAll, describe, expect, it } from "vitest"
import { createArchiveFromJszip } from "./createArchiveFromJszip.ts"
import { createArchiveFromZip } from "./createArchiveFromZip.ts"
import type { Archive } from "./types.ts"
import { getArchiveFileRecordByUri, isFileRecord } from "./types.ts"

beforeAll(() => {
  configure({ useWebWorkers: false })
})

/**
 * Everything a consumer reads from an archive, content included, but the
 * type of the blobs: jszip gives them none.
 */
const readArchive = async (archive: Archive) =>
  Promise.all(
    archive.records.map(async (record) =>
      isFileRecord(record)
        ? {
            ...record,
            blob: undefined,
            arrayBuffer: undefined,
            content: new Uint8Array(await record.arrayBuffer()),
            blobContent: new Uint8Array(
              await (await record.blob()).arrayBuffer(),
            ),
          }
        : record,
    ),
  )

const binaryContent = Uint8Array.from({ length: 4096 }, (_, index) =>
  Math.floor(Math.abs(Math.sin(index)) * 256),
)

const createEpubLikeZip = () => {
  const jszip = new JSZip()

  jszip.file(`mimetype`, `application/epub+zip`, { compression: `STORE` })
  jszip.folder(`META-INF`)
  jszip.file(
    `META-INF/container.xml`,
    `<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`,
  )
  jszip.file(`OEBPS/chapitre-été.xhtml`, `<p>${`été `.repeat(500)}</p>`)
  jszip.file(`OEBPS/images/cover.png`, binaryContent, {
    compression: `STORE`,
  })
  jszip.file(`OEBPS/images/page.jpg`, binaryContent)

  return jszip.generateAsync({
    type: `blob`,
    compression: `DEFLATE`,
    comment: `generated for the tests`,
  })
}

describe(`Given a zip made by jszip, with stored and deflated entries`, () => {
  it(`should read the records and the content jszip reads`, async () => {
    const zip = await createEpubLikeZip()

    const read = await readArchive(await createArchiveFromZip(zip))
    const readByJszip = await readArchive(
      await createArchiveFromJszip(await JSZip.loadAsync(zip)),
    )

    expect(read.map(({ uri }) => uri)).toContain(`OEBPS/chapitre-été.xhtml`)
    expect(read).toEqual(readByJszip)
  })

  it(`should give each content blob the media type of its name`, async () => {
    const archive = await createArchiveFromZip(await createEpubLikeZip())

    for (const uri of [`OEBPS/images/cover.png`, `OEBPS/images/page.jpg`]) {
      const blob = await getArchiveFileRecordByUri(archive, uri)?.blob()

      expect(blob?.type).toBe(uri.endsWith(`.png`) ? `image/png` : `image/jpg`)
    }
  })
})

describe(`Given a zip64 with data descriptors, made by zip.js`, () => {
  it(`should read every entry`, async () => {
    const zipWriter = new ZipWriter(new BlobWriter(`application/zip`), {
      zip64: true,
      dataDescriptor: true,
    })

    await zipWriter.add(`first.txt`, new TextReader(`first `.repeat(100)))
    await zipWriter.add(`folder/`, undefined, { directory: true })
    await zipWriter.add(
      `folder/second.bin`,
      new BlobReader(new Blob([binaryContent])),
      {
        level: 0,
      },
    )

    const archive = await createArchiveFromZip(await zipWriter.close())

    expect(archive.records.map(({ uri, dir }) => ({ uri, dir }))).toEqual([
      { uri: `first.txt`, dir: false },
      { uri: `folder/`, dir: true },
      { uri: `folder/second.bin`, dir: false },
    ])
    expect(
      await (
        await getArchiveFileRecordByUri(archive, `first.txt`)?.blob()
      )?.text(),
    ).toBe(`first `.repeat(100))
    expect(
      new Uint8Array(
        (await getArchiveFileRecordByUri(
          archive,
          `folder/second.bin`,
        )?.arrayBuffer()) ?? new ArrayBuffer(0),
      ),
    ).toEqual(binaryContent)
    expect(getArchiveFileRecordByUri(archive, `folder/second.bin`)?.size).toBe(
      binaryContent.length,
    )
  })
})

describe(`Given a File`, () => {
  it(`should name the archive after it and take its type`, async () => {
    const zip = await createEpubLikeZip()
    const file = new File([zip], `book.epub`, { type: `application/epub+zip` })

    const archive = await createArchiveFromZip(file)

    expect(archive.filename).toBe(`book.epub`)
    expect(archive.encodingFormat).toBe(`application/epub+zip`)
  })
})

const LOCAL_FILE_HEADER = { signature: 0x04034b50, nameOffset: 30 }
const CENTRAL_DIRECTORY_HEADER = { signature: 0x02014b50, nameOffset: 46 }
const END_OF_CENTRAL_DIRECTORY_SIGNATURE = 0x06054b50

/** Gives `patch` the bytes of the zip to change, and the zip they make. */
const patchZip = async (
  zip: Blob,
  patch: (view: DataView, bytes: Uint8Array) => void,
) => {
  const bytes = new Uint8Array(await zip.arrayBuffer())

  patch(new DataView(bytes.buffer), bytes)

  return new Blob([bytes])
}

/** The offset of each header of `uri` with the signature of `header`. */
const findHeaders = (
  bytes: Uint8Array,
  header: { signature: number; nameOffset: number },
  uri: string,
) => {
  const view = new DataView(bytes.buffer)
  const name = new TextEncoder().encode(uri)

  return Array.from({ length: bytes.length - 4 }, (_, offset) => offset).filter(
    (offset) =>
      view.getUint32(offset, true) === header.signature &&
      name.every(
        (byte, index) => bytes[offset + header.nameOffset + index] === byte,
      ),
  )
}

describe(`Given an entry compressed with a method other than deflate`, () => {
  it(`should list it, and fail with the method when its content is read`, async () => {
    const zip = await patchZip(await createEpubLikeZip(), (view, bytes) => {
      const uri = `OEBPS/images/page.jpg`
      const bzip2 = 12

      for (const offset of findHeaders(bytes, LOCAL_FILE_HEADER, uri)) {
        view.setUint16(offset + 8, bzip2, true)
      }
      for (const offset of findHeaders(bytes, CENTRAL_DIRECTORY_HEADER, uri)) {
        view.setUint16(offset + 10, bzip2, true)
      }
    })

    const archive = await createArchiveFromZip(zip)

    await expect(
      getArchiveFileRecordByUri(archive, `OEBPS/images/page.jpg`)?.blob(),
    ).rejects.toThrow(`compression method 12`)
    expect(
      await getArchiveFileRecordByUri(archive, `mimetype`)
        ?.blob()
        .then((blob) => blob.text()),
    ).toBe(`application/epub+zip`)
  })
})

describe(`Given an encrypted entry`, () => {
  it(`should fail when its content is read`, async () => {
    const zip = await patchZip(await createEpubLikeZip(), (view, bytes) => {
      const uri = `OEBPS/images/page.jpg`
      const encrypted = 1

      for (const offset of findHeaders(bytes, CENTRAL_DIRECTORY_HEADER, uri)) {
        view.setUint16(
          offset + 8,
          view.getUint16(offset + 8, true) | encrypted,
          true,
        )
      }
    })

    const archive = await createArchiveFromZip(zip)

    await expect(
      getArchiveFileRecordByUri(
        archive,
        `OEBPS/images/page.jpg`,
      )?.arrayBuffer(),
    ).rejects.toThrow(`encrypted`)
  })
})

describe(`Given a zip that claims more entries than its central directory holds`, () => {
  it(`should fail`, async () => {
    const zip = await patchZip(await createEpubLikeZip(), (view, bytes) => {
      const offset = bytes.findLastIndex(
        (_, index) =>
          index <= bytes.length - 4 &&
          view.getUint32(index, true) === END_OF_CENTRAL_DIRECTORY_SIGNATURE,
      )

      view.setUint16(offset + 8, view.getUint16(offset + 8, true) + 1, true)
      view.setUint16(offset + 10, view.getUint16(offset + 10, true) + 1, true)
    })

    await expect(createArchiveFromZip(zip)).rejects.toThrow(
      `its central directory ends before its entry`,
    )
  })
})

describe(`Given an entry whose local file header is outside the file`, () => {
  it(`should fail when its content is read`, async () => {
    const zip = await patchZip(await createEpubLikeZip(), (view, bytes) => {
      for (const offset of findHeaders(
        bytes,
        CENTRAL_DIRECTORY_HEADER,
        `OEBPS/images/page.jpg`,
      )) {
        view.setUint32(offset + 42, bytes.length + 100, true)
      }
    })

    const archive = await createArchiveFromZip(zip)

    await expect(
      getArchiveFileRecordByUri(archive, `OEBPS/images/page.jpg`)?.blob(),
    ).rejects.toThrow(
      `the local file header of OEBPS/images/page.jpg is outside the file`,
    )
  })
})

describe(`Given an entry whose data runs past the end of the file`, () => {
  it(`should fail when its content is read, rather than give part of it`, async () => {
    const zip = await patchZip(await createEpubLikeZip(), (view, bytes) => {
      for (const offset of findHeaders(
        bytes,
        CENTRAL_DIRECTORY_HEADER,
        `OEBPS/images/cover.png`,
      )) {
        view.setUint32(offset + 20, bytes.length, true)
      }
    })

    const archive = await createArchiveFromZip(zip)

    await expect(
      getArchiveFileRecordByUri(archive, `OEBPS/images/cover.png`)?.blob(),
    ).rejects.toThrow(`the data of OEBPS/images/cover.png is outside the file`)
  })
})

describe(`Given a file that is not a zip`, () => {
  it(`should fail`, async () => {
    await expect(createArchiveFromZip(new Blob([`not a zip`]))).rejects.toThrow(
      `The file is not a zip`,
    )
  })
})
