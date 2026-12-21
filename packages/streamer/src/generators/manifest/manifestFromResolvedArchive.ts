import {
  type Archive,
  type ArchiveReadingOrderItem,
  type ArchiveTocItem,
  mainTitle,
  type ResolvedArchive,
  toContainerHref,
} from "@prose-reader/archive-reader"
import type { Manifest } from "@prose-reader/shared"
import { createXmlSafeIdFactory } from "@prose-reader/shared"
import { buildAudiobookToc } from "./audiobookToc.ts"
import {
  createManifestResourceHref,
  toManifestHref,
} from "./createManifestResourceHref.ts"

type TocItem = NonNullable<Manifest["nav"]>["toc"][number]
type ManifestGuideEntry = NonNullable<Manifest["guide"]>[number]

/**
 * The archive reader resolves references within the container, the streamer
 * owns where they are served from.
 */
const toManifestTocItem =
  (baseUrl: string) =>
  (item: ArchiveTocItem): TocItem => ({
    title: item.title,
    path: item.path,
    // entries without a target (eg nav heading without link) keep an empty
    // href
    href: item.containerHref
      ? toManifestHref({ baseUrl, containerHref: item.containerHref })
      : ``,
    contents: item.contents.map(toManifestTocItem(baseUrl)),
  })

const manifestGuideType = (
  raw: string | undefined,
): ManifestGuideEntry["type"] | undefined => {
  const v = raw?.trim()
  if (
    v === `cover` ||
    v === `title-page` ||
    v === `copyright-page` ||
    v === `text`
  ) {
    return v
  }
  return undefined
}

/**
 * The reference the book makes to the resource, which its navigation and links
 * match as written, or the record's path without a package document.
 */
const toSpineItemHref = (baseUrl: string, item: ArchiveReadingOrderItem) =>
  item.containerHref !== undefined
    ? toManifestHref({ baseUrl, containerHref: item.containerHref })
    : createManifestResourceHref({ baseUrl, resourcePath: item.uri })

const firstDirectoryTitle = (archive: Archive): string | undefined =>
  archive.records.find(({ dir }) => dir)?.basename.replace(/\/$/, ``)

/**
 * The subset of {@link ResolvedArchive} the manifest mapping consumes: the
 * normalized publication plus `sources` — the OPF manifest (all package
 * resources, not just the spine) and the legacy guide only exist there.
 */
type ResolvedArchiveForManifest = Pick<
  ResolvedArchive,
  "mediaType" | "metadata" | "readingOrder" | "toc" | "sources"
>

const epubManifest = (
  archive: Archive,
  baseUrl: string,
  resolved: ResolvedArchiveForManifest,
  opf: NonNullable<ResolvedArchiveForManifest["sources"]["opf"]>,
): Manifest => {
  const { metadata, readingOrder } = resolved
  const opfBasePath = opf.basePath

  const guide: ManifestGuideEntry[] = []
  for (const reference of opf.opf.guide) {
    const type = manifestGuideType(reference.type)
    if (type === undefined) continue
    // guide hrefs stay as authored (opf-relative), matching the legacy
    // EPUB 2 contract consumers already handle
    guide.push({ href: reference.href, title: reference.title, type })
  }

  const createSafeId = createXmlSafeIdFactory()
  const title = mainTitle(metadata)

  return {
    filename: archive.filename ?? ``,
    mediaType: resolved.mediaType,
    title: title?.value || firstDirectoryTitle(archive) || ``,
    titleDirection: title?.direction,
    renditionLayout: metadata.renditionLayout,
    renditionFlow: metadata.renditionFlow ?? `auto`,
    renditionSpread: metadata.renditionSpread,
    readingDirection: metadata.readingDirection,
    spineItems: readingOrder.map((item, index) => ({
      id: item.id ?? createSafeId(item.uri),
      index,
      href: toSpineItemHref(baseUrl, item),
      containerUri: item.uri,
      renditionLayout: item.renditionLayout,
      ...(item.renditionFlow !== undefined
        ? { renditionFlow: item.renditionFlow }
        : {}),
      progressionWeight: item.progressionWeight,
      pageSpreadLeft: item.pageSpreadLeft,
      pageSpreadRight: item.pageSpreadRight,
      mediaType: item.mediaType,
    })),
    items: opf.opf.manifestItems.map((item) => ({
      id: item.id,
      href: toManifestHref({
        baseUrl,
        containerHref: toContainerHref(item.href, opfBasePath),
      }),
      mediaType: item.mediaType,
    })),
    guide: guide.length > 0 ? guide : undefined,
    nav: {
      // EPUB-like containers keep an explicit (possibly empty) toc
      toc: (resolved.toc ?? []).map(toManifestTocItem(baseUrl)),
    },
  }
}

const recordsManifest = (
  archive: Archive,
  baseUrl: string,
  resolved: ResolvedArchiveForManifest,
): Manifest => {
  const { metadata, readingOrder } = resolved

  const files = archive.records.filter((file) => !file.dir)
  const createSafeId = createXmlSafeIdFactory()
  // the ids the creator of the archive gives its reading order first, so a
  // file id never takes one of them
  const idByUri = new Map(
    readingOrder.flatMap((item) =>
      item.id === undefined ? [] : [[item.uri, createSafeId(item.id)]],
    ),
  )

  for (const file of files) {
    if (!idByUri.has(file.uri)) idByUri.set(file.uri, createSafeId(file.uri))
  }

  const manifest: Manifest = {
    filename: archive.filename ?? ``,
    mediaType: resolved.mediaType,
    title:
      mainTitle(metadata)?.value ||
      firstDirectoryTitle(archive) ||
      archive.filename ||
      ``,
    renditionLayout: metadata.renditionLayout,
    ...(metadata.renditionFlow !== undefined
      ? { renditionFlow: metadata.renditionFlow }
      : {}),
    renditionSpread: `auto`,
    readingDirection: metadata.readingDirection,
    spineItems: readingOrder.map((item, index) => ({
      id: idByUri.get(item.uri) ?? createSafeId(item.uri),
      index,
      href: toSpineItemHref(baseUrl, item),
      containerUri: item.uri,
      renditionLayout: item.renditionLayout,
      ...(item.renditionFlow !== undefined
        ? { renditionFlow: item.renditionFlow }
        : {}),
      progressionWeight: item.progressionWeight,
      pageSpreadLeft: undefined,
      pageSpreadRight: undefined,
      mediaType: item.mediaType,
    })),
    // every container file stays addressable, sidecars included — items is
    // the resource map, the reading order is the curation
    items: files.map((file) => ({
      id: idByUri.get(file.uri) ?? createSafeId(file.uri),
      href: createManifestResourceHref({ baseUrl, resourcePath: file.uri }),
    })),
  }

  const audiobookToc = buildAudiobookToc(manifest)
  const toc = audiobookToc ?? resolved.toc?.map(toManifestTocItem(baseUrl))

  return toc !== undefined ? { ...manifest, nav: { toc } } : manifest
}

/**
 * Maps a resolved archive into the streamer's serving space: hrefs get the
 * base url (or `https://book.invalid/`) baked in, ids become XML-safe, defaults are the
 * manifest's own. The container understanding itself (format detection,
 * metadata precedence, spine rules) all happened in
 * `@prose-reader/archive-reader`.
 */
export const manifestFromResolvedArchive = ({
  archive,
  baseUrl,
  resolved,
}: {
  archive: Archive
  baseUrl: string
  resolved: ResolvedArchiveForManifest
}): Manifest => {
  const opf = resolved.sources.opf

  if (opf) return epubManifest(archive, baseUrl, resolved, opf)

  return recordsManifest(archive, baseUrl, resolved)
}
