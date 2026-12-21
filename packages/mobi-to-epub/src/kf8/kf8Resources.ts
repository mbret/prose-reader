import { bytesToBinaryString } from "../container/bytes.ts"
import {
  findImageType,
  IMAGE_SIGNATURE_LENGTH,
} from "../container/imageRecords.ts"
import type { MobiContainer } from "../container/openMobiContainer.ts"
import type { PalmDatabase } from "../container/palmDatabase.ts"
import { MobiError } from "../MobiError.ts"
import { decodeFontRecord, readFontType } from "./fontRecords.ts"

/** An image or a font that a `kindle:embed` URI names. */
export type Kf8Resource = {
  kind: "image" | "font"
  /** Counted from 1, as in a `kindle:embed` URI. */
  resourceIndex: number
  mediaType: string
  extension: string
  read: () => Promise<Uint8Array>
}

/** What a resource record holds, from its first bytes. */
type ResourceRecordContent =
  | { kind: "image-or-font"; resource: Kf8Resource }
  /** Another resource, such as the RESC record of a fixed-layout book, or a font that cannot be read. */
  | { kind: "other-resource" }
  /** A record that follows the resources, such as the FDST record. */
  | { kind: "after-resources" }

/** The magics of the records that follow the resources. */
const MAGICS_AFTER_RESOURCES = new Set([
  "BOUN",
  "CMET",
  "CONT",
  "DATP",
  "FCIS",
  "FDST",
  "FLIS",
  "SRCS",
  "\xe9\x8e\r\n",
])

const MAGIC_LENGTH = 4

/**
 * Finds the images and fonts among the resource records, from the first
 * bytes of each.
 */
export const readKf8Resources = async (
  database: PalmDatabase,
  { first, count }: MobiContainer["resourceRecords"],
): Promise<Kf8Resource[]> => {
  const readResourceRecordContent = async (
    resourceIndex: number,
  ): Promise<ResourceRecordContent> => {
    const recordNumber = first + resourceIndex - 1
    const recordStart = await database.readRecordStart(
      recordNumber,
      Math.max(IMAGE_SIGNATURE_LENGTH, MAGIC_LENGTH),
    )
    const magic = bytesToBinaryString(recordStart.subarray(0, MAGIC_LENGTH))

    if (MAGICS_AFTER_RESOURCES.has(magic)) return { kind: "after-resources" }

    if (magic === "FONT") {
      const fontType = await readFontType((length) =>
        database.readRecordStart(recordNumber, length),
      )

      return fontType
        ? {
            kind: "image-or-font",
            resource: {
              kind: "font",
              resourceIndex,
              ...fontType,
              read: async () => {
                try {
                  return await decodeFontRecord(
                    await database.readRecord(recordNumber),
                  )
                } catch (error) {
                  // A font that breaks after its start leaves the book
                  // readable: its file is empty.
                  if (
                    error instanceof MobiError &&
                    error.reason === "corrupt"
                  ) {
                    return new Uint8Array()
                  }

                  throw error
                }
              },
            },
          }
        : { kind: "other-resource" }
    }

    const imageType = findImageType(recordStart)

    return imageType
      ? {
          kind: "image-or-font",
          resource: {
            kind: "image",
            resourceIndex,
            ...imageType,
            read: () => database.readRecord(recordNumber),
          },
        }
      : { kind: "other-resource" }
  }

  const lastResourceIndex = Math.min(
    database.recordCount - first,
    count ?? Number.POSITIVE_INFINITY,
  )
  const contents: ResourceRecordContent[] = []

  if (count === undefined) {
    // Without a count, the record after the last resource is unknown. The
    // records are read one at a time, up to one that follows the resources.
    for (
      let resourceIndex = 1;
      resourceIndex <= lastResourceIndex;
      resourceIndex++
    ) {
      const content = await readResourceRecordContent(resourceIndex)

      if (content.kind === "after-resources") break

      contents.push(content)
    }
  } else {
    contents.push(
      ...(await Promise.all(
        Array.from({ length: Math.max(0, lastResourceIndex) }, (_, index) =>
          readResourceRecordContent(index + 1),
        ),
      )),
    )
  }

  const afterResourcesIndex = contents.findIndex(
    ({ kind }) => kind === "after-resources",
  )

  return (
    afterResourcesIndex === -1
      ? contents
      : contents.slice(0, afterResourcesIndex)
  ).flatMap((content) =>
    content.kind === "image-or-font" ? [content.resource] : [],
  )
}
