import { binaryStringToBytes, bytesToBinaryString } from "../container/bytes.ts"
import {
  getCoverResourceIndex,
  getDeclaredFixedLayout,
} from "../container/mobiHeader.ts"
import { type NcxEntry, readEditionNcx } from "../container/ncx.ts"
import type {
  MobiContainer,
  MobiEdition,
} from "../container/openMobiContainer.ts"
import {
  assembleEpub,
  type EpubDocumentSource,
  epubDocumentHref,
  epubFlowHref,
  epubFontHref,
  epubImageHref,
} from "../epub/assembleEpub.ts"
import type { NavEntry } from "../epub/epubFiles.ts"
import { epubMetadataFromMobiHeader } from "../epub/epubMetadataFromMobiHeader.ts"
import type { MobiEpub } from "../epub/MobiEpub.ts"
import { MobiError } from "../MobiError.ts"
import { scanKf8Documents } from "./kf8DocumentScan.ts"
import { assembleKf8Part, type Kf8Part, readKf8Layout } from "./kf8Layout.ts"
import { createKf8LinkResolver } from "./kf8Links.ts"
import { renderKf8Markup } from "./kf8Markup.ts"
import { readKf8Resources } from "./kf8Resources.ts"
import { findKf8SvgFlows, inlineSvgFlows } from "./kf8SvgFlows.ts"
import { createKf8TextReader } from "./kf8Text.ts"

const textEncoder = new TextEncoder()

/** The `../` that lead from the folder of `href` to the package folder. */
const hrefToPackageFolder = (href: string) =>
  "../".repeat(href.split("/").length - 1)

/**
 * Converts a KF8 (AZW3) edition. Opening reads the headers, the tables, the
 * first bytes of each resource record and flow, and the skeleton of the
 * first document: every document only when {@link scanKf8Documents} needs
 * them, as for a book with SVG flows. Each document is put together from its skeleton and fragments when
 * it is read.
 */
export const convertKf8 = async ({
  edition,
  database,
  resourceRecords,
}: {
  edition: MobiEdition
  database: MobiContainer["database"]
  resourceRecords: MobiContainer["resourceRecords"]
}): Promise<MobiEpub> => {
  const { header } = edition

  if (!header.kf8TableRecords) {
    throw new MobiError("corrupt", "The KF8 header has no skeleton table")
  }

  const readText = createKf8TextReader(edition)
  const readBinaryText = async (start: number, end: number) =>
    bytesToBinaryString(await readText(start, end))
  const [layout, ncxEntries, resources] = await Promise.all([
    readKf8Layout(edition, header.kf8TableRecords),
    readEditionNcx(edition),
    readKf8Resources(database, resourceRecords),
  ])
  const textDecoder = new TextDecoder(header.encoding)
  const decodeBinaryText = (binaryText: string) =>
    textDecoder.decode(binaryStringToBytes(binaryText))
  const coverResourceIndex = getCoverResourceIndex(header)
  const svgFlows = await findKf8SvgFlows(layout.flows, readBinaryText)
  const documentFacts = await scanKf8Documents({
    parts: layout.parts,
    declaredFixedLayout: getDeclaredFixedLayout(header),
    svgFlows,
    readBinaryText,
  })
  // An SVG flow keeps a file of its own also when documents show it inside
  // them, for any other reference to it.
  const flowFiles = Array.from(layout.flows, ([flowIndex, flow]) => {
    const isSvg = svgFlows.has(flowIndex)

    return {
      flowIndex,
      flow,
      href: epubFlowHref(flowIndex, isSvg ? "svg" : "css"),
      mediaType: isSvg ? "image/svg+xml" : "text/css",
    }
  })
  const flowHrefByIndex = new Map(
    flowFiles.map(({ flowIndex, href }) => [flowIndex, href]),
  )
  const resourceFiles = resources.map((resource) => ({
    ...resource,
    href:
      resource.kind === "font"
        ? epubFontHref(resource.resourceIndex, resource.extension)
        : epubImageHref(resource.resourceIndex, resource.extension),
  }))
  const resourceHrefByIndex = new Map(
    resourceFiles.map(({ resourceIndex, href }) => [resourceIndex, href]),
  )

  const partHref = (partIndex: number) =>
    epubDocumentHref(partIndex, layout.parts.length, "xhtml")

  const { hrefOfKf8Position, hrefOfTextOffset } = createKf8LinkResolver({
    layout,
    readBinaryText,
    partHref,
  })

  /** Converts the markup of the file at `href`, whose links are written from its folder. */
  const convertMarkup = async (source: string, href: string) => {
    const prefix = hrefToPackageFolder(href)
    const withPrefix = (targetHref: string | undefined) =>
      targetHref === undefined ? undefined : `${prefix}${targetHref}`
    const markup = await renderKf8Markup(source, {
      hrefOfKf8Position: async (position) =>
        `${prefix}${await hrefOfKf8Position(position)}`,
      hrefOfResource: (resourceIndex) =>
        withPrefix(resourceHrefByIndex.get(resourceIndex)),
      hrefOfFlow: (flowIndex) => withPrefix(flowHrefByIndex.get(flowIndex)),
    })

    return textEncoder.encode(decodeBinaryText(markup))
  }

  const partDocument = (
    part: Kf8Part,
    partIndex: number,
  ): EpubDocumentSource => {
    const href = partHref(partIndex)

    return {
      href,
      mediaType: "application/xhtml+xml",
      renditionLayout: documentFacts[partIndex]?.isPrePaginated
        ? "pre-paginated"
        : undefined,
      properties: documentFacts[partIndex]?.showsSvgFlow ? "svg" : undefined,
      estimatedSize: part.length,
      read: async () =>
        convertMarkup(
          await inlineSvgFlows(
            assembleKf8Part(
              part,
              await readBinaryText(part.start, part.start + part.length),
            ),
            { svgFlows, readBinaryText },
          ),
          href,
        ),
    }
  }

  const ncxToNavEntries = (entries: readonly NcxEntry[]): Promise<NavEntry[]> =>
    Promise.all(
      entries.map(async ({ label, offset, kf8Position, children }) => ({
        label,
        // The id in the href comes from the markup, as a binary string.
        href: decodeBinaryText(
          await (kf8Position
            ? hrefOfKf8Position(kf8Position)
            : hrefOfTextOffset(offset, 0)),
        ),
        children: await ncxToNavEntries(children),
      })),
    )

  const [firstPart, ...otherParts] = layout.parts

  return assembleEpub({
    metadata: epubMetadataFromMobiHeader(header, database.modificationTime),
    documents: [
      partDocument(firstPart, 0),
      ...otherParts.map((part, index) => partDocument(part, index + 1)),
    ],
    resources: [
      ...flowFiles.map(({ flow, href, mediaType }) => ({
        href,
        mediaType,
        read: async () =>
          convertMarkup(await readBinaryText(flow.start, flow.end), href),
      })),
      ...resourceFiles.map(
        ({ kind, resourceIndex, href, mediaType, read }) => ({
          href,
          mediaType,
          properties:
            kind === "image" && resourceIndex === coverResourceIndex
              ? "cover-image"
              : undefined,
          read,
        }),
      ),
    ],
    navEntrySources: [() => ncxToNavEntries(ncxEntries)],
  })
}
