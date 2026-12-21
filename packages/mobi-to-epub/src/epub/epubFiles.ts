import { escapeXml } from "./xml.ts"

export const EPUB_MIMETYPE = "application/epub+zip"

export const containerXml = (
  packagePath: string,
) => `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="${escapeXml(packagePath)}" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>
`

export type EpubMetadata = {
  identifier: string
  title: string
  language: string
  creators: string[]
  contributors: string[]
  publisher: string | undefined
  description: string | undefined
  subjects: string[]
  date: string | undefined
  rights: string | undefined
  /** `YYYY-MM-DDThh:mm:ssZ`. */
  modified: string
  pageProgressionDirection: "ltr" | "rtl" | undefined
  /** `pre-paginated` for a fixed-layout book. */
  renditionLayout: "pre-paginated" | undefined
}

export type EpubManifestItem = {
  id: string
  /** Relative to the package document. */
  href: string
  mediaType: string
  properties?: string
}

const metadataElement = (name: string, value: string | undefined) =>
  value === undefined ? "" : `    <${name}>${escapeXml(value)}</${name}>\n`

export const packageDocument = ({
  metadata,
  manifest,
  spine,
}: {
  metadata: EpubMetadata
  manifest: readonly EpubManifestItem[]
  /** Ids of manifest items, in reading order. */
  spine: readonly string[]
}) => `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="book-id" xml:lang="${escapeXml(metadata.language)}">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="book-id">${escapeXml(metadata.identifier)}</dc:identifier>
${metadataElement("dc:title", metadata.title)}${metadataElement("dc:language", metadata.language)}${metadata.creators.map((creator) => metadataElement("dc:creator", creator)).join("")}${metadata.contributors.map((contributor) => metadataElement("dc:contributor", contributor)).join("")}${metadataElement("dc:publisher", metadata.publisher)}${metadataElement("dc:description", metadata.description)}${metadata.subjects.map((subject) => metadataElement("dc:subject", subject)).join("")}${metadataElement("dc:date", metadata.date)}${metadataElement("dc:rights", metadata.rights)}    <meta property="dcterms:modified">${metadata.modified}</meta>
${metadata.renditionLayout ? `    <meta property="rendition:layout">${metadata.renditionLayout}</meta>\n` : ""}  </metadata>
  <manifest>
${manifest
  .map(
    ({ id, href, mediaType, properties }) =>
      `    <item id="${escapeXml(id)}" href="${escapeXml(href)}" media-type="${mediaType}"${properties ? ` properties="${properties}"` : ""}/>\n`,
  )
  .join("")}  </manifest>
  <spine${metadata.pageProgressionDirection ? ` page-progression-direction="${metadata.pageProgressionDirection}"` : ""}>
${spine.map((idref) => `    <itemref idref="${escapeXml(idref)}"/>\n`).join("")}  </spine>
</package>
`

export type NavEntry = {
  label: string
  /** Relative to the navigation document. */
  href: string
  children: NavEntry[]
}

const navList = (entries: readonly NavEntry[], depth: number): string => {
  const indent = "  ".repeat(depth)

  return `${indent}<ol>\n${entries
    .map(
      ({ label, href, children }) =>
        `${indent}  <li><a href="${escapeXml(href)}">${escapeXml(label)}</a>${
          children.length > 0
            ? `\n${navList(children, depth + 2)}${indent}  `
            : ""
        }</li>\n`,
    )
    .join("")}${indent}</ol>\n`
}

export const navigationDocument = ({
  title,
  language,
  entries,
}: {
  title: string
  language: string
  entries: readonly NavEntry[]
}) => `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${escapeXml(language)}" lang="${escapeXml(language)}">
<head>
  <meta charset="utf-8"/>
  <title>${escapeXml(title)}</title>
</head>
<body>
  <nav epub:type="toc" id="toc">
${navList(entries, 2)}  </nav>
</body>
</html>
`
