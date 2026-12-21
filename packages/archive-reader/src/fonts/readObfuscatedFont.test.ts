import { createHash } from "node:crypto"
import { describe, expect, it } from "vitest"
import { createArchive } from "../archives/createArchive.ts"
import { blobFileAccessors } from "../archives/fileAccessors.ts"
import { readObfuscatedFont } from "./readObfuscatedFont.ts"

const IDPF_ALGORITHM = `http://www.idpf.org/2008/embedding`
const ADOBE_ALGORITHM = `http://ns.adobe.com/pdf/enc#RC`

const record = (uri: string, content: BlobPart) => ({
  dir: false as const,
  basename: uri.split(`/`).pop() ?? uri,
  uri,
  size: 0,
  ...blobFileAccessors(() => Promise.resolve(new Blob([content]))),
})

const font = Uint8Array.from({ length: 1500 }, (_, index) => index % 251)

const obfuscate = (
  source: Uint8Array,
  { key, length }: { key: Uint8Array; length: number },
) => {
  const obfuscated = Uint8Array.from(source)

  for (let index = 0; index < Math.min(length, source.length); index++) {
    obfuscated[index] =
      (source[index] ?? 0) ^ (key[index % key.byteLength] ?? 0)
  }

  return obfuscated
}

const getIdpfKey = (identifier: string) =>
  createHash(`sha1`).update(identifier, `utf8`).digest()

const getPackageDocument = (identifiers: string) =>
  `<package xmlns="http://www.idpf.org/2007/opf" xmlns:dc="http://purl.org/dc/elements/1.1/" version="3.0" unique-identifier="pub-id"><metadata>${identifiers}</metadata><manifest/><spine/></package>`

const getEncryptionFile = (algorithm: string, uri: string) =>
  `<encryption xmlns="urn:oasis:names:tc:opendocument:xmlns:container" xmlns:enc="http://www.w3.org/2001/04/xmlenc#"><enc:EncryptedData><enc:EncryptionMethod Algorithm="${algorithm}"/><enc:CipherData><enc:CipherReference URI="${uri}"/></enc:CipherData></enc:EncryptedData></encryption>`

const createBook = ({
  identifiers = `<dc:identifier id="pub-id">book-1</dc:identifier>`,
  encryptionFile,
  fontFile,
}: {
  identifiers?: string
  encryptionFile?: string
  fontFile: Uint8Array<ArrayBuffer>
}) =>
  createArchive({
    filename: `book.epub`,
    records: [
      record(`EPUB/package.opf`, getPackageDocument(identifiers)),
      record(`EPUB/fonts/My font.otf`, fontFile),
      ...(encryptionFile === undefined
        ? []
        : [record(`META-INF/encryption.xml`, encryptionFile)]),
    ],
    close: () => Promise.resolve(),
  })

const readFontBytes = async (book: ReturnType<typeof createBook>) => {
  const restoredFont = await readObfuscatedFont(book, `EPUB/fonts/My font.otf`)

  return restoredFont && new Uint8Array(await restoredFont.arrayBuffer())
}

describe(`Given a font obfuscated as EPUB defines it`, () => {
  const encryptionFile = getEncryptionFile(
    IDPF_ALGORITHM,
    `EPUB/fonts/My%20font.otf`,
  )

  it.each([
    [`longer than what is obfuscated`, font],
    [`shorter than what is obfuscated`, font.slice(0, 700)],
  ])(`should restore a font %s`, async (_, source) => {
    const fontFile = obfuscate(source, {
      key: getIdpfKey(`book-1`),
      length: 1040,
    })

    expect(
      await readFontBytes(createBook({ encryptionFile, fontFile })),
    ).toEqual(source)
  })

  it(`should use the unique identifier without its white space`, async () => {
    const fontFile = obfuscate(font, {
      key: getIdpfKey(`urn:isbn:123é`),
      length: 1040,
    })
    const identifiers = `<dc:identifier id="isbn">book-1</dc:identifier><dc:identifier id="pub-id"> urn:isbn:\t12\n3é </dc:identifier>`

    expect(
      await readFontBytes(
        createBook({ identifiers, encryptionFile, fontFile }),
      ),
    ).toEqual(font)
  })
})

describe(`Given a font obfuscated as Adobe does it`, () => {
  const encryptionFile = getEncryptionFile(
    ADOBE_ALGORITHM,
    `EPUB/fonts/My%20font.otf`,
  )
  const uuid = `1B4E28BA-2FA1-11D2-883F-0016D3CCA427`
  const fontFile = obfuscate(font, {
    key: Buffer.from(uuid.replaceAll(`-`, ``), `hex`),
    length: 1024,
  })

  it.each([
    [
      `the unique identifier`,
      `<dc:identifier id="pub-id">urn:uuid:${uuid}</dc:identifier>`,
    ],
    [
      `another identifier`,
      `<dc:identifier id="pub-id">book-1</dc:identifier><dc:identifier>${uuid}</dc:identifier>`,
    ],
  ])(`should restore it with the UUID of %s`, async (_, identifiers) => {
    expect(
      await readFontBytes(
        createBook({ identifiers, encryptionFile, fontFile }),
      ),
    ).toEqual(font)
  })

  it(`should give no font for a book with no UUID`, async () => {
    expect(
      await readFontBytes(createBook({ encryptionFile, fontFile })),
    ).toBeUndefined()
  })
})

describe(`Given a file that the book does not obfuscate`, () => {
  it.each([
    [`a book with no encryption file`, undefined],
    [`a malformed encryption file`, `<encryption><EncryptedData></encryption>`],
    [
      `an encryption file about another file`,
      getEncryptionFile(IDPF_ALGORITHM, `EPUB/fonts/Other.otf`),
    ],
    [
      `an encrypted file`,
      getEncryptionFile(
        `http://www.w3.org/2001/04/xmlenc#aes256-cbc`,
        `EPUB/fonts/My%20font.otf`,
      ),
    ],
  ])(`should give no font for %s`, async (_, encryptionFile) => {
    expect(
      await readFontBytes(createBook({ encryptionFile, fontFile: font })),
    ).toBeUndefined()
  })
})
