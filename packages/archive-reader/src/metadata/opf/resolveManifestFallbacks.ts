import { parseContentType } from "@prose-reader/shared"
import { toContainerUri } from "../../utils/toContainerUri.ts"
import type { OpfSpineManifestItem } from "./parse.ts"
import type { ArchiveOpfParsed } from "./readArchiveOpf.ts"

/**
 * The media types a reader can count on in any browser: the core media types
 * of EPUB, and others that all browsers support.
 *
 * @see https://www.w3.org/TR/epub-33/#sec-core-media-types
 */
const SUPPORTED_MEDIA_TYPES: ReadonlySet<string> = new Set([
  `application/ecmascript`,
  `application/font-sfnt`,
  `application/font-woff`,
  `application/javascript`,
  `application/vnd.ms-opentype`,
  `application/xhtml+xml`,
  `audio/aac`,
  `audio/flac`,
  `audio/mp4`,
  `audio/mpeg`,
  `audio/ogg`,
  `audio/opus`,
  `audio/wav`,
  `audio/webm`,
  `font/otf`,
  `font/ttf`,
  `font/woff`,
  `font/woff2`,
  `image/avif`,
  `image/bmp`,
  `image/gif`,
  `image/jpeg`,
  `image/jpg`,
  `image/png`,
  `image/svg+xml`,
  `image/webp`,
  `text/css`,
  `text/html`,
  `text/javascript`,
  `text/plain`,
])

const isSupported = ({ mediaType }: OpfSpineManifestItem) => {
  const knownMediaType = parseContentType(mediaType ?? ``)

  return (
    knownMediaType === undefined ||
    // the specification asks no video format of a reader
    knownMediaType.startsWith(`video/`) ||
    SUPPORTED_MEDIA_TYPES.has(knownMediaType)
  )
}

/** The first item after `item` in its fallback chain that is supported. */
const findSupportedFallback = (
  item: OpfSpineManifestItem,
  itemById: ReadonlyMap<string, OpfSpineManifestItem>,
) => {
  const itemsSeen = new Set([item])

  for (
    let fallback = itemById.get(item.fallback ?? ``);
    fallback !== undefined && !itemsSeen.has(fallback);
    fallback = itemById.get(fallback.fallback ?? ``)
  ) {
    if (isSupported(fallback)) return fallback

    itemsSeen.add(fallback)
  }

  return undefined
}

/**
 * The files of a book that some browsers cannot show, such as a TIFF image,
 * and the item of the manifest to use in place of each: the first one of its
 * fallback chain that all browsers show. By the container `uri` of the file to
 * replace. A file whose chain holds no such item is left out.
 *
 * `resolveArchive` applies them to the reading order, the table of contents
 * and the cover. A server of the book's files answers a request for a file to
 * replace with its fallback.
 *
 * @see https://www.w3.org/TR/epub-rs-33/#sec-pkg-doc-manifest
 */
export const resolveManifestFallbacks = ({
  opf,
  basePath,
}: ArchiveOpfParsed): ReadonlyMap<string, OpfSpineManifestItem> => {
  const itemById = new Map(opf.manifestItems.map((item) => [item.id, item]))

  return new Map(
    opf.manifestItems.flatMap((item) => {
      const fallback = isSupported(item)
        ? undefined
        : findSupportedFallback(item, itemById)

      return fallback ? [[toContainerUri(item.href, basePath), fallback]] : []
    }),
  )
}
