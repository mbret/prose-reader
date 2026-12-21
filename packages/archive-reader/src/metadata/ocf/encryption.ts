import { XmlDocument } from "xmldoc"
import { readRecordAsText } from "../../archives/readRecordAsText.ts"
import type { Archive } from "../../archives/types.ts"
import { toContainerUri } from "../../utils/toContainerUri.ts"
import {
  childNamedLocal,
  childrenNamedLocal,
} from "../../utils/xmlLocalNames.ts"
import { getMetaInfRecord } from "./getMetaInfRecord.ts"

const parseAlgorithmByUri = (
  encryptionXml: string,
): ReadonlyMap<string, string> =>
  new Map(
    childrenNamedLocal(new XmlDocument(encryptionXml), `EncryptedData`).flatMap(
      (encryptedData) => {
        const algorithm = childNamedLocal(encryptedData, `EncryptionMethod`)
          ?.attr.Algorithm
        const cipherData = childNamedLocal(encryptedData, `CipherData`)
        const reference =
          cipherData && childNamedLocal(cipherData, `CipherReference`)?.attr.URI

        return algorithm && reference
          ? [[toContainerUri(reference, ``), algorithm]]
          : []
      },
    ),
  )

/**
 * The algorithm that encrypts or obfuscates each such file of the archive, by
 * the container `uri` of the file, as `META-INF/encryption.xml` gives it. A
 * malformed encryption file gives none.
 *
 * @see https://www.w3.org/TR/epub-33/#sec-container-metainf-encryption.xml
 */
export const readEncryptionAlgorithmByUri = async (
  archive: Archive,
): Promise<ReadonlyMap<string, string>> => {
  const encryptionRecord = getMetaInfRecord(archive, `encryption.xml`)

  if (!encryptionRecord) return new Map()

  const encryptionXml = await readRecordAsText(encryptionRecord)

  try {
    return parseAlgorithmByUri(encryptionXml)
  } catch {
    return new Map()
  }
}
