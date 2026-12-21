import { createArchive } from "./createArchive.ts"
import { blobFileAccessors } from "./fileAccessors.ts"

const TEXT_RECORD_URI = `p01.txt`

/**
 * Opens a text as an archive: a reflowable book of one document.
 */
export const createArchiveFromText = async (
  content: string | Blob,
  {
    mimeType = `text/plain`,
    direction = `ltr`,
  }: {
    direction?: `ltr` | `rtl`
    mimeType?: string
  } = {},
) => {
  const contentBlob =
    typeof content === "string" ? new Blob([content]) : content

  return createArchive({
    encodingFormat: mimeType,
    records: [
      {
        dir: false,
        basename: TEXT_RECORD_URI,
        uri: TEXT_RECORD_URI,
        size: contentBlob.size,
        encodingFormat: mimeType,
        ...blobFileAccessors(async () => contentBlob),
      },
    ],
    structure: {
      readingOrder: [{ uri: TEXT_RECORD_URI, id: `p01` }],
      renditionLayout: `reflowable`,
      readingDirection: direction,
    },
    close: () => Promise.resolve(),
  })
}
