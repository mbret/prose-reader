import { binaryStringToBytes, bytesToBinaryString } from "../container/bytes.ts"
import { readImageRecords } from "../container/imageRecords.ts"
import { getCoverResourceIndex } from "../container/mobiHeader.ts"
import { type NcxEntry, readEditionNcx } from "../container/ncx.ts"
import type { MobiEdition } from "../container/openMobiContainer.ts"
import { readTextRange } from "../container/textRange.ts"
import {
  assembleEpub,
  type EpubDocumentSource,
  epubDocumentHref,
  epubImageHref,
} from "../epub/assembleEpub.ts"
import type { NavEntry } from "../epub/epubFiles.ts"
import { epubMetadataFromMobiHeader } from "../epub/epubMetadataFromMobiHeader.ts"
import type { MobiEpub } from "../epub/MobiEpub.ts"
import { escapeXml } from "../epub/xml.ts"
import type { OpenMobiOptions } from "../openMobi.ts"
import { readGuideTocEntries } from "./guideToc.ts"
import { locateMobi7Target, type Mobi7Part } from "./parts.ts"
import { renderMobi7PartBody } from "./renderMobi7Part.ts"
import { scanMobi7Text } from "./scanMobi7Text.ts"

const STYLESHEET_HREF = "style.css"

/** Kindle's defaults for MOBI 7: no space between paragraphs, an indent on their first line. */
const STYLESHEET_CONTENT = `p { margin: 0; text-indent: 1.5em; }
blockquote { margin: 0 0 0 2em; }
img { max-width: 100%; max-height: 95vh; object-fit: contain; }
`

const textEncoder = new TextEncoder()

const flattenNcxOffsets = (entries: readonly NcxEntry[]): number[] =>
  entries.flatMap((entry) => [
    entry.offset,
    ...flattenNcxOffsets(entry.children),
  ])

/**
 * Converts a MOBI 7 edition. One full pass over the text at open finds the
 * parts and the targets of links; each part is then converted from its own
 * records when it is read.
 */
export const convertMobi7 = async (
  edition: MobiEdition,
  modificationTime: number,
  { htmlToXhtml }: OpenMobiOptions,
): Promise<MobiEpub> => {
  const { header } = edition
  const [ncxEntries, layout] = await Promise.all([
    readEditionNcx(edition),
    scanMobi7Text({
      textRecordCount: header.textRecordCount,
      readTextRecord: edition.readTextRecord,
    }),
  ])
  const { parts, recordStarts } = layout
  const metadata = epubMetadataFromMobiHeader(header, modificationTime)
  const textDecoder = new TextDecoder(header.encoding)
  const readText = (start: number, end: number) =>
    readTextRange(edition, recordStarts, start, end)

  const partExtension = htmlToXhtml ? "xhtml" : "html"
  const partHref = (partIndex: number) =>
    epubDocumentHref(partIndex, parts.length, partExtension)
  const hrefOfFilepos = (filepos: number) => {
    const { partIndex, offset } = locateMobi7Target(parts, filepos)

    return `${partHref(partIndex)}${offset === undefined ? "" : `#filepos${offset}`}`
  }

  const anchorOffsetSetsByPart = parts.map(() => new Set<number>())

  for (const filepos of [
    ...layout.linkTargets,
    ...flattenNcxOffsets(ncxEntries),
  ]) {
    const { partIndex, offset } = locateMobi7Target(parts, filepos)

    if (offset !== undefined) anchorOffsetSetsByPart[partIndex]?.add(offset)
  }

  /** The offsets that get an anchor in each part, sorted, each once. */
  const anchorOffsetsByPart = anchorOffsetSetsByPart.map((offsets) =>
    [...offsets].sort((a, b) => a - b),
  )

  const coverResourceIndex = getCoverResourceIndex(header)
  const imageRecords = await readImageRecords(edition, [
    ...layout.resourceIndices,
    ...(coverResourceIndex === undefined ? [] : [coverResourceIndex]),
  ])
  const imageHref = (resourceIndex: number) => {
    const imageRecord = imageRecords.get(resourceIndex)

    return imageRecord && epubImageHref(resourceIndex, imageRecord.extension)
  }

  const convertPart = async (
    part: Mobi7Part,
    partIndex: number,
    path: string,
  ) => {
    const body = renderMobi7PartBody({
      source: bytesToBinaryString(await readText(part.start, part.end)),
      sourceStart: part.start,
      targets: anchorOffsetsByPart[partIndex] ?? [],
      hrefOfFilepos,
      pathOfResource: imageHref,
    })
    const html = `<!DOCTYPE html>
<html lang="${escapeXml(metadata.language)}">
<head>
<meta charset="utf-8"/>
<title>${escapeXml(metadata.title)}</title>
<link rel="stylesheet" type="text/css" href="${STYLESHEET_HREF}"/>
</head>
<body>
${textDecoder.decode(binaryStringToBytes(body))}
</body>
</html>
`

    return textEncoder.encode(
      htmlToXhtml ? await htmlToXhtml(html, path) : html,
    )
  }

  const ncxToNavEntries = (entries: readonly NcxEntry[]): NavEntry[] =>
    entries.map(({ label, offset, children }) => ({
      label,
      href: hrefOfFilepos(offset),
      children: ncxToNavEntries(children),
    }))

  /** The links of the HTML table of contents that the guide names, from its target to the end of its part. */
  const readGuideTocNavEntries = async (guideTocOffset: number) => {
    const { partIndex } = locateMobi7Target(parts, guideTocOffset)
    const part = parts[partIndex] ?? parts[0]

    return readGuideTocEntries({
      source: bytesToBinaryString(
        await readText(Math.max(part.start, guideTocOffset), part.end),
      ),
      textDecoder,
      hrefOfFilepos,
    })
  }

  const partDocument = (
    part: Mobi7Part,
    partIndex: number,
  ): EpubDocumentSource => ({
    href: partHref(partIndex),
    mediaType: htmlToXhtml ? "application/xhtml+xml" : "text/html",
    estimatedSize: part.end - part.start,
    read: (path) => convertPart(part, partIndex, path),
  })

  const [firstPart, ...otherParts] = parts

  return assembleEpub({
    metadata,
    documents: [
      partDocument(firstPart, 0),
      ...otherParts.map((part, index) => partDocument(part, index + 1)),
    ],
    resources: [
      {
        href: STYLESHEET_HREF,
        mediaType: "text/css",
        read: async () => textEncoder.encode(STYLESHEET_CONTENT),
      },
      ...[...imageRecords].map(
        ([resourceIndex, { record, mediaType, extension }]) => ({
          href: epubImageHref(resourceIndex, extension),
          mediaType,
          properties:
            resourceIndex === coverResourceIndex ? "cover-image" : undefined,
          read: () => edition.readRecord(record),
        }),
      ),
    ],
    navEntrySources: [
      async () => ncxToNavEntries(ncxEntries),
      async () =>
        layout.guideTocOffset === undefined
          ? []
          : readGuideTocNavEntries(layout.guideTocOffset),
    ],
  })
}
