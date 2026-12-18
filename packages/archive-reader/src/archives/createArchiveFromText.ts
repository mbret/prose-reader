import { getUriBasename } from "@prose-reader/shared"
import { createArchive } from "./createArchive.ts"
import { blobFileAccessors } from "./fileAccessors.ts"

/**
 * Wraps plain text as a single-page reflowable book. `name` is the name of the
 * text's file, when it has one: the archive's `filename`.
 */
export const createArchiveFromText = async (
  content: string | Blob,
  {
    name,
    mimeType = `text/plain`,
    direction = `ltr`,
  }: {
    name?: string
    direction?: `ltr` | `rtl`
    mimeType?: string
  } = {},
) => {
  const txtOpfContent = `
      <?xml version="1.0" encoding="UTF-8"?>
      <package xmlns="http://www.idpf.org/2007/opf" version="3.0" xml:lang="ja" prefix="rendition: http://www.idpf.org/vocab/rendition/#"
        unique-identifier="ootuya-id">
        <metadata xmlns:opf="http://www.idpf.org/2007/opf" xmlns:dc="http://purl.org/dc/elements/1.1/"
              xmlns:dcterms="http://purl.org/dc/terms/">
              <meta property="rendition:layout">reflowable</meta>
        </metadata>
        <manifest>
            <item id="p01" href="p01.txt" media-type="text/plain"/>
        </manifest>
        <spine page-progression-direction="${direction}">
          <itemref idref="p01" />
        </spine>
      </package>
    `

  const archive = createArchive({
    filename: name,
    encodingFormat: mimeType,
    records: [
      {
        dir: false,
        basename: getUriBasename(`generated.opf`),
        uri: `generated.opf`,
        size: 0,
        ...blobFileAccessors(async () => new Blob([txtOpfContent])),
      },
      {
        dir: false,
        basename: getUriBasename(`p01.txt`),
        uri: `p01.txt`,
        size:
          typeof content === "string" ? new Blob([content]).size : content.size,
        encodingFormat: mimeType,
        ...blobFileAccessors(async () =>
          typeof content === "string" ? new Blob([content]) : content,
        ),
      },
    ],
    close: () => Promise.resolve(),
  })

  return archive
}
