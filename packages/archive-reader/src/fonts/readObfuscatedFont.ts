import { sha1 } from "@noble/hashes/legacy.js"
import { hexToBytes, utf8ToBytes } from "@noble/hashes/utils.js"
import { type Archive, getArchiveFileRecordByUri } from "../archives/types.ts"
import { readEncryptionAlgorithmByUri } from "../metadata/ocf/encryption.ts"
import type { OpfMetadata } from "../metadata/opf/parse.ts"
import {
  type ArchiveOpfParsed,
  readArchiveOpf,
} from "../metadata/opf/readArchiveOpf.ts"
import { canonicalUuid, uuidFromUrn } from "../utils/uuid.ts"

type FontObfuscation = {
  /** The key that the identifiers of the book give, if they give one. */
  getKey: (opf: OpfMetadata) => Uint8Array | undefined
  /** How many bytes at the start of the font are obfuscated. */
  obfuscatedLength: number
}

const getUniqueIdentifier = ({ identifiers }: OpfMetadata) =>
  identifiers.find(({ unique }) => unique)?.value

/** @see https://www.w3.org/TR/epub-33/#sec-font-obfuscation */
const EPUB_FONT_OBFUSCATION: FontObfuscation = {
  getKey: (opf) => {
    const uniqueIdentifier = getUniqueIdentifier(opf)

    return uniqueIdentifier === undefined
      ? undefined
      : sha1(utf8ToBytes(uniqueIdentifier.replace(/[ \t\r\n]/g, ``)))
  },
  obfuscatedLength: 1040,
}

/** What Adobe InDesign writes, which EPUB does not define. */
const ADOBE_FONT_OBFUSCATION: FontObfuscation = {
  getKey: (opf) => {
    const [uuid] = [
      getUniqueIdentifier(opf) ?? ``,
      ...opf.identifiers.map(({ value }) => value),
    ].flatMap(
      (identifier) =>
        uuidFromUrn(identifier) ?? canonicalUuid(identifier) ?? [],
    )

    return uuid === undefined ? undefined : hexToBytes(uuid.replaceAll(`-`, ``))
  },
  obfuscatedLength: 1024,
}

const FONT_OBFUSCATION_BY_ALGORITHM: ReadonlyMap<string, FontObfuscation> =
  new Map([
    [`http://www.idpf.org/2008/embedding`, EPUB_FONT_OBFUSCATION],
    [`http://ns.adobe.com/pdf/enc#RC`, ADOBE_FONT_OBFUSCATION],
  ])

/**
 * The font at `uri`, as it was before the book obfuscated it, or `undefined`
 * when the file is no obfuscated font or when the book does not give the key.
 *
 * An EPUB can change the first bytes of its fonts, with its identifier as the
 * key, so that no one can copy them out of the book. No browser can use such a
 * file. A server of the book's files answers with the restored font.
 *
 * Pass `opf` when you already hold the parsed package document.
 */
export const readObfuscatedFont = async (
  archive: Archive,
  uri: string,
  { opf }: { opf?: ArchiveOpfParsed } = {},
): Promise<Blob | undefined> => {
  const algorithm = (await readEncryptionAlgorithmByUri(archive)).get(uri)
  const obfuscation =
    algorithm === undefined
      ? undefined
      : FONT_OBFUSCATION_BY_ALGORITHM.get(algorithm)
  const fontRecord = getArchiveFileRecordByUri(archive, uri)

  if (!obfuscation || !fontRecord) return undefined

  const archiveOpf = opf ?? (await readArchiveOpf(archive))
  const key = archiveOpf && obfuscation.getKey(archiveOpf.opf)

  if (!key) return undefined

  const obfuscatedFont = new Uint8Array(await fontRecord.arrayBuffer())
  const font = obfuscatedFont.map((byte, index) =>
    index < obfuscation.obfuscatedLength
      ? byte ^ (key[index % key.length] ?? 0)
      : byte,
  )

  return new Blob([font])
}
